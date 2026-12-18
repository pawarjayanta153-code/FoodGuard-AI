"""Create one local FoodGuard administrator without embedding a demo credential."""

from __future__ import annotations

import argparse
from getpass import getpass

import bcrypt

from backend.app import create_app
from backend.extensions import db
from backend.models import AdminActivityLog, User, UserSettings


def require_local_database() -> None:
    url = db.engine.url
    if url.get_backend_name() == "sqlite":
        return
    if url.get_backend_name() == "mysql" and url.host in {None, "localhost", "127.0.0.1", "::1"}:
        return
    raise SystemExit("Refusing to change a shared/remote database. Point DATABASE_URL at local SQLite or XAMPP MySQL first.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True, help="Administrator email address")
    parser.add_argument("--name", default="FoodGuard Administrator", help="Administrator display name")
    args = parser.parse_args()
    email = args.email.strip().lower()
    password = getpass("Choose a unique admin password (10+ characters): ")
    confirm = getpass("Confirm admin password: ")
    if len(password) < 10 or len(password) > 128 or password != confirm:
        raise SystemExit("Password confirmation failed or length is outside 10–128 characters.")

    app = create_app()
    with app.app_context():
        require_local_database()
        if User.query.filter_by(email=email).first():
            raise SystemExit("That email already exists; the bootstrap utility will not promote or overwrite it.")
        user = User(name=args.name.strip()[:120], email=email, role="ADMIN", is_active=True,
                    password_hash=bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode())
        db.session.add(user)
        db.session.flush()
        db.session.add(UserSettings(user_id=user.id))
        db.session.add(AdminActivityLog(admin_user_id=user.id, action="local_admin_bootstrap",
                                        target_type="user", target_id=user.id,
                                        details_json={"source": "local_cli"}))
        db.session.commit()
        print(f"Local administrator created: {email}")


if __name__ == "__main__":
    main()
