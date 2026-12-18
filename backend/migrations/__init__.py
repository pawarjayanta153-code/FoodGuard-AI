"""Idempotent additive schema upgrades for earlier FoodGuard databases."""

from __future__ import annotations

from sqlalchemy import inspect, text


def add_food_item_archive_state(engine) -> None:
    tables = set(inspect(engine).get_table_names())
    if "food_items" not in tables:
        return

    inspector = inspect(engine)
    columns = {column["name"] for column in inspector.get_columns("food_items")}
    if "is_archived" not in columns:
        statement = (
            "ALTER TABLE food_items ADD COLUMN is_archived BOOLEAN NOT NULL DEFAULT FALSE"
            if engine.dialect.name == "mysql"
            else "ALTER TABLE food_items ADD COLUMN is_archived BOOLEAN NOT NULL DEFAULT 0"
        )
        with engine.begin() as connection:
            connection.execute(text(statement))

    index_names = {index["name"] for index in inspect(engine).get_indexes("food_items")}
    if "ix_food_items_is_archived" not in index_names:
        from backend.models import FoodItem

        next(i for i in FoodItem.__table__.indexes if i.name == "ix_food_items_is_archived").create(engine, checkfirst=True)


MIGRATIONS = [("002_food_item_archive_state", add_food_item_archive_state)]
