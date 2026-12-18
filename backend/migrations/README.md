# FoodGuard schema migrations

FoodGuard stores migration versions in `schema_migrations`. `python -m backend.init_db` creates any missing mapped tables, inserts only missing category references, records the initial schema checksum and applies only previously unrecorded additive upgrades. It never drops/rebuilds user tables or overwrites category edits. The production WSGI entry point calls the same idempotent initializer before serving.

## Current versions

- `001_foodguard_initial` records the current initial relational schema in `database/schema.sql` and SQLAlchemy metadata.
- `002_food_item_archive_state` adds the `is_archived` flag and lookup index to pre-existing `food_items`. It preserves every existing row and is safe to rerun.

New installations can apply `database/schema.sql` plus the idempotent reference categories in `database/seed.sql`; `python -m backend.init_db` also prepares the schema and seeds any missing categories. Do not run destructive schema reset commands against the managed MySQL database: development and publication share it.

The archive flag replaces hard deletion for normal inventory removal so completed consumption/waste and prediction history remain available to analytics and audit. Archived items are omitted from active pantry queries and expiry reminders.
