from __future__ import annotations

from datetime import date, timedelta
from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image

from backend.app import create_app
from backend.init_db import initialize_database
from backend.models import FoodItem, User
from backend.extensions import db


@pytest.fixture()
def app(tmp_path, monkeypatch):
    monkeypatch.delenv("MANUS_API_URL", raising=False)
    monkeypatch.delenv("MANUS_API_KEY", raising=False)
    app = create_app({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        "JWT_SECRET": "foodguard-test-secret-not-for-production",
        "JWT_TTL_HOURS": 1,
        "LOCAL_UPLOADS": True,
        "UPLOAD_DIR": Path(tmp_path),
        "RATELIMIT_ENABLED": False,
        "CORS_ORIGINS": ["http://localhost"],
    })
    initialize_database(app)
    yield app
    with app.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def register(client, email="pantry@example.test", name="Pantry Owner"):
    response = client.post("/api/auth/register", json={"name": name, "email": email, "password": "A-Strong-Test-Password-123"})
    assert response.status_code == 201, response.get_json()
    data = response.get_json()
    assert "password_hash" not in data["user"]
    return data["user"], data["token"]


def headers(token):
    return {"Authorization": f"Bearer {token}"}


def image_upload():
    buffer = BytesIO()
    Image.new("RGB", (100, 100), (43, 110, 52)).save(buffer, format="JPEG")
    buffer.seek(0)
    return (buffer, "actual-food-photo.jpg", "image/jpeg")


def add_food(client, token, **overrides):
    values = {
        "name": "Apples",
        "category": "Fruits",
        "storage_type": "Refrigerator",
        "purchase_date": date.today().isoformat(),
        "quantity": "3",
        "unit": "pieces",
        "storage_temperature_c": "4.0",
        "packaging_type": "unsealed produce bag",
    }
    values.update(overrides)
    response = client.post("/api/food", data={**values, "image": image_upload()}, headers=headers(token), content_type="multipart/form-data")
    assert response.status_code == 201, response.get_json()
    return response.get_json()["item"]


def test_auth_registration_profile_password_validation_and_logout(client):
    user, token = register(client)
    profile = client.get("/api/auth/profile", headers=headers(token))
    assert profile.status_code == 200
    assert profile.get_json()["user"]["email"] == user["email"]

    too_short = client.post("/api/auth/register", json={"name": "AB", "email": "short@example.test", "password": "short"})
    assert too_short.status_code == 400
    login = client.post("/api/auth/login", json={"email": user["email"], "password": "A-Strong-Test-Password-123"})
    assert login.status_code == 200

    logout = client.post("/api/auth/logout", headers=headers(token))
    assert logout.status_code == 200
    assert client.get("/api/auth/profile", headers=headers(token)).status_code == 401


def test_inventory_photo_prediction_history_and_real_analytics(client):
    _, token = register(client)
    item = add_food(client, token, unit_cost="1.25", manufacturer_expiry_date=(date.today() + timedelta(days=10)).isoformat())
    assert item["name"] == "Apples"
    assert item["image_url"].startswith("/uploads/")

    listing = client.get("/api/food?q=apple&category=Fruits&storage=Refrigerator", headers=headers(token))
    assert listing.status_code == 200
    assert listing.get_json()["count"] == 1

    prediction = client.post("/api/ai/predict-expiry", json={"food_item_id": item["id"]}, headers=headers(token))
    assert prediction.status_code == 200, prediction.get_json()
    estimate = prediction.get_json()["prediction"]
    assert estimate["engine"] == "transparent_foodkeeper_baseline"
    assert estimate["manufacturer_expiry_date"] == item["manufacturer_expiry_date"]
    assert "cannot establish" in estimate["food_safety_warning"].lower()
    history = client.get("/api/ai/history", headers=headers(token)).get_json()
    assert history["history"][0]["event_type"] == "expiry_prediction"

    consume = client.post(f"/api/food/{item['id']}/consume", json={"quantity": 1}, headers=headers(token))
    assert consume.status_code == 200
    waste = client.post(f"/api/food/{item['id']}/waste", json={"quantity": 1, "reason": "expired"}, headers=headers(token))
    assert waste.status_code == 200
    analytics = client.get("/api/dashboard/analytics", headers=headers(token)).get_json()
    assert analytics["has_waste_records"] is True
    assert analytics["estimated_financial_loss"] == 1.25
    assert analytics["estimated_value_consumed"] == 1.25
    assert analytics["recorded_consumption_share_pct"] == 50.0
    assert "waste_reduction_percentage" not in analytics
    assert client.get("/api/dashboard/stats", headers=headers(token)).get_json()["consumption_events"] == 1

    removed = client.delete(f"/api/food/{item['id']}", headers=headers(token))
    assert removed.status_code == 200
    assert client.get("/api/food", headers=headers(token)).get_json()["count"] == 0
    # Soft archive preserves usage and loss history after removal from active inventory.
    assert client.get("/api/dashboard/analytics", headers=headers(token)).get_json()["estimated_financial_loss"] == 1.25


