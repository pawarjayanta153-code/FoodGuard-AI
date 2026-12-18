# Database migration path

The executable, versioned migration runner is in [`backend/migrations/`](../../backend/migrations/README.md). Run it with `python -m backend.init_db`; it seeds only missing reference categories and applies pending additive upgrades without dropping existing data. `database/schema.sql` is the current MySQL 8-compatible schema and `database/seed.sql` contains idempotent reference-category rows. Never use the migration or seed commands against the shared managed database for test/demo writes; use the isolated test suite or a local XAMPP database.
