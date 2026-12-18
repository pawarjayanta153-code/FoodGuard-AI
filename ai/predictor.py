from __future__ import annotations

from datetime import date, datetime, timedelta

from ai.indian_food import canonical, local_rule, DATA
from ai.foodkeeper import duration_for, find_product

FOODKEEPER_VERSION = "128 (modified 2018-09-06)"
FOODKEEPER_URL = "https://www.fsis.usda.gov/shared/data/EN/foodkeeper.json"
FSIS_DANGER_ZONE_URL = "https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/danger-zone-40f-140f"


def _date(value):
    if not value:
        return None
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def _iso(value):
    return value.isoformat() if value else None


def predict_expiry(payload: dict, today: date | None = None) -> dict:
    today = today or date.today()
    name = str(payload.get("food_name") or payload.get("name") or "").strip()
    category = str(payload.get("category") or "Other").strip()
    storage = str(payload.get("storage_type") or "").strip()
    opened_on = _date(payload.get("opening_date"))
    purchase = _date(payload.get("purchase_date"))
    manufacture = _date(payload.get("manufacture_date"))
    label_date = _date(payload.get("manufacturer_expiry_date") or payload.get("expiry_date"))
    temp = payload.get("storage_temperature_c")
    warnings = ["This output is a reference-based quality estimate, not a food-safety test or guarantee."]
    base = {
        "engine": "transparent_foodkeeper_baseline",
        "model_type": "rules_based_estimate",
        "food_name": name,
        "category": category,
        "storage_type": storage or None,
        "reference_name": "USDA FSIS FoodKeeper",
        "reference_version": FOODKEEPER_VERSION,
        "reference_url": FOODKEEPER_URL,
        "confidence": {"level": "low", "meaning": "Evidence coverage only; not a calibrated probability of accuracy."},
        "warnings": warnings,
        "food_safety_warning": "A date, score or photograph cannot establish that food is safe. Follow label instructions and safe-handling guidance.",
        "manufacturer_expiry_date": _iso(label_date),
        "estimated_expiry_date": None,
        "estimated_expiry_date_upper": None,
        "estimated_remaining_days": None,
        "estimated_remaining_days_range": None,
        "freshness_score": None,
        "freshness_category": "insufficient_information",
        "spoilage_risk": "unknown",
        "storage_recommendation": None,
        "explanation": "No numeric shelf-life estimate is shown unless a matching product, storage type and supported date anchor are available.",
        "requires_more_information": [],
        "inputs_considered": {
            "food_name": "matched against FoodKeeper names, variants and keywords",
            "category": "used to constrain matches when the app category maps to FoodKeeper",
            "storage_type": "selects the available refrigerator, freezer or pantry reference",
            "purchase_date": "date anchor unless an opening date is supplied",
            "opening_date": "selects after-opening guidance when available",
            "manufacture_date": "validated and retained; it does not replace the reference's purchase/opening basis",
            "manufacturer_expiry_date": "displayed separately and caps the estimate when present",
            "storage_temperature_c": "raises handling uncertainty when relevant; no unsupported day multiplier is applied",
            "packaging_type": "recorded as context; the source does not quantify packaging-specific time changes",
            "initial_condition": "recorded as context and may raise uncertainty; no unsupported day multiplier is applied",
            "visible_condition_observation": "shown as limited context when present; never changes the numeric estimate",
        },
    }
    if not name:
        base["requires_more_information"] = ["food_name"]
        return base
    if not storage:
        base["requires_more_information"] = ["storage_type"]
        return base
    if not purchase:
        base["requires_more_information"] = ["purchase_date"]
        return base
    if opened_on and opened_on < purchase:
        base["requires_more_information"] = ["opening_date_after_purchase"]
        base["explanation"] = "Opening date cannot be earlier than purchase date."
        return base
    if manufacture and manufacture > purchase:
        base["requires_more_information"] = ["valid_manufacture_date"]
        base["explanation"] = "Manufacturing date cannot be later than purchase date."
        return base
    if label_date and purchase and label_date < purchase:
        warnings.append("The recorded manufacturer date is before the purchase date; verify the label and entered dates.")
    packaging = str(payload.get("packaging_type") or "").strip()[:80]
    if packaging:
        warnings.append(f"Packaging was recorded as ‘{packaging}’; FoodKeeper does not quantify packaging-specific timing, so no numeric adjustment was made.")
    visual = payload.get("visible_condition_observation")
    if isinstance(visual, dict):
        cue = str(visual.get("visible_cue") or "not_assessed")[:80]
        base["visible_condition_observation"] = {
            "visible_cue": cue,
            "appearance": visual.get("appearance"),
            "confidence": str(visual.get("confidence") or "low")[:40],
            "observed_at": visual.get("observed_at"),
            "numeric_adjustment": False,
        }
        if cue != "not_assessed":
            warnings.append("A limited image-based color observation is attached as context only; it is not a spoilage/safety diagnosis and does not change this date estimate.")
    key = canonical(name)
    condition = str(payload.get("initial_condition") or "").strip().lower()
    def withhold(reason, status="insufficient_information"):
        base.update(explanation=reason, freshness_category=status)
        warnings.append(reason)
        return base

    if condition in {"spoiled", "rotten", "mouldy", "moldy", "कुजलेले", "खराब"}:
        base["spoilage_risk"] = "reported_spoilage"
        return withhold("Spoilage reported. Discard the item. No remaining time is shown.", "reported_spoilage")
    if isinstance(visual, dict) and "· rot-like" in str(visual.get("appearance")):
        return withhold("Possible deterioration in the image. Check the item and label. The experimental match may be wrong.", "review_photo")
    if label_date and label_date <= today:
        base["label_days_remaining"] = (label_date - today).days
        return withhold("The recorded label date is today or has passed. Check the package instructions.", "label_date_reached")
    if purchase > today or (opened_on and opened_on > today):
        return withhold("Correct the future purchase or opening date.", "invalid_date")
    def reading(k, low, high):
        raw = payload.get(k)
        if raw in (None, ""):
            return None
        x = float(raw)
        if not low <= x <= high:
            raise ValueError("Check " + k)
        return x
    temp = reading("storage_temperature_c", -80, 80)
    rh = reading("storage_humidity", 0, 100)
    harvest = _date(payload.get("harvest_date"))
    if harvest and harvest > purchase:
        return withhold("Harvest must be on or before purchase.", "invalid_date")
    base["storage_humidity"] = rh
    base["harvest_date"] = _iso(harvest)
    base["storage_temperature_c"] = temp
    if temp is not None and ((storage.lower() in ("fridge","refrigerator") and temp > 4.4)
                             or (storage.lower() == "freezer" and temp > -18)):
        base["spoilage_risk"] = "elevated_handling_uncertainty"
        return withhold("Recorded temperature is outside the cold storage guideline. Check storage history and label instructions.")
    if condition in {"damaged","bruised","overripe"}:
        return withhold("The standard reference assumes undamaged produce. The recorded condition prevents a reliable date.")
    rule = local_rule(key, category, storage, opened_on, condition, temp, rh)
    if rule:
        base.update(engine="india_nhb", reference_name="National Horticulture Board, India",
                    reference_version="Post-harvest guidance", reference_url=rule["url"],
                    reference_product=key, reference_timing_basis="from harvest")
        if not harvest:
            base["requires_more_information"] = ["actual_harvest_date"]
            return withhold(rule["note"] + " Enter a known harvest date on the Expiry estimate page. Do not substitute the purchase date.")
        timing = {"status":"numeric_reference", "range_days":rule["days"], "tip":rule["note"]}
    else:
        if key in DATA["nhb"]:
            warnings.append("Indian reference conditions do not match. " + DATA["nhb"][key]["note"])
        warnings.append("US FoodKeeper fallback. This range is not calibrated for local heat or humidity.")
        if key in {"idli","chapati","dal","paneer","cooked rice"}:
            return withhold("No verified duration for this dish. Use its label or specific storage instructions.")
        if storage.lower() in ("room temperature","pantry") and temp is not None and temp > 25:
            return withhold("Warm storage above 25 °C. This app has no validated adjustment for these conditions.")
        match = find_product(key, category)
        if match["status"] == "category_mismatch":
            base["requires_more_information"] = ["verify_food_category"]
            base["category_reference_options"] = match.get("options", [])
            base["explanation"] = "FoodKeeper name matches were found only in a different food category. Verify the item name and selected category; no numeric estimate is shown."
            return base
        if match["status"] == "ambiguous":
            base["requires_more_information"] = ["specific_food_variant"]
            base["variant_options"] = match["options"]
            base["explanation"] = "The reference contains multiple product variants. Select the matching variant rather than using a generic average."
            return base
        if match["status"] != "matched":
            base["requires_more_information"] = ["matching_foodkeeper_reference"]
            base["explanation"] = "No sufficiently specific item was found in the available FoodKeeper reference. A numeric shelf-life estimate is withheld."
            if label_date:
                base["label_days_remaining"] = (label_date - today).days
            return base
        product = match["product"]
        timing = duration_for(product, storage, opened_on is not None)
        base["foodkeeper_category"] = product.get("FoodKeeper_Category_Name")
        base["foodkeeper_subcategory"] = product.get("FoodKeeper_Subcategory_Name")
        base["reference_product"] = " ".join(filter(None, [str(product.get("Name", "")).strip(), str(product.get("Name_subtitle") or "").strip()]))
        base["reference_timing_basis"] = "after opening" if opened_on else "from purchase"
        base["storage_recommendation"] = timing.get("tip") or "Follow the package storage directions. Keep refrigerated perishables at or below 4.4°C (40°F)."
    if opened_on and timing["status"] == "no_matching_reference":
        return withhold("No after-opening range exists for this product and storage. For whole, uncut loose fruit only, clear Opening date in Edit details. Keep it for cut or opened items.")
    if timing["status"] != "numeric_reference":
        if label_date:
            base["label_days_remaining"] = (label_date - today).days
            base["freshness_category"] = "manufacturer_date_recorded"
            base["explanation"] = "The reference supplies no numeric range for this storage/date basis. The manufacturer date is displayed separately and is not an AI prediction."
        if timing.get("status") == "package_date_only" and not label_date:
            base["requires_more_information"] = ["manufacturer_expiry_date"]
            base["explanation"] = "The reference directs users to the package use-by date and does not provide a substitute numeric estimate. Enter the manufacturer date to track it."
        elif timing.get("metric"):
            base["explanation"] = f"The FoodKeeper reference reports ‘{timing['metric']}’ rather than a numeric duration; no fixed day count is inferred."
        return base
    low, high = timing["range_days"]
    anchor = harvest if rule else (opened_on or purchase)
    elapsed = max(0, (today - anchor).days)
    remaining_low = max(0, low - elapsed)
    remaining_high = max(0, high - elapsed)
    est_low = anchor + timedelta(days=low)
    est_high = anchor + timedelta(days=high)
    if label_date:
        est_low = min(est_low, label_date)
        est_high = min(est_high, label_date)
        remaining_low = max(0, min(remaining_low, (label_date - today).days))
        remaining_high = max(0, min(remaining_high, (label_date - today).days))
        warnings.append("The estimate is capped at the recorded manufacturer date and never extends it.")
    base["estimated_remaining_days"] = remaining_low
    base["estimated_remaining_days_range"] = [remaining_low, remaining_high]
    base["estimated_expiry_date"] = _iso(est_low)
    base["estimated_expiry_date_upper"] = _iso(est_high)
    elapsed_fraction = min(1.0, elapsed / max((est_high - anchor).days, 1))
    base["freshness_score"] = max(0, min(100, round((1 - elapsed_fraction) * 100)))
    if remaining_high <= 0:
        base["freshness_category"] = "past_reference_window"
        base["spoilage_risk"] = "elevated_quality_risk"
    elif remaining_low <= 3:
        base["freshness_category"] = "use_soon"
        base["spoilage_risk"] = "moderate_quality_risk"
    else:
        base["freshness_category"] = "within_reference_window"
        base["spoilage_risk"] = "lower_quality_risk"
    if storage.lower() in ("refrigerator", "fridge") and temp is None:
        warnings.append("Temperature is unknown. The refrigerator estimate assumes reliable cold storage.")
    base["confidence"] = {"level": "low-to-moderate", "meaning": "A matching item-specific reference and date were found; temperature/handling and individual-package differences are not fully known. This is not a calibrated probability."}
    base["explanation"] = f"FoodKeeper v{FOODKEEPER_VERSION} gives {low}–{high} days {('after opening' if opened_on else 'from purchase')} for this storage type. {elapsed} day(s) have elapsed from the recorded date. The score describes elapsed time within that reference window only—not safety or microbial condition."
    if remaining_low == 0:
        base["freshness_score"] = None
    if rule:
        base["explanation"] = f"{rule['note']} NHB range: {low}–{high} days from harvest. {elapsed} days elapsed. This is a quality guide only."
    return base
