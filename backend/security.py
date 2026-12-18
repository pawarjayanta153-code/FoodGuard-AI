from __future__ import annotations

from datetime import datetime
from functools import wraps
import hashlib

import jwt
from flask import current_app, g, jsonify, request

from .extensions import db
from .models import RevokedToken, User


def token_hash(jti: str) -> str:
    return hashlib.sha256(jti.encode("utf-8")).hexdigest()


def auth_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify({"error": "Authentication required."}), 401
        token = header[7:].strip()
        try:
            payload = jwt.decode(token, current_app.config["JWT_SECRET"], algorithms=["HS256"])
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired. Sign in again."}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Invalid session."}), 401
        jti = payload.get("jti")
        if not jti or RevokedToken.query.filter_by(jti_hash=token_hash(jti)).first():
            return jsonify({"error": "Session has been signed out."}), 401
        user = db.session.get(User, payload.get("sub"))
        if not user or not user.is_active:
            return jsonify({"error": "Account is unavailable."}), 401
        g.current_user = user
        g.jwt_payload = payload
        return fn(*args, **kwargs)
    return wrapped


def admin_required(fn):
    @wraps(fn)
    @auth_required
    def wrapped(*args, **kwargs):
        if g.current_user.role != "ADMIN":
            return jsonify({"error": "Administrator access required."}), 403
        return fn(*args, **kwargs)
    return wrapped
