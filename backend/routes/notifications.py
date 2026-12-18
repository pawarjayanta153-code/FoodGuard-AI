from __future__ import annotations

from flask import Blueprint, g, jsonify, request

from ..extensions import db
from ..models import Notification, PushDevice, UserSettings, utcnow
from ..security import auth_required
from ..services.notifications import dispatch_pending_notifications, sync_expiry_notifications

bp = Blueprint("notifications", __name__)


@bp.get("")
@auth_required
def list_notifications():
    sync_expiry_notifications(g.current_user.id)
    dispatch_pending_notifications(g.current_user.id)
    rows = Notification.query.filter_by(user_id=g.current_user.id).order_by(Notification.created_at.desc()).limit(100).all()
    return jsonify({"notifications": [{"id": n.id, "food_item_id": n.food_item_id, "category": n.category, "title": n.title, "body": n.body, "due_date": n.due_date.isoformat() if n.due_date else None, "is_read": n.is_read, "created_at": n.created_at.isoformat(), "delivery": {"email_sent": bool(n.email_sent_at), "push_sent": bool(n.push_sent_at)}} for n in rows], "unread_count": sum(1 for n in rows if not n.is_read)})


@bp.put("/<notification_id>/read")
@auth_required
def mark_read(notification_id):
    row = Notification.query.filter_by(id=notification_id, user_id=g.current_user.id).first()
    if not row:
        return jsonify({"error": "Notification not found."}), 404
    row.is_read = True
    db.session.commit()
    return jsonify({"notification": {"id": row.id, "is_read": row.is_read}})


@bp.get("/preferences")
@auth_required
def get_preferences():
    settings = UserSettings.query.filter_by(user_id=g.current_user.id).first()
    if not settings:
        settings = UserSettings(user_id=g.current_user.id)
        db.session.add(settings)
        db.session.commit()
    return jsonify({"preferences": {"reminder_days": settings.reminder_days, "email_notifications": settings.email_notifications, "push_notifications": settings.push_notifications, "theme": settings.theme, "timezone": settings.timezone}})


@bp.put("/preferences")
@auth_required
def set_preferences():
    data = request.get_json(silent=True) or {}
    settings = UserSettings.query.filter_by(user_id=g.current_user.id).first()
    if not settings:
        settings = UserSettings(user_id=g.current_user.id)
        db.session.add(settings)
    if "reminder_days" in data:
        try:
            days = sorted({int(day) for day in data["reminder_days"]})
        except (TypeError, ValueError):
            return jsonify({"error": "Reminder days must be a list of whole days from 0 to 30."}), 400
        if any(day < 0 or day > 30 for day in days):
            return jsonify({"error": "Reminder days must be between 0 and 30."}), 400
        settings.reminder_days = days
    for key in ("email_notifications", "push_notifications"):
        if key in data:
            setattr(settings, key, bool(data[key]))
    if "theme" in data and data["theme"] in {"light", "dark"}:
        settings.theme = data["theme"]
    if "timezone" in data:
        settings.timezone = str(data["timezone"])[:64]
    db.session.commit()
    return get_preferences()


@bp.post("/devices")
@auth_required
def register_device():
    data = request.get_json(silent=True) or {}
    token = str(data.get("expo_push_token") or "").strip()
    platform = str(data.get("platform") or "android").lower()
    if not token.startswith(("ExponentPushToken[", "ExpoPushToken[")) or len(token) > 255:
        return jsonify({"error": "Provide a valid Expo push token from the mobile app."}), 400
    if platform not in {"android", "ios"}:
        return jsonify({"error": "Platform must be android or ios."}), 400
    device = PushDevice.query.filter_by(user_id=g.current_user.id, expo_push_token=token).first()
    if not device:
        device = PushDevice(user_id=g.current_user.id, expo_push_token=token, platform=platform)
        db.session.add(device)
    else:
        device.last_seen_at = utcnow()
        device.platform = platform
    db.session.commit()
    return jsonify({"message": "Push device registered.", "device_id": device.id}), 201


@bp.delete("/devices/<device_id>")
@auth_required
def unregister_device(device_id):
    device = PushDevice.query.filter_by(id=device_id, user_id=g.current_user.id).first()
    if not device:
        return jsonify({"error": "Device not found."}), 404
    db.session.delete(device)
    db.session.commit()
    return jsonify({"message": "Push device removed."})