def test_user_cannot_read_another_users_inventory_or_prediction(client):
    _, owner_token = register(client, "owner@example.test")
    _, other_token = register(client, "other@example.test", "Other User")
    item = add_food(client, owner_token)
    assert client.get(f"/api/food/{item['id']}", headers=headers(other_token)).status_code == 404
    response = client.post("/api/ai/predict-expiry", json={"food_item_id": item["id"]}, headers=headers(other_token))
    assert response.status_code == 404
    assert client.get("/api/food", headers=headers(other_token)).get_json()["count"] == 0


def test_image_analysis_returns_limited_observation_and_safety_warning(client):
    _, token = register(client)
    payload = {"category": "Vegetables", "image": image_upload()}
    response = client.post("/api/ai/analyze-freshness", data=payload, headers=headers(token), content_type="multipart/form-data")
    assert response.status_code == 200, response.get_json()
    analysis = response.get_json()["analysis"]
    assert analysis["method"] == "opencv_hsv_visual_cues_v1"
    assert analysis["confidence"] == "low"
    assert analysis["detected_category"] is None
    assert "microbial contamination" in analysis["disclaimer"].lower()
    assert analysis["image_id"]

    unsupported = client.post("/api/ai/analyze-freshness", data={"category": "Meat", "image": image_upload()}, headers=headers(token), content_type="multipart/form-data").get_json()["analysis"]
    assert unsupported["visible_cue"] == "not_assessed"


def test_prediction_uses_food_category_and_carries_photo_context_without_numeric_adjustment(client):
    _, token = register(client)
    item = add_food(client, token, name="Apples", category="Fruits", packaging_type="plastic bag")
    photo = client.post("/api/ai/analyze-freshness", data={"food_item_id": item["id"], "image": image_upload()}, headers=headers(token), content_type="multipart/form-data")
    assert photo.status_code == 200
    predicted = client.post("/api/ai/predict-expiry", json={"food_item_id": item["id"]}, headers=headers(token)).get_json()["prediction"]
    assert predicted["foodkeeper_category"] == "Produce"
    assert predicted["visible_condition_observation"]["numeric_adjustment"] is False
    assert any("Packaging was recorded" in warning for warning in predicted["warnings"])
    assert any("does not change this date estimate" in warning for warning in predicted["warnings"])

    from ai.predictor import predict_expiry
    mismatch = predict_expiry({"food_name": "Apples", "category": "Dairy", "storage_type": "Refrigerator", "purchase_date": date.today().isoformat()})
    assert mismatch["estimated_expiry_date"] is None
    assert mismatch["requires_more_information"] == ["verify_food_category"]


def test_notifications_preferences_and_read_status_are_user_scoped(client):
    _, token = register(client)
    _, other_token = register(client, "second@example.test", "Second User")
    today_item = add_food(client, token, manufacturer_expiry_date=date.today().isoformat())
    data = client.get("/api/notifications", headers=headers(token))
    assert data.status_code == 200
    notice = next(row for row in data.get_json()["notifications"] if row["food_item_id"] == today_item["id"])
    assert notice["category"] == "today"
    assert notice["delivery"] == {"email_sent": False, "push_sent": False}
    assert client.put(f"/api/notifications/{notice['id']}/read", headers=headers(other_token)).status_code == 404
    read = client.put(f"/api/notifications/{notice['id']}/read", headers=headers(token))
    assert read.status_code == 200
    preferences = client.put("/api/notifications/preferences", json={"reminder_days": [7, 3, 1, 0], "email_notifications": True, "theme": "dark", "timezone": "Asia/Kolkata"}, headers=headers(token))
    assert preferences.status_code == 200
    assert preferences.get_json()["preferences"]["theme"] == "dark"
    assert preferences.get_json()["preferences"]["timezone"] == "Asia/Kolkata"


