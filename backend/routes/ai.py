from __future__ import annotations

from datetime import date
from io import BytesIO

from flask import Blueprint, g, jsonify, request
from werkzeug.datastructures import FileStorage

from ai.predictor import predict_expiry
from ai.vision import analyze_visible_cues
from ..extensions import db, limiter
from ..models import AIPrediction, FoodImage, FoodItem, PredictionHistory
from ..security import auth_required
from ..services.storage import ImageUploadError, store_food_photo

bp = Blueprint("ai", __name__)


def _input_from_item(item):
    return {
        "food_name": item.name,
        "category": item.category.name if item.category else "Other",
        "storage_type": item.storage_type,
        "purchase_date": item.purchase_date.isoformat(),
        "opening_date": item.opening_date.isoformat() if item.opening_date else None,
        "manufacture_date": item.manufacture_date.isoformat() if item.manufacture_date else None,
        "manufacturer_expiry_date": item.manufacturer_expiry_date.isoformat() if item.manufacturer_expiry_date else None,
        "storage_temperature_c": float(item.storage_temperature_c) if item.storage_temperature_c is not None else None,
        "packaging_type": item.packaging_type,
        "initial_condition": item.initial_condition,
    }


@bp.post("/predict-expiry")
@auth_required
@limiter.limit("30 per minute")
def predict():
    data = request.get_json(silent=True) or {}
    item_id = data.get("food_item_id")
    item = None
    if item_id:
        item = FoodItem.query.filter_by(id=item_id, user_id=g.current_user.id, is_archived=False).first()
        if not item:
            return jsonify({"error": "Food item not found."}), 404
        payload = _input_from_item(item)
        payload.update({key: value for key, value in data.items() if key in {"storage_humidity", "harvest_date"} and value not in (None, "")})
        latest_photo = FoodImage.query.filter_by(user_id=g.current_user.id, food_item_id=item.id).order_by(FoodImage.uploaded_at.desc()).first()
        if latest_photo and latest_photo.analysis_json and latest_photo.analysis_json.get("category") == payload["category"]:
            payload["visible_condition_observation"] = {
                "appearance": latest_photo.analysis_json.get("appearance"),
                "visible_cue": latest_photo.analysis_json.get("visible_cue"),
                "confidence": latest_photo.analysis_json.get("confidence", "low"),
                "observed_at": latest_photo.uploaded_at.isoformat(),
            }
    else:
        payload = data
        payload.pop("visible_condition_observation", None)
    try:
        result = predict_expiry(payload, date.today())
    except (TypeError, ValueError) as exc:
        return jsonify({"error": f"Prediction inputs are invalid: {exc}"}), 400
    prediction = AIPrediction(user_id=g.current_user.id, food_item_id=item.id if item else None, engine=result["engine"], result_json=result)
    db.session.add(prediction)
    db.session.flush()
    db.session.add(PredictionHistory(prediction_id=prediction.id, user_id=g.current_user.id, food_item_id=item.id if item else None, result_json=result))
    if item:
        item.estimated_expiry_date = date.fromisoformat(result["estimated_expiry_date"]) if result.get("estimated_expiry_date") else None
        item.last_prediction_id = prediction.id
    db.session.commit()
    return jsonify({"prediction_id": prediction.id, "prediction": result}), 200


@bp.get("/history")
@bp.get("/prediction-history")
@auth_required
def history():
    rows = PredictionHistory.query.filter_by(user_id=g.current_user.id).order_by(PredictionHistory.created_at.desc()).limit(100).all()
    images = FoodImage.query.filter_by(user_id=g.current_user.id).filter(FoodImage.analysis_json.isnot(None)).order_by(FoodImage.uploaded_at.desc()).limit(100).all()
    return jsonify({"history": [{"id": row.id, "prediction_id": row.prediction_id, "food_item_id": row.food_item_id, "event_type": row.event_type, "result": row.result_json, "created_at": row.created_at.isoformat()} for row in rows], "image_analysis_history": [{"id": image.id, "food_item_id": image.food_item_id, "image_url": image.image_url, "result": image.analysis_json, "created_at": image.uploaded_at.isoformat()} for image in images]})


@bp.post("/analyze-freshness")
@auth_required
@limiter.limit("15 per minute")
def analyze_freshness():
    upload = request.files.get("image")
    if not upload:
        return jsonify({"error": "Upload or capture a food photograph."}), 400
    raw = upload.stream.read()
    category = str(request.form.get("category") or "Other")
    item_id = request.form.get("food_item_id")
    item = None
    if item_id:
        item = FoodItem.query.filter_by(id=item_id, user_id=g.current_user.id, is_archived=False).first()
        if not item:
            return jsonify({"error": "Food item not found."}), 404
        category = item.category.name if item.category else category
    try:
        result = analyze_visible_cues(raw, category)
        stored = store_food_photo(FileStorage(stream=BytesIO(raw), filename=upload.filename or "food.jpg", content_type=upload.content_type), g.current_user.id)
    except (ValueError, ImageUploadError) as exc:
        return jsonify({"error": str(exc)}), 400
    image = FoodImage(user_id=g.current_user.id, food_item_id=item.id if item else None, image_url=stored, analysis_json=result)
    db.session.add(image)
    if item:
        item.image_url = stored
    db.session.commit()
    result["image_url"] = stored
    result["image_id"] = image.id
    return jsonify({"analysis": result}), 200

from . import weather  # register the weather route on the AI blueprint
