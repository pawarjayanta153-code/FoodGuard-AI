from __future__ import annotations

from datetime import date
import os

import requests

from ..extensions import db
from ..models import FoodItem, Notification, PushDevice, User, UserSettings, utcnow
from .mail import send_expiry_email


def item_alert_date(item: FoodItem):
    return item.manufacturer_expiry_date or item.estimated_expiry_date


def sync_expiry_notifications(user_id: str, today: date | None = None) -> int:
    today = today or date.today()
    settings = UserSettings.query.filter_by(user_id=user_id).first()
    reminder_days = settings.reminder_days if settings else [7, 3, 1, 0]
    try:
        reminder_days = sorted({max(0, int(day)) for day in reminder_days})
    except (TypeError, ValueError):
        reminder_days = [7, 3, 1, 0]
    made = 0
    for item in FoodItem.query.filter_by(user_id=user_id, is_archived=False).filter(FoodItem.quantity > 0).all():
        due = item_alert_date(item)
        if due is None:
            continue
        days = (due - today).days
        if days < 0:
            category, label = "expired", "Expired"
        elif days == 0:
            category, label = "today", "Expires today"
        elif days == 1:
            category, label = "tomorrow", "Expires tomorrow"
        elif days in reminder_days:
            category, label = f"{days}_days", f"Expires in {days} days"
        else:
            continue
        key = f"expiry:{user_id}:{item.id}:{due.isoformat()}:{category}"
        if Notification.query.filter_by(dedupe_key=key).first():
            continue
        db.session.add(Notification(user_id=user_id, food_item_id=item.id, category=category, title=label,
            body=f"{item.name} — check the package date and storage history; this reminder is not a safety determination.",
            due_date=due, dedupe_key=key))
        made += 1
    if made:
        db.session.commit()
    return made


def dispatch_pending_notifications(user_id: str) -> None:
    settings = UserSettings.query.filter_by(user_id=user_id).first()
    if not settings:
        return
    user = db.session.get(User, user_id)
    if not user:
        return
    pending = Notification.query.filter_by(user_id=user_id).order_by(Notification.created_at.desc()).limit(100).all()
    devices = PushDevice.query.filter_by(user_id=user_id).all() if settings.push_notifications else []
    for notice in pending:
        if settings.email_notifications and not notice.email_sent_at:
            try:
                if send_expiry_email(user.email, notice.title, notice.body):
                    notice.email_sent_at = utcnow()
            except Exception:
                # Keep the timestamp empty so an operator can retry after fixing SMTP.
                pass
        if devices and not notice.push_sent_at:
            payloads = [{"to": device.expo_push_token, "sound": "default", "title": notice.title,
                "body": notice.body, "data": {"notificationId": notice.id, "foodItemId": notice.food_item_id}}
                for device in devices]
            accepted = True
            try:
                response = requests.post("https://exp.host/--/api/v2/push/send", json=payloads, timeout=15)
                response.raise_for_status()
                tickets = response.json().get("data", [])
                accepted = bool(tickets) and all(ticket.get("status") == "ok" for ticket in tickets)
            except (requests.RequestException, ValueError, TypeError):
                accepted = False
            if accepted:
                notice.push_sent_at = utcnow()
    db.session.commit()
