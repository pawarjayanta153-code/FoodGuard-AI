from __future__ import annotations

import hashlib
from pathlib import Path

from backend.app import create_app
from backend.extensions import db
from backend.migrations import MIGRATIONS
from backend.models import FoodCategory, SchemaMigration

INITIAL_VERSION = "001_foodguard_initial"
CATEGORY_NAMES = [
    ("Fruits", "fruits"), ("Vegetables", "vegetables"), ("Dairy", "dairy"),
    ("Meat", "meat"), ("Seafood", "seafood"), ("Bakery", "bakery"),
    ("Beverages", "beverages"), ("Grains", "grains"), ("Frozen Food", "frozen-food"),
    ("Cooked Food", "cooked-food"), ("Other", "other"),
]


def initialize_database(app=None):
    app = app or create_app()
    with app.app_context():
        # create_all adds missing tables; it never drops or overwrites existing rows.
        db.create_all()
        for order, (name, slug) in enumerate(CATEGORY_NAMES):
            if not FoodCategory.query.filter_by(name=name).first():
                db.session.add(FoodCategory(name=name, slug=slug, sort_order=order, is_active=True))
        schema_file = Path(__file__).resolve().parents[1] / "database" / "schema.sql"
        content = schema_file.read_bytes() if schema_file.exists() else b"SQLAlchemy model metadata v1"
        if not db.session.get(SchemaMigration, INITIAL_VERSION):
            db.session.add(SchemaMigration(version=INITIAL_VERSION, checksum=hashlib.sha256(content).hexdigest()))
        db.session.commit()

        applied = {row.version for row in SchemaMigration.query.all()}
        db.session.remove()
        for version, upgrade in MIGRATIONS:
            if version in applied:
                continue
            upgrade(db.engine)
            db.session.add(SchemaMigration(version=version, checksum=hashlib.sha256(version.encode()).hexdigest()))
            db.session.commit()
        db.session.remove()


if __name__ == "__main__":
    initialize_database()
    print("FoodGuard schema initialized additively; existing records were preserved.")
