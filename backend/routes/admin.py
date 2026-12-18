from __future__ import annotations

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func, or_

from ai.foodkeeper import products as foodkeeper_products
from ai.predictor import FOODKEEPER_URL, FOODKEEPER_VERSION
from ..extensions import db
from ..models import AdminActivityLog, AIPrediction, FoodCategory, FoodItem, Notification, User
from ..security import admin_required

bp = Blueprint("admin", __name__)


def _log(action, target_type=None, target_id=None, details=None):
    db.session.add(AdminActivityLog(admin_user_id=g.current_user.id, action=action, target_type=target_type, target_id=target_id, details_json=details))


@bp.get("/users")
@admin_required
def users():
    query = User.query
    search = str(request.args.get("q") or "").strip()
    if search:
        query = query.filter(or_(User.email.ilike(f"%{search}%"), User.name.ilike(f"%{search}%")))
    rows = query.order_by(User.created_at.desc()).limit(200).all()
    return jsonify({"users": [{"id": user.id, "name": user.name, "email": user.email, "role": user.role, "is_active": user.is_active, "created_at": user.created_at.isoformat()} for user in rows], "count": len(rows)})


@bp.patch("/users/<user_id>")
@admin_required
def update_user(user_id):
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404
    data = request.get_json(silent=True) or {}
    if "is_active" in data:
        if user.id == g.current_user.id and not bool(data["is_active"]):
            return jsonify({"error": "You cannot disable your own administrator account."}), 400
        user.is_active = bool(data["is_active"])
    if "role" in data:
        role = str(data["role"]).upper()
        if role not in {"ADMIN", "USER"}:
            return jsonify({"error": "Role must be ADMIN or USER."}), 400
        if user.id == g.current_user.id and role != "ADMIN":
            return jsonify({"error": "You cannot remove your own administrator role."}), 400
        user.role = role
    _log("user_updated", "user", user.id, {"role": user.role, "is_active": user.is_active})
    db.session.commit()
    return jsonify({"message": "User updated.", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "is_active": user.is_active}})


@bp.get("/analytics")
@admin_required
def analytics():
    return jsonify({
        "total_users": User.query.count(),
        "active_users": User.query.filter_by(is_active=True).count(),
        "total_food_items": FoodItem.query.filter_by(is_archived=False).count(),
        "total_predictions": AIPrediction.query.count(),
        "unread_notifications": Notification.query.filter_by(is_read=False).count(),
        "category_count": FoodCategory.query.filter_by(is_active=True).count(),
        "recent_activity": [{"id": log.id, "action": log.action, "target_type": log.target_type, "target_id": log.target_id, "created_at": log.created_at.isoformat()} for log in AdminActivityLog.query.order_by(AdminActivityLog.created_at.desc()).limit(20).all()],
    })


@bp.get("/predictions")
@admin_required
def predictions():
    rows = AIPrediction.query.order_by(AIPrediction.created_at.desc()).limit(100).all()
    return jsonify({"predictions": [{"id": row.id, "user_id": row.user_id, "food_name": (row.result_json or {}).get("food_name"), "engine": row.engine, "freshness_category": (row.result_json or {}).get("freshness_category"), "estimated_expiry_date": (row.result_json or {}).get("estimated_expiry_date"), "confidence": (row.result_json or {}).get("confidence"), "created_at": row.created_at.isoformat()} for row in rows]})


@bp.get("/categories")
@admin_required
def list_categories():
    rows = FoodCategory.query.order_by(FoodCategory.sort_order, FoodCategory.name).all()
    return jsonify({"categories": [{"id": r.id, "name": r.name, "slug": r.slug, "is_active": r.is_active} for r in rows]})


@bp.post("/categories")
@admin_required
def add_category():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name") or "").strip()
    slug = str(data.get("slug") or "").strip().lower()
    if not name or len(name) > 64 or not slug or len(slug) > 64 or not slug.replace("-", "").isalnum():
        return jsonify({"error": "Provide a valid category name and lowercase hyphenated slug."}), 400
    if FoodCategory.query.filter(or_(FoodCategory.name == name, FoodCategory.slug == slug)).first():
        return jsonify({"error": "Category already exists."}), 409
    row = FoodCategory(name=name, slug=slug, is_active=True, sort_order=99)
    db.session.add(row)
    _log("category_created", "food_category", None, {"name": name})
    db.session.commit()
    return jsonify({"category": {"id": row.id, "name": row.name, "slug": row.slug}}), 201


@bp.patch("/categories/<int:category_id>")
@admin_required
def update_category(category_id):
    row = db.session.get(FoodCategory, category_id)
    if not row:
        return jsonify({"error": "Category not found."}), 404
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", row.name) or "").strip()
    slug = str(data.get("slug", row.slug) or "").strip().lower()
    if not name or len(name) > 64 or not slug or len(slug) > 64 or not slug.replace("-", "").isalnum():
        return jsonify({"error": "Provide a valid category name and lowercase hyphenated slug."}), 400
    collision = FoodCategory.query.filter(FoodCategory.id != row.id).filter(or_(FoodCategory.name == name, FoodCategory.slug == slug)).first()
    if collision:
        return jsonify({"error": "Category name or slug already exists."}), 409
    if "is_active" in data:
        if not isinstance(data["is_active"], bool):
            return jsonify({"error": "is_active must be a boolean."}), 400
        if not data["is_active"] and FoodCategory.query.filter_by(is_active=True).count() <= 1:
            return jsonify({"error": "At least one food category must remain active."}), 400
        row.is_active = data["is_active"]
    row.name, row.slug = name, slug
    _log("category_updated", "food_category", str(row.id), {"name": row.name, "is_active": row.is_active})
    db.session.commit()
    return jsonify({"category": {"id": row.id, "name": row.name, "slug": row.slug, "is_active": row.is_active}})


@bp.get("/reference-data")
@admin_required
def reference_data():
    products = foodkeeper_products()
    query = str(request.args.get("q") or "").strip().lower()
    try:
        limit = min(50, max(1, int(request.args.get("limit", 15))))
    except (TypeError, ValueError):
        limit = 15
    searchable = [row for row in products if not query or query in " ".join(str(row.get(key) or "") for key in ("Name", "Name_subtitle", "FoodKeeper_Category_Name", "FoodKeeper_Subcategory_Name", "Keywords")).lower()]

    def window(prefix):
        return {
            "min": products_row.get(f"{prefix}_Min"),
            "max": products_row.get(f"{prefix}_Max"),
            "metric": products_row.get(f"{prefix}_Metric"),
        }

    items = []
    for products_row in searchable[:limit]:
        items.append({
            "id": int(products_row["ID"]) if products_row.get("ID") is not None else None,
            "name": products_row.get("Name"),
            "subtitle": products_row.get("Name_subtitle"),
            "category": products_row.get("FoodKeeper_Category_Name"),
            "subcategory": products_row.get("FoodKeeper_Subcategory_Name"),
            "purchase_refrigerated": window("DOP_Refrigerate"),
            "after_opening_refrigerated": window("Refrigerate_After_Opening"),
            "purchase_frozen": window("DOP_Freeze"),
            "source_url": FOODKEEPER_URL,
        })
    return jsonify({
        "source": "USDA FSIS FoodKeeper",
        "version": FOODKEEPER_VERSION,
        "product_count": len(products),
        "result_count": len(searchable),
        "items": items,
        "editable": False,
        "note": "Official source records are read-only in this console; FoodGuard edits only its local food-category list.",
    })
