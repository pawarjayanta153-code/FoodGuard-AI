from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "database" / "reference" / "foodkeeper.json"


# These are the exact category/subcategory labels in the bundled USDA FSIS source.
# Unknown/custom app categories do not impose a guess-based filter.
CATEGORY_PATHS = {
    "fruits": {("Produce", "Fresh Fruits")},
    "vegetables": {("Produce", "Fresh Vegetables")},
    "dairy": {("Dairy Products & Eggs", None)},
    "meat": {("Meat", None), ("Poultry", None)},
    "seafood": {("Seafood", None)},
    "bakery": {("Baked Goods", "Bakery"), ("Baked Goods", "Refrigerated Dough")},
    "beverages": {("Beverages", None)},
    "grains": {("Grains, Beans & Pasta", None)},
    "frozen food": {("Food Purchased Frozen", None)},
    "cooked food": {("Deli & Prepared Foods", None), ("Poultry", "Cooked or Processed")},
}


def _flat_row(row):
    return {key: value for cell in row for key, value in cell.items()}


@lru_cache(maxsize=1)
def products():
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    sheets = {item.get("name"): item for item in data.get("sheets", [])}
    category_sheet = sheets.get("Category")
    if not category_sheet:
        return []
    category_lookup = {}
    for raw in category_sheet.get("data", []):
        row = _flat_row(raw)
        if row.get("ID") is None:
            continue
        category_lookup[int(row["ID"])] = (row.get("Category_Name"), row.get("Subcategory_Name"))

    product_sheet = sheets.get("Product")
    if not product_sheet:
        return []
    results = []
    for raw in product_sheet.get("data", []):
        row = _flat_row(raw)
        try:
            category_id = int(row["Category_ID"])
        except (KeyError, TypeError, ValueError):
            category_id = None
        category_name, subcategory_name = category_lookup.get(category_id, (None, None))
        row["FoodKeeper_Category_Name"] = category_name
        row["FoodKeeper_Subcategory_Name"] = subcategory_name
        results.append(row)
    return results


def _words(value: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", (value or "").lower()))


def _category_paths(category: str | None):
    if not category:
        return None
    return CATEGORY_PATHS.get(" ".join(str(category).strip().lower().split()))


def find_product(query: str, category: str | None = None):
    q = _words(query)
    if not q:
        return {"status": "not_found", "product": None, "options": []}

    category_paths = _category_paths(category)
    name_matches = []
    ranked = []
    for product in products():
        name = str(product.get("Name") or "").strip()
        subtitle = str(product.get("Name_subtitle") or "").strip()
        keywords = str(product.get("Keywords") or "")
        words = _words(f"{name} {subtitle} {keywords}")
        if not q.issubset(words):
            continue
        name_matches.append(product)
        product_path = (product.get("FoodKeeper_Category_Name"), product.get("FoodKeeper_Subcategory_Name"))
        if category_paths and product_path not in category_paths:
            continue
        score = 50 + len(q) * 3
        if _words(name) == q:
            score += 20
        if subtitle and q.issubset(_words(f"{name} {subtitle}")):
            score += 12
        ranked.append((score, product))

    if name_matches and category_paths and not ranked:
        return {
            "status": "category_mismatch",
            "product": None,
            "options": sorted({str(p.get("Name", "")).strip() for p in name_matches})[:8],
            "expected_categories": [" / ".join(filter(None, path)) for path in sorted(category_paths)],
        }
    if not ranked:
        return {"status": "not_found", "product": None, "options": []}

    ranked.sort(key=lambda pair: pair[0], reverse=True)
    best = ranked[0][0]
    tied = [product for score, product in ranked if score == best]
    # If the query only identifies a broad product, don't silently pick a variant.
    if len(tied) > 1:
        options = sorted({" ".join(filter(None, [str(p.get("Name", "")).strip(), str(p.get("Name_subtitle") or "").strip()])) for p in tied})
        return {"status": "ambiguous", "product": None, "options": options[:8]}
    return {"status": "matched", "product": ranked[0][1], "options": []}


def _to_days(value, metric):
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    factor = {"day": 1, "days": 1, "week": 7, "weeks": 7, "month": 30, "months": 30, "year": 365, "years": 365}.get(str(metric or "").strip().lower())
    return int(round(number * factor)) if factor else None


def duration_for(product: dict, storage_type: str, opened: bool):
    zone = {"refrigerator": "Refrigerate", "fridge": "Refrigerate", "freezer": "Freeze", "pantry": "Pantry", "room temperature": "Pantry"}.get((storage_type or "").strip().lower())
    if not zone:
        return {"status": "unsupported_storage", "range_days": None, "tip": None}
    prefix = f"{zone}_After_Opening" if opened else f"DOP_{zone}"
    metric = product.get(f"{prefix}_Metric")
    low = _to_days(product.get(f"{prefix}_Min"), metric)
    high = _to_days(product.get(f"{prefix}_Max"), metric)
    tips = product.get(f"{prefix}_tips") or product.get(f"{zone}_tips") or product.get(f"{zone}_Tips")
    if low is not None and high is not None:
        return {"status": "numeric_reference", "range_days": [low, high], "tip": tips}
    if str(metric or "").strip().lower() == "package use-by date":
        return {"status": "package_date_only", "range_days": None, "tip": tips}
    if metric:
        return {"status": "non_numeric_reference", "range_days": None, "tip": tips, "metric": str(metric)}
    return {"status": "no_matching_reference", "range_days": None, "tip": tips}