def test_admin_routes_require_role_and_allow_safe_category_management(client, app):
    user, user_token = register(client)
    assert client.get("/api/admin/analytics", headers=headers(user_token)).status_code == 403
    with app.app_context():
        account = db.session.get(User, user["id"])
        assert account is not None
        account.role = "ADMIN"
        db.session.commit()
    admin_login = client.post("/api/auth/login", json={"email": user["email"], "password": "A-Strong-Test-Password-123"})
    admin_token = admin_login.get_json()["token"]
    assert client.get("/api/admin/analytics", headers=headers(admin_token)).status_code == 200
    assert client.get("/api/admin/predictions", headers=headers(admin_token)).status_code == 200
    reference = client.get("/api/admin/reference-data?q=apples", headers=headers(admin_token))
    assert reference.status_code == 200
    assert reference.get_json()["editable"] is False
    assert reference.get_json()["items"][0]["category"] == "Produce"
    categories = client.get("/api/admin/categories", headers=headers(admin_token)).get_json()["categories"]
    other = next(category for category in categories if category["name"] == "Other")
    response = client.patch(f"/api/admin/categories/{other['id']}", json={"is_active": False}, headers=headers(admin_token))
    assert response.status_code == 200
    assert response.get_json()["category"]["is_active"] is False
    self_disable = client.patch(f"/api/admin/users/{user['id']}", json={"is_active": False}, headers=headers(admin_token))
    assert self_disable.status_code == 400


def test_prediction_requires_auth_and_numeric_date_is_not_invented(client):
    response = client.post("/api/ai/predict-expiry", json={"food_name": "Mystery dish", "category": "Other", "storage_type": "Refrigerator", "purchase_date": date.today().isoformat()})
    assert response.status_code == 401
    _, token = register(client)
    estimate = client.post("/api/ai/predict-expiry", json={"food_name": "Not in the reference data", "category": "Other", "storage_type": "Refrigerator", "purchase_date": date.today().isoformat()}, headers=headers(token)).get_json()["prediction"]
    assert estimate["estimated_expiry_date"] is None
    assert estimate["freshness_score"] is None
    assert estimate["requires_more_information"]


def test_password_reset_is_generic_single_use_and_changes_password(client, monkeypatch):
    user, _ = register(client, "reset@example.test")
    delivered = []
    monkeypatch.setattr("backend.routes.auth.send_reset_email", lambda email, token: delivered.append((email, token)))

    unknown = client.post("/api/auth/forgot-password", json={"email": "missing@example.test"})
    assert unknown.status_code == 202
    assert "missing@example.test" not in unknown.get_json()["message"]
    assert delivered == []

    requested = client.post("/api/auth/forgot-password", json={"email": user["email"]})
    assert requested.status_code == 202
    assert delivered[0][0] == user["email"]
    token = delivered[0][1]
    changed = client.post("/api/auth/reset-password", json={"token": token, "password": "A-New-Strong-Password-456"})
    assert changed.status_code == 200
    assert client.post("/api/auth/reset-password", json={"token": token, "password": "A-Second-Strong-Password-789"}).status_code == 400
    assert client.post("/api/auth/login", json={"email": user["email"], "password": "A-Strong-Test-Password-123"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": user["email"], "password": "A-New-Strong-Password-456"}).status_code == 200


def test_archive_migration_is_additive_and_repeatable(tmp_path):
    from sqlalchemy import create_engine, inspect, text
    from backend.migrations import add_food_item_archive_state

    engine = create_engine(f"sqlite:///{tmp_path / 'legacy.db'}")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE food_items (id TEXT PRIMARY KEY, quantity NUMERIC NOT NULL)"))
        connection.execute(text("INSERT INTO food_items (id, quantity) VALUES ('legacy-food', 2)"))
    add_food_item_archive_state(engine)
    add_food_item_archive_state(engine)
    columns = {column["name"] for column in inspect(engine).get_columns("food_items")}
    assert "is_archived" in columns
    with engine.connect() as connection:
        row = connection.execute(text("SELECT id, quantity, is_archived FROM food_items")).one()
    assert row[0] == "legacy-food"
    assert row[1] == 2
    assert row[2] == 0
    assert "ix_food_items_is_archived" in {index["name"] for index in inspect(engine).get_indexes("food_items")}
    engine.dispose()
