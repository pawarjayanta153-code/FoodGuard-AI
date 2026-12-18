from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import Index, UniqueConstraint

from .extensions import db


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class TimestampMixin:
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)


class User(TimestampMixin, db.Model):
    __tablename__ = "users"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(254), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(16), nullable=False, default="USER", index=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)


class FoodCategory(TimestampMixin, db.Model):
    __tablename__ = "food_categories"
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(64), nullable=False, unique=True)
    slug = db.Column(db.String(64), nullable=False, unique=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    sort_order = db.Column(db.Integer, nullable=False, default=0)


class FoodItem(TimestampMixin, db.Model):
    __tablename__ = "food_items"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("food_categories.id"), nullable=False, index=True)
    name = db.Column(db.String(160), nullable=False, index=True)
    image_url = db.Column(db.String(1024), nullable=True)
    storage_type = db.Column(db.String(32), nullable=False)
    purchase_date = db.Column(db.Date, nullable=False)
    opening_date = db.Column(db.Date, nullable=True)
    manufacture_date = db.Column(db.Date, nullable=True)
    manufacturer_expiry_date = db.Column(db.Date, nullable=True)
    quantity = db.Column(db.Numeric(12, 3), nullable=False, default=Decimal("1"))
    is_archived = db.Column(db.Boolean, nullable=False, default=False, index=True)
    unit = db.Column(db.String(32), nullable=False, default="item")
    storage_temperature_c = db.Column(db.Numeric(5, 2), nullable=True)
    packaging_type = db.Column(db.String(80), nullable=True)
    initial_condition = db.Column(db.String(48), nullable=True)
    notes = db.Column(db.Text, nullable=True)
    unit_cost = db.Column(db.Numeric(12, 2), nullable=True)
    estimated_expiry_date = db.Column(db.Date, nullable=True)
    last_prediction_id = db.Column(db.String(36), nullable=True)
    category = db.relationship("FoodCategory")
    __table_args__ = (Index("ix_food_user_expiry", "user_id", "manufacturer_expiry_date"),)


class FoodImage(TimestampMixin, db.Model):
    __tablename__ = "food_images"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="CASCADE"), nullable=True, index=True)
    image_url = db.Column(db.String(1024), nullable=False)
    analysis_json = db.Column(db.JSON, nullable=True)
    uploaded_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class AIPrediction(TimestampMixin, db.Model):
    __tablename__ = "ai_predictions"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="SET NULL"), nullable=True, index=True)
    engine = db.Column(db.String(80), nullable=False)
    result_json = db.Column(db.JSON, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class PredictionHistory(TimestampMixin, db.Model):
    __tablename__ = "prediction_history"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    prediction_id = db.Column(db.String(36), db.ForeignKey("ai_predictions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="SET NULL"), nullable=True, index=True)
    event_type = db.Column(db.String(32), nullable=False, default="expiry_prediction")
    result_json = db.Column(db.JSON, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Notification(TimestampMixin, db.Model):
    __tablename__ = "notifications"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="CASCADE"), nullable=True)
    category = db.Column(db.String(24), nullable=False)
    title = db.Column(db.String(160), nullable=False)
    body = db.Column(db.String(512), nullable=False)
    due_date = db.Column(db.Date, nullable=True)
    is_read = db.Column(db.Boolean, nullable=False, default=False, index=True)
    dedupe_key = db.Column(db.String(255), nullable=False, unique=True)
    email_sent_at = db.Column(db.DateTime, nullable=True)
    push_sent_at = db.Column(db.DateTime, nullable=True)


class FoodConsumption(TimestampMixin, db.Model):
    __tablename__ = "food_consumption"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False, index=True)
    quantity = db.Column(db.Numeric(12, 3), nullable=False)
    unit = db.Column(db.String(32), nullable=False)
    outcome = db.Column(db.String(16), nullable=False, default="consumed")
    amount_value = db.Column(db.Numeric(12, 2), nullable=True)
    recorded_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)
    note = db.Column(db.String(512), nullable=True)


class FoodWasteRecord(TimestampMixin, db.Model):
    __tablename__ = "food_waste_records"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="SET NULL"), nullable=True, index=True)
    category_name = db.Column(db.String(64), nullable=False)
    food_name = db.Column(db.String(160), nullable=False)
    quantity = db.Column(db.Numeric(12, 3), nullable=False)
    unit = db.Column(db.String(32), nullable=False)
    estimated_loss = db.Column(db.Numeric(12, 2), nullable=True)
    reason = db.Column(db.String(80), nullable=True)
    recorded_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)


class StorageRecommendation(TimestampMixin, db.Model):
    __tablename__ = "storage_recommendations"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="CASCADE"), nullable=True, index=True)
    recommendation_type = db.Column(db.String(48), nullable=False)
    message = db.Column(db.Text, nullable=False)
    source_url = db.Column(db.String(1024), nullable=True)
    dismissed_at = db.Column(db.DateTime, nullable=True)


class UserSettings(TimestampMixin, db.Model):
    __tablename__ = "user_settings"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    theme = db.Column(db.String(16), nullable=False, default="light")
    timezone = db.Column(db.String(64), nullable=False, default="UTC")
    reminder_days = db.Column(db.JSON, nullable=False, default=lambda: [7, 3, 1, 0])
    email_notifications = db.Column(db.Boolean, nullable=False, default=False)
    push_notifications = db.Column(db.Boolean, nullable=False, default=False)


class AdminActivityLog(TimestampMixin, db.Model):
    __tablename__ = "admin_activity_logs"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    admin_user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = db.Column(db.String(80), nullable=False)
    target_type = db.Column(db.String(64), nullable=True)
    target_id = db.Column(db.String(36), nullable=True)
    details_json = db.Column(db.JSON, nullable=True)


class RevokedToken(db.Model):
    __tablename__ = "revoked_tokens"
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    jti_hash = db.Column(db.String(64), nullable=False, unique=True)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class PasswordReset(db.Model):
    __tablename__ = "password_resets"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = db.Column(db.String(64), nullable=False, unique=True)
    expires_at = db.Column(db.DateTime, nullable=False)
    used_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class SchemaMigration(db.Model):
    __tablename__ = "schema_migrations"
    version = db.Column(db.String(80), primary_key=True)
    checksum = db.Column(db.String(64), nullable=False)
    completed_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class InventoryActivity(db.Model):
    __tablename__ = "inventory_activity"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    food_item_id = db.Column(db.String(36), db.ForeignKey("food_items.id", ondelete="SET NULL"), nullable=True)
    activity_type = db.Column(db.String(32), nullable=False)
    summary = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)


class PushDevice(db.Model):
    __tablename__ = "push_devices"
    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expo_push_token = db.Column(db.String(255), nullable=False)
    platform = db.Column(db.String(16), nullable=False, default="android")
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    last_seen_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    __table_args__ = (UniqueConstraint("user_id", "expo_push_token", name="uq_push_device_user_token"),)
