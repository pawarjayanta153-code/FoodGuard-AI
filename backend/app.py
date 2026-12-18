from __future__ import annotations

from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from .config import Config
from .extensions import db, limiter

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "frontend" / "dist"
UPLOAD_DIR = Config.UPLOAD_DIR


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)
    db.init_app(app)
    limiter.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"], "allow_headers": ["Authorization", "Content-Type"], "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]}})

    from .routes.admin import bp as admin_bp
    from .routes.ai import bp as ai_bp
    from .routes.auth import bp as auth_bp
    from .routes.dashboard import bp as dashboard_bp
    from .routes.food import bp as food_bp
    from .routes.notifications import bp as notifications_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(food_bp, url_prefix="/api/food")
    app.register_blueprint(ai_bp, url_prefix="/api/ai")
    app.register_blueprint(dashboard_bp, url_prefix="/api/dashboard")
    app.register_blueprint(notifications_bp, url_prefix="/api/notifications")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")

    @app.get("/_app/health")
    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "foodguard-api"}), 200

    @app.get("/uploads/<path:filename>")
    def local_upload(filename):
        return send_from_directory(app.config["UPLOAD_DIR"], filename, conditional=True)

    @app.errorhandler(404)
    def not_found(error):
        if request.path.startswith("/api/") or request.path.startswith("/_app/"):
            return jsonify({"error": "Not found."}), 404
        if DIST.exists() and (DIST / "index.html").is_file():
            if request.path != "/":
                candidate = (DIST / request.path.lstrip("/"))
                if candidate.is_file() and DIST in candidate.resolve().parents:
                    return send_from_directory(DIST, request.path.lstrip("/"), conditional=True)
            return send_from_directory(DIST, "index.html")
        return jsonify({"message": "FoodGuard API is running. Use the Vite development server for the web interface."}), 200

    @app.errorhandler(413)
    def too_large(error):
        return jsonify({"error": "Upload exceeds the configured size limit."}), 413

    @app.errorhandler(500)
    def server_error(error):
        db.session.rollback()
        app.logger.exception("Unhandled FoodGuard request error")
        if request.path.startswith("/api/"):
            return jsonify({"error": "An unexpected server error occurred."}), 500
        return "An unexpected server error occurred.", 500

    @app.after_request
    def secure_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(self), microphone=()")
        return response

    return app
