from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta
import os

import requests
from flask import Blueprint, g, jsonify
from sqlalchemy import func

from ..extensions import db
from ..models import FoodCategory, FoodConsumption, FoodItem, FoodWasteRecord, InventoryActivity
from ..security import auth_required
from ..services.notifications import item_alert_date

bp = Blueprint("dashboard", __name__)


def _money(value):
    return round(float(value or 0), 2)


def _inventory():
    return FoodItem.query.filter_by(user_id=g.current_user.id, is_archived=False).filter(FoodItem.quantity > 0).all()


def _json_item(item):
    return {"id": item.id, "name": item.name, "category": item.category.name if item.category else "Other", "image_url": item.image_url, "quantity": float(item.quantity), "unit": item.unit, "manufacturer_expiry_date": item.manufacturer_expiry_date.isoformat() if item.manufacturer_expiry_date else None, "estimated_expiry_date": item.estimated_expiry_date.isoformat() if item.estimated_expiry_date else None}


@bp.get("/stats")
@auth_required
def stats():
    today = date.today()
    items = _inventory()
    due_dates = [(item, item_alert_date(item)) for item in items]
    expired = [item for item, due in due_dates if due and due < today]
    soon = [item for item, due in due_dates if due and today <= due <= today + timedelta(days=7)]
    fresh = [item for item, due in due_dates if due is None or due > today + timedelta(days=7)]
    waste_value = db.session.query(func.sum(FoodWasteRecord.estimated_loss)).filter_by(user_id=g.current_user.id).scalar()
    consumed_count = FoodConsumption.query.filter_by(user_id=g.current_user.id, outcome="consumed").count()
    week = []
    for offset in range(7):
        day = today + timedelta(days=offset)
        week.append({"date": day.isoformat(), "label": day.strftime("%a"), "count": sum(1 for _, due in due_dates if due == day)})
    distribution = defaultdict(int)
    for item in items:
        distribution[item.category.name if item.category else "Other"] += 1
    activities = InventoryActivity.query.filter_by(user_id=g.current_user.id).order_by(InventoryActivity.created_at.desc()).limit(8).all()
    return jsonify({
        "total_items": len(items), "fresh_items": len(fresh), "expiring_soon": len(soon), "expired_items": len(expired),
        "estimated_food_waste_value": _money(waste_value), "consumption_events": consumed_count,
        "weekly_expiry_stats": week,
        "category_distribution": [{"category": name, "count": count} for name, count in sorted(distribution.items())],
        "recent_activity": [{"id": a.id, "activity_type": a.activity_type, "summary": a.summary, "created_at": a.created_at.isoformat()} for a in activities],
        "has_inventory": bool(items), "has_waste_value_data": waste_value is not None,
    })


@bp.get("/analytics")
@auth_required
def analytics():
    today = date.today()
    items = _inventory()
    six_months_ago = (today.replace(day=1) - timedelta(days=180)).replace(day=1)
    waste_rows = FoodWasteRecord.query.filter_by(user_id=g.current_user.id).filter(FoodWasteRecord.recorded_at >= datetime.combine(six_months_ago, datetime.min.time())).all()
    consume_rows = FoodConsumption.query.filter_by(user_id=g.current_user.id, outcome="consumed").filter(FoodConsumption.recorded_at >= datetime.combine(six_months_ago, datetime.min.time())).all()
    month_keys = []
    cursor = six_months_ago
    for _ in range(7):
        month_keys.append(cursor.strftime("%Y-%m"))
        cursor = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
    waste_month = defaultdict(float)
    saved_month = defaultdict(float)
    waste_by_category = defaultdict(float)
    for row in waste_rows:
        key = row.recorded_at.strftime("%Y-%m")
        if row.estimated_loss is not None:
            waste_month[key] += float(row.estimated_loss)
            waste_by_category[row.category_name] += float(row.estimated_loss)
    for row in consume_rows:
        if row.amount_value is not None:
            saved_month[row.recorded_at.strftime("%Y-%m")] += float(row.amount_value)
    weekly_waste = []
    for offset in range(6, -1, -1):
        start = today - timedelta(days=offset * 7 + 6)
        end = today - timedelta(days=offset * 7)
        value = sum(float(r.estimated_loss or 0) for r in waste_rows if start <= r.recorded_at.date() <= end)
        weekly_waste.append({"week_start": start.isoformat(), "label": start.strftime("%b %d"), "estimated_loss": round(value, 2)})
    expired_qty = sum(float(item.quantity) for item in items if item_alert_date(item) and item_alert_date(item) < today)
    expiring_qty = sum(float(item.quantity) for item in items if item_alert_date(item) and today <= item_alert_date(item) <= today + timedelta(days=7))
    waste_value = sum(float(r.estimated_loss) for r in waste_rows if r.estimated_loss is not None)
    saved_value = sum(float(r.amount_value) for r in consume_rows if r.amount_value is not None)
    consumption_share = round(saved_value / (saved_value + waste_value) * 100, 1) if saved_value + waste_value > 0 else None
    unit_breakdown = defaultdict(float)
    for row in waste_rows:
        unit_breakdown[f"{row.category_name} · {row.unit}"] += float(row.quantity)
    return jsonify({
        "monthly": [{"month": key, "label": datetime.strptime(key, "%Y-%m").strftime("%b"), "estimated_waste_value": round(waste_month[key], 2), "recorded_consumed_value": round(saved_month[key], 2)} for key in month_keys],
        "weekly_waste": weekly_waste,
        "most_wasted_categories": [{"category": key, "estimated_loss": round(val, 2)} for key, val in sorted(waste_by_category.items(), key=lambda kv: kv[1], reverse=True)[:8]],
        "expired_quantity": round(expired_qty, 3), "expiring_soon_quantity": round(expiring_qty, 3),
        "estimated_financial_loss": round(waste_value, 2), "estimated_value_consumed": round(saved_value, 2),
        "recorded_consumption_share_pct": consumption_share,
        "waste_quantity_by_category_and_unit": [{"label": key, "quantity": round(value, 3)} for key, value in sorted(unit_breakdown.items())],
        "has_waste_records": bool(waste_rows),
        "has_cost_data": any(row.estimated_loss is not None for row in waste_rows) or any(row.amount_value is not None for row in consume_rows),
    })


