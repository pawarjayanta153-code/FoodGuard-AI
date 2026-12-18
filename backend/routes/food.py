from __future__ import annotations

from datetime import date
from decimal import Decimal, InvalidOperation

from flask import Blueprint, g, jsonify, request
from sqlalchemy import or_
from sqlalchemy import func

from ai.vision import analyze_visible_cues
from ..extensions import db
from ..models import FoodCategory, FoodConsumption, FoodImage, FoodItem, FoodWasteRecord, InventoryActivity
from ..security import auth_required
from ..services.storage import ImageUploadError, store_food_photo

bp = Blueprint("food", __name__)
DATE_FIELDS = {"purchase_date", "opening_date", "manufacture_date", "manufacturer_expiry_date"}
EDITABLE = {"name", "category", "storage_type", "purchase_date", "opening_date", "manufacture_date", "manufacturer_expiry_date", "quantity", "unit", "storage_temperature_c", "packaging_type", "initial_condition", "notes", "unit_cost"}
STORAGE_TYPES = {"Refrigerator", "Freezer", "Room Temperature", "Pantry"}


def _payload():
    if request.is_json:
        return request.get_json(silent=True) or {}
    return request.form.to_dict()


def _parse_date(value, field):
    if value in (None, ""):
        return None
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError as exc:
        raise ValueError(f"{field} must use YYYY-MM-DD format.") from exc


def _decimal(value, field, optional=False):
    if value in (None, "") and optional:
        return None
    try:
        number = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ValueError(f"{field} must be numeric.") from exc
    if not number.is_finite():
        raise ValueError(f"{field} must be a finite number.")
    return number


def _item_json(item):
    return {
        "id": item.id, "last_prediction_id": item.last_prediction_id,
        "name": item.name,
        "category": item.category.name if item.category else "Other",
        "image_url": item.image_url,
        "storage_type": item.storage_type,
        "purchase_date": item.purchase_date.isoformat(),
        "opening_date": item.opening_date.isoformat() if item.opening_date else None,
        "manufacture_date": item.manufacture_date.isoformat() if item.manufacture_date else None,
        "manufacturer_expiry_date": item.manufacturer_expiry_date.isoformat() if item.manufacturer_expiry_date else None,
        "estimated_expiry_date": item.estimated_expiry_date.isoformat() if item.estimated_expiry_date else None,
        "quantity": float(item.quantity), "unit": item.unit,
        "storage_temperature_c": float(item.storage_temperature_c) if item.storage_temperature_c is not None else None,
        "packaging_type": item.packaging_type, "initial_condition": item.initial_condition,
        "notes": item.notes, "unit_cost": float(item.unit_cost) if item.unit_cost is not None else None,
        "created_at": item.created_at.isoformat(), "updated_at": item.updated_at.isoformat(),
    }


def _owned_item(item_id):
    return FoodItem.query.filter_by(id=item_id, user_id=g.current_user.id, is_archived=False).first_or_404()


def _apply(item, data, creating=False):
    name = str(data.get("name", item.name if item else "") or "").strip()
    if not name or len(name) > 160:
        raise ValueError("Food name is required and must be 160 characters or fewer.")
    category_name = str(data.get("category", item.category.name if item and item.category else "") or "").strip()
    category = FoodCategory.query.filter_by(name=category_name, is_active=True).first()
    if not category:
        raise ValueError("Select one of the available food categories.")
    storage_type = str(data.get("storage_type", item.storage_type if item else "") or "").strip()
    if storage_type not in STORAGE_TYPES:
        raise ValueError("Select Refrigerator, Freezer, Room Temperature or Pantry.")
    item.name, item.category_id, item.storage_type = name, category.id, storage_type
    item.category = category
    for field in DATE_FIELDS:
        if field in data or creating:
            setattr(item, field, _parse_date(data.get(field), field))
    if not item.purchase_date:
        raise ValueError("Purchase date is required.")
    if item.purchase_date > date.today() or (item.opening_date and item.opening_date > date.today()):
        raise ValueError("Purchase and opening dates cannot be in the future.")
    if item.opening_date and item.opening_date < item.purchase_date:
        raise ValueError("Opening date cannot be earlier than purchase date.")
    if item.manufacture_date and item.manufacture_date > item.purchase_date:
        raise ValueError("Manufacture date cannot be later than purchase date.")
    if item.manufacturer_expiry_date and item.manufacturer_expiry_date < item.purchase_date:
        raise ValueError("Manufacturer expiry date cannot be earlier than purchase date; verify the label.")
    if "quantity" in data or creating:
        parsed_quantity = _decimal(data.get("quantity", "1"), "quantity")
        if parsed_quantity is None:
            raise ValueError("Quantity is required.")
        item.quantity = parsed_quantity
        if item.quantity <= 0:
            raise ValueError("Quantity must be greater than zero.")
    if "unit" in data or creating:
        item.unit = str(data.get("unit") or "item").strip()[:32]
    if "storage_temperature_c" in data:
        item.storage_temperature_c = _decimal(data.get("storage_temperature_c"), "storage temperature", optional=True)
    if item.storage_temperature_c is not None and not -80 <= item.storage_temperature_c <= 80:
        raise ValueError("Storage temperature must be between -80 and 80 °C.")
    for field, limit in (("packaging_type", 80), ("initial_condition", 48), ("notes", 4000)):
        if field in data:
            value = str(data.get(field) or "").strip()
            setattr(item, field, value[:limit] or None)
    if "unit_cost" in data:
        item.unit_cost = _decimal(data.get("unit_cost"), "unit cost", optional=True)
        if item.unit_cost is not None and item.unit_cost < 0:
            raise ValueError("Unit cost cannot be negative.")


