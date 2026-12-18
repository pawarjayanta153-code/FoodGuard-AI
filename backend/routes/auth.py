from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import re
import secrets

import bcrypt
import jwt
from flask import Blueprint, current_app, g, jsonify, request
from flask_limiter.util import get_remote_address

from ..extensions import db, limiter
from ..models import PasswordReset, User, UserSettings, utcnow
from ..security import auth_required, token_hash
from ..services.mail import send_reset_email

bp = Blueprint("auth", __name__)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _user_json(user: User):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "created_at": user.created_at.isoformat()}


def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def _token_for(user: User) -> str:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    return jwt.encode({"sub": user.id, "role": user.role, "iat": now, "exp": now + timedelta(hours=current_app.config["JWT_TTL_HOURS"]), "jti": secrets.token_urlsafe(24)}, current_app.config["JWT_SECRET"], algorithm="HS256")


@bp.post("/register")
@limiter.limit("8 per hour", key_func=get_remote_address)
def register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = data.get("password")
    if len(name) < 2 or len(name) > 120:
        return jsonify({"error": "Name must contain 2–120 characters."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Enter a valid email address."}), 400
    if not isinstance(password, str) or len(password) < 10 or len(password) > 128:
        return jsonify({"error": "Password must contain 10–128 characters."}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists."}), 409
    user = User(name=name, email=email, password_hash=_hash_password(password), role="USER")
    db.session.add(user)
    db.session.flush()
    db.session.add(UserSettings(user_id=user.id))
    db.session.commit()
    return jsonify({"user": _user_json(user), "token": _token_for(user)}), 201


@bp.post("/login")
@limiter.limit("10 per minute", key_func=get_remote_address)
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    password = data.get("password")
    user = User.query.filter_by(email=email).first()
    if not user or not user.is_active or not isinstance(password, str) or not bcrypt.checkpw(password.encode("utf-8"), user.password_hash.encode("utf-8")):
        return jsonify({"error": "Email or password is incorrect."}), 401
    return jsonify({"user": _user_json(user), "token": _token_for(user)}), 200


@bp.post("/logout")
@auth_required
def logout():
    payload = g.jwt_payload
    expiry = datetime.fromtimestamp(payload["exp"], timezone.utc).replace(tzinfo=None)
    db.session.add(__import__("backend.models", fromlist=["RevokedToken"]).RevokedToken(jti_hash=token_hash(payload["jti"]), expires_at=expiry))
    db.session.commit()
    return jsonify({"message": "Signed out."}), 200


@bp.get("/profile")
@auth_required
def profile():
    return jsonify({"user": _user_json(g.current_user)}), 200


@bp.put("/profile")
@auth_required
def update_profile():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name") or "").strip()
    if len(name) < 2 or len(name) > 120:
        return jsonify({"error": "Name must contain 2–120 characters."}), 400
    g.current_user.name = name
    db.session.commit()
    return jsonify({"user": _user_json(g.current_user)}), 200


@bp.post("/forgot-password")
@limiter.limit("5 per hour", key_func=get_remote_address)
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    if EMAIL_RE.match(email):
        user = User.query.filter_by(email=email, is_active=True).first()
        if user:
            token = secrets.token_urlsafe(32)
            reset = PasswordReset(user_id=user.id, token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=utcnow() + timedelta(minutes=30))
            db.session.add(reset)
            db.session.commit()
            try:
                send_reset_email(user.email, token)
            except Exception:
                current_app.logger.warning("Password reset provider could not accept a message.")
    return jsonify({"message": "If an active account matches that address, reset instructions will be sent when email delivery is configured."}), 202


@bp.post("/reset-password")
@limiter.limit("8 per hour", key_func=get_remote_address)
def reset_password():
    data = request.get_json(silent=True) or {}
    token = data.get("token")
    password = data.get("password")
    if not isinstance(token, str) or not token or not isinstance(password, str) or len(password) < 10 or len(password) > 128:
        return jsonify({"error": "A valid reset token and a 10–128 character password are required."}), 400
    token_hash_value = hashlib.sha256(token.encode()).hexdigest()
    reset = PasswordReset.query.filter_by(token_hash=token_hash_value, used_at=None).first()
    if not reset or reset.expires_at < utcnow():
        return jsonify({"error": "This reset link is invalid or expired."}), 400
    user = db.session.get(User, reset.user_id)
    if not user:
        return jsonify({"error": "This reset link is invalid or expired."}), 400
    user.password_hash = _hash_password(password)
    reset.used_at = utcnow()
    db.session.commit()
    return jsonify({"message": "Password updated. Sign in with your new password."}), 200