@bp.get("/insights")
@auth_required
def insights():
    today = date.today()
    items = _inventory()
    ordered = sorted([item for item in items if item_alert_date(item)], key=lambda item: item_alert_date(item))
    consume_first = [_json_item(item) for item in ordered[:5]]
    from ai.predictor import predict_expiry
    tips = []
    for item in ordered[:4]:
        estimate = predict_expiry({"food_name": item.name, "category": item.category.name if item.category else "Other", "storage_type": item.storage_type, "purchase_date": item.purchase_date.isoformat(), "opening_date": item.opening_date.isoformat() if item.opening_date else None, "manufacture_date": item.manufacture_date.isoformat() if item.manufacture_date else None, "manufacturer_expiry_date": item.manufacturer_expiry_date.isoformat() if item.manufacturer_expiry_date else None, "storage_temperature_c": float(item.storage_temperature_c) if item.storage_temperature_c is not None else None, "packaging_type": item.packaging_type, "initial_condition": item.initial_condition}, today)
        if estimate.get("storage_recommendation"):
            tips.append({"food_item_id": item.id, "food_name": item.name, "message": estimate["storage_recommendation"], "basis": estimate.get("reference_product") or "general handling guidance", "source_url": estimate.get("reference_url"), "is_safety_advice": False})
    return jsonify({"consume_first": consume_first, "storage_tips": tips, "has_inventory": bool(items)})


@bp.get("/recipes")
@auth_required
def recipes():
    items = _inventory()
    names = list(dict.fromkeys(item.name for item in items))[:25]
    if not names:
        return jsonify({"suggestions": [], "method": "inventory_based", "message": "Add foods to your inventory to receive ingredient-based recipe ideas."})
    api_url, api_key = os.getenv("MANUS_API_URL", "").rstrip("/"), os.getenv("MANUS_API_KEY", "")
    if api_url and api_key:
        try:
            response = requests.post(f"{api_url}/v1/chat/completions", headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}, json={
                "messages": [
                    {"role": "system", "content": "Suggest practical recipe ideas using only the listed inventory items as main ingredients. Do not assert food is safe, do not extend dates, and do not add ingredients that are not listed except water, salt, pepper or oil. Return 3 concise numbered ideas and mark substitutions clearly. These are creative suggestions, not food-safety advice."},
                    {"role": "user", "content": "Available inventory item names: " + ", ".join(names)},
                ],
                "max_tokens": 500,
            }, timeout=30)
            data = response.json()
            if response.ok and not data.get("error"):
                content = ((data.get("choices") or [{}])[0].get("message") or {}).get("content")
                if isinstance(content, str) and content.strip():
                    return jsonify({"suggestions": content.strip(), "method": "managed_llm", "inventory_used": names, "disclaimer": "Creative ideas only; follow package instructions and safe-handling guidance."})
        except (requests.RequestException, ValueError, TypeError, IndexError):
            pass
    return jsonify({"suggestions": [{"title": f"Use-first plate: {name}", "uses": [name], "method": "inventory_based_template"} for name in names[:3]], "method": "inventory_based_template", "inventory_used": names, "disclaimer": "These are simple inventory prompts, not generated recipes or food-safety advice."})
