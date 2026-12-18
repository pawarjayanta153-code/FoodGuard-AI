"""Seed a clearly identified local demo account; never run against a remote/shared database."""

from __future__ import annotations

import argparse
from datetime import date, timedelta
from decimal import Decimal
from getpass import getpass

import bcrypt

from ai.predictor import predict_expiry
from backend.app import create_app
from backend.extensions import db
from backend.models import (
    AIPrediction, AdminActivityLog, FoodCategory, FoodConsumption, FoodImage,
    FoodItem, FoodWasteRecord, InventoryActivity, Notification,
    PredictionHistory, StorageRecommendation, User, UserSettings,
)

SAMPLES = [
    {"name": "Red apples", "category": "Fruits", "storage": "Refrigerator", "days_ago": 1,
     "quantity": "4", "unit": "items", "cost": "0.65", "image": "/images/food/apples.jpg",
     "packaging": "Loose produce", "condition": "Looks intact"},
    {"name": "Milk", "category": "Dairy", "storage": "Refrigerator", "days_ago": 2,
     "quantity": "1.5", "unit": "L", "cost": "2.40", "image": "/images/food/milk.jpg",
     "packaging": "Sealed carton", "condition": "Unopened", "opened_days_ago": 1, "label_days": 4},
    {"name": "Bread loaf", "category": "Bakery", "storage": "Room Temperature", "days_ago": 2,
     "quantity": "1", "unit": "loaf", "cost": "3.25", "image": "/images/food/bread.jpg",
     "packaging": "Paper bag", "condition": "Looks intact", "label_days": 3},
    {"name": "Tomatoes", "category": "Vegetables", "storage": "Refrigerator", "days_ago": 1,
     "quantity": "5", "unit": "items", "cost": "0.48", "image": "/images/food/tomatoes.jpg",
     "packaging": "Loose produce", "condition": "Looks intact"},
]


def require_local_database() -> None:
    url = db.engine.url
    if url.get_backend_name() == "sqlite":
        return
    if url.get_backend_name() == "mysql" and url.host in {None, "localhost", "127.0.0.1", "::1"}:
        return
    raise SystemExit("Refusing to seed a shared/remote database. Point DATABASE_URL at local SQLite or XAMPP MySQL first.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", default="demo@foodguard.local")
    args = parser.parse_args()
    password = getpass("Set a unique password for the local demo account: ")
    confirm = getpass("Confirm demo password: ")
    if len(password) < 10 or len(password) > 128 or password != confirm:
        raise SystemExit("Password confirmation failed or length is outside 10–128 characters.")

    app = create_app()
    with app.app_context():
        require_local_database()
        email = args.email.strip().lower()
        if User.query.filter_by(email=email).first():
            raise SystemExit("That email already exists; no existing records were changed.")
        categories = {row.name: row for row in FoodCategory.query.filter_by(is_active=True).all()}
        missing = sorted({sample["category"] for sample in SAMPLES} - categories.keys())
        if missing:
            raise SystemExit(f"Initialize FoodGuard reference categories first; missing: {', '.join(missing)}")

        user = User(name="FoodGuard Demo", email=email, role="USER", is_active=True,
                    password_hash=bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode())
        db.session.add(user)
        db.session.flush()
        db.session.add(UserSettings(user_id=user.id, timezone="UTC", reminder_days=[7, 3, 1, 0]))
        today = date.today()
        seeded = {}
        for sample in SAMPLES:
            purchase_date = today - timedelta(days=sample["days_ago"])
            item = FoodItem(
                user_id=user.id, category_id=categories[sample["category"]].id,
                name=sample["name"], image_url=sample["image"], storage_type=sample["storage"],
                purchase_date=purchase_date,
                opening_date=today - timedelta(days=sample["opened_days_ago"]) if sample.get("opened_days_ago") is not None else None,
                manufacturer_expiry_date=today + timedelta(days=sample["label_days"]) if sample.get("label_days") is not None else None,
                quantity=Decimal(sample["quantity"]), unit=sample["unit"],
                packaging_type=sample["packaging"], initial_condition=sample["condition"],
                unit_cost=Decimal(sample["cost"]), is_archived=False,
            )
            db.session.add(item)
            db.session.flush()
            seeded[sample["name"]] = item
            db.session.add(FoodImage(user_id=user.id, food_item_id=item.id, image_url=item.image_url))
            db.session.add(InventoryActivity(user_id=user.id, food_item_id=item.id,
                                             activity_type="created", summary=f"Added {item.name} (local demo)"))
            inputs = {
                "food_name": item.name, "category": sample["category"], "storage_type": item.storage_type,
                "purchase_date": item.purchase_date.isoformat(),
                "opening_date": item.opening_date.isoformat() if item.opening_date else None,
                "manufacturer_expiry_date": item.manufacturer_expiry_date.isoformat() if item.manufacturer_expiry_date else None,
                "packaging_type": item.packaging_type, "initial_condition": item.initial_condition,
            }
            result = predict_expiry(inputs, today)
            record = AIPrediction(user_id=user.id, food_item_id=item.id, engine=result["engine"], result_json=result)
            db.session.add(record)
            db.session.flush()
            db.session.add(PredictionHistory(prediction_id=record.id, user_id=user.id,
                                             food_item_id=item.id, result_json=result))
            if result.get("estimated_expiry_date"):
                item.estimated_expiry_date = date.fromisoformat(result["estimated_expiry_date"])
            item.last_prediction_id = record.id
            if result.get("storage_recommendation"):
                db.session.add(StorageRecommendation(
                    user_id=user.id, food_item_id=item.id, recommendation_type="storage",
                    message=result["storage_recommendation"], source_url=result.get("reference_url"),
                ))

        apple = seeded["Red apples"]
        milk = seeded["Milk"]
        bread = seeded["Bread loaf"]
        db.session.add(FoodConsumption(user_id=user.id, food_item_id=apple.id, quantity=Decimal("1"),
                                       unit=apple.unit, outcome="consumed", amount_value=Decimal("0.65"),
                                       note="Sample demo log"))
        db.session.add(FoodWasteRecord(user_id=user.id, food_item_id=milk.id, category_name="Dairy",
                                       food_name="Milk", quantity=Decimal("0.25"), unit="L",
                                       estimated_loss=Decimal("0.60"), reason="sample_demo"))
        db.session.add(Notification(
            user_id=user.id, food_item_id=bread.id, category="expiring", title="Demo reminder: Bread loaf",
            body="This example notice is synthetic demo data. Check the package and handling history.",
            due_date=bread.manufacturer_expiry_date, dedupe_key=f"demo:{user.id}:bread:{today.isoformat()}",
        ))
        db.session.add(AdminActivityLog(action="local_demo_seed_created", target_type="demo_user",
                                        target_id=user.id, details_json={"email": email, "synthetic_sample_data": True}))
        db.session.commit()
        print(f"Created local demo account {email} with sample records. These values are demo data, not household observations.")


if __name__ == "__main__":
    main()