@bp.get("/categories")
@auth_required
def categories():
    rows = FoodCategory.query.filter_by(is_active=True).order_by(FoodCategory.sort_order, FoodCategory.name).all()
    return jsonify({"categories": [{"id": row.id, "name": row.name, "slug": row.slug} for row in rows]})


@bp.get("")
@auth_required
def list_food():
    query = FoodItem.query.filter_by(user_id=g.current_user.id, is_archived=False).filter(FoodItem.quantity > 0)
    search = str(request.args.get("q") or "").strip()
    if search:
        query = query.filter(or_(FoodItem.name.ilike(f"%{search}%"), FoodItem.notes.ilike(f"%{search}%")))
    category = str(request.args.get("category") or "").strip()
    if category:
        query = query.join(FoodCategory).filter(FoodCategory.name == category)
    storage = str(request.args.get("storage") or "").strip()
    if storage:
        query = query.filter(FoodItem.storage_type == storage)
    if request.args.get("expired") == "true":
        today = date.today()
        query = query.filter(func.coalesce(FoodItem.manufacturer_expiry_date, FoodItem.estimated_expiry_date) < today)
    sort = request.args.get("sort", "expiry")
    if sort == "name":
        query = query.order_by(FoodItem.name.asc())
    else:
        expiry_date = func.coalesce(FoodItem.manufacturer_expiry_date, FoodItem.estimated_expiry_date)
        query = query.order_by(expiry_date.is_(None), expiry_date.asc(), FoodItem.name.asc())
    rows = query.limit(500).all()
    return jsonify({"items": [_item_json(row) for row in rows], "count": len(rows)})


def _photo_record(item, photo):
    photo.stream.seek(0)
    analysis = analyze_visible_cues(photo.stream.read(), item.category.name)
    return FoodImage(user_id=g.current_user.id, food_item_id=item.id,
                     image_url=item.image_url, analysis_json=analysis)


@bp.post("")
@auth_required
def create_food():
    data = _payload()
    item = FoodItem(user_id=g.current_user.id)
    try:
        _apply(item, data, creating=True)
        photo = request.files.get("image")
        if not photo:
            return jsonify({"error": "Upload a photograph of this food item."}), 400
        item.image_url = store_food_photo(photo, g.current_user.id)
        db.session.add(item)
        db.session.flush()
        db.session.add(_photo_record(item, photo))
        db.session.add(InventoryActivity(user_id=g.current_user.id, food_item_id=item.id, activity_type="created", summary=f"Added {item.name}"))
        db.session.commit()
        return jsonify({"item": _item_json(item)}), 201
    except (ValueError, ImageUploadError) as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400


@bp.get("/<item_id>")
@auth_required
def get_food(item_id):
    return jsonify({"item": _item_json(_owned_item(item_id))})


@bp.put("/<item_id>")
@auth_required
def update_food(item_id):
    item = _owned_item(item_id)
    data = _payload()
    try:
        _apply(item, data)
        item.estimated_expiry_date = item.last_prediction_id = None
        photo = request.files.get("image")
        if photo:
            item.image_url = store_food_photo(photo, g.current_user.id)
            db.session.add(_photo_record(item, photo))
        db.session.add(InventoryActivity(user_id=g.current_user.id, food_item_id=item.id, activity_type="updated", summary=f"Updated {item.name}"))
        db.session.commit()
        return jsonify({"item": _item_json(item)})
    except (ValueError, ImageUploadError) as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400


@bp.delete("/<item_id>")
@auth_required
def delete_food(item_id):
    item = _owned_item(item_id)
    name = item.name
    item.is_archived = True
    db.session.add(InventoryActivity(user_id=g.current_user.id, food_item_id=item.id, activity_type="deleted", summary=f"Removed {name} from active inventory"))
    db.session.commit()
    return jsonify({"message": f"{name} removed from inventory."})


def _record_quantity(item, data, outcome):
    quantity = _decimal(data.get("quantity", item.quantity), "quantity")
    if quantity is None:
        raise ValueError("Quantity is required.")
    current_quantity = Decimal(item.quantity or 0)
    if quantity <= 0 or quantity > current_quantity:
        raise ValueError("Quantity must be greater than zero and no greater than the remaining inventory.")
    item.quantity = current_quantity - quantity
    amount = Decimal(item.unit_cost) * quantity if item.unit_cost is not None else None
    db.session.add(FoodConsumption(user_id=g.current_user.id, food_item_id=item.id, quantity=quantity, unit=item.unit, outcome=outcome, amount_value=amount, note=str(data.get("note") or "")[:512] or None))
    if outcome == "wasted":
        db.session.add(FoodWasteRecord(user_id=g.current_user.id, food_item_id=item.id, category_name=item.category.name if item.category else "Other", food_name=item.name, quantity=quantity, unit=item.unit, estimated_loss=amount, reason=str(data.get("reason") or "expired")[:80]))
    db.session.add(InventoryActivity(user_id=g.current_user.id, food_item_id=item.id, activity_type=outcome, summary=f"{outcome.title()}: {quantity:g} {item.unit} of {item.name}"))
    db.session.commit()
    return jsonify({"item": _item_json(item), "recorded_quantity": float(quantity), "outcome": outcome})


@bp.post("/<item_id>/consume")
@auth_required
def consume_food(item_id):
    try:
        return _record_quantity(_owned_item(item_id), request.get_json(silent=True) or {}, "consumed")
    except ValueError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400


@bp.post("/<item_id>/waste")
@auth_required
def waste_food(item_id):
    try:
        return _record_quantity(_owned_item(item_id), request.get_json(silent=True) or {}, "wasted")
    except ValueError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
from sqlalchemy import func
