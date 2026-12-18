## Windows setup and India edition

Read [START-HERE.md](START-HERE.md) first. Run Start-FoodGuard.cmd for local SQLite.

# FoodGuard AI

FoodGuard AI is a responsive food-inventory product with a React/Vite web app, a Flask REST API, MySQL-compatible persistence and an Expo/React Native Android client. The web/API Preview and Android JavaScript bundle have been built and checked in this project. A signed APK and physical-device run were not performed; connecting real email, push and production-storage credentials is an operator setup step.

## What the app does

- User registration/login, bcrypt password hashing, JWT sessions, role-protected administration, profile/settings and single-use, expiring password-reset tokens.
- Food inventory with actual item-photo upload, search, category/storage filters, expiry sorting, edits, soft removal and recorded consumption/waste.
- Dashboard totals, near-date items, activity, charts, inventory-based use-first/storage suggestions and an optional managed-LLM recipe suggestion with a deterministic fallback.
- See START-HERE.md for Indian NHB reference conditions, USDA fallback, image training sources and limits.
- Experimental eight-fruit appearance model plus limited OpenCV observations. Shelf-life dates use rules.
- Web pages for alerts, analytics, admin, inventory, photo review and estimates. The Android source includes account, inventory/detail, dashboard, prediction, scanner, notification, analytics and settings screens.

FoodKeeper data is old reference guidance, not personalized validation. FoodGuard withholds a numeric result when the reference does not support an estimate, does not extend a manufacturer date, and cannot verify food safety from an image or score. Read [`FOOD_SAFETY_AND_ASSETS.md`](FOOD_SAFETY_AND_ASSETS.md) for the source, version, interpretation and photograph provenance.

## Project map

```text
frontend/              React/Vite web pages, components, charts and API client
backend/               Flask API, SQLAlchemy models, auth, services, migrations and tests
mobile/                Expo Android JavaScript source and native configuration
ai/                    FoodKeeper parser, transparent rule engine, OpenCV cues, optional trainer
database/              MySQL schema, category seed and FoodKeeper reference data
docs/API.md             REST API reference
```

## Local development

Use Node.js 22, Python 3.12 and MySQL 8. Create an empty local MySQL database named `foodguard` through XAMPP/phpMyAdmin, or use the local SQLite test path. Do not point these steps or test commands at the project's managed database: it is shared by Preview and production.

Copy `.env.example` to `.env`. For XAMPP, set `DATABASE_URL` to `mysql+pymysql://USER:PASSWORD@127.0.0.1:3306/foodguard` (URL-encode special characters in the password), and set a unique `FOODGUARD_JWT_SECRET`. Generate a secret with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Keep `.env` private.

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
npm ci
npm --prefix frontend ci
python -m backend.init_db
npm run dev
```

The Vite web app listens on port `3000`; it proxies `/api` to the Flask listener on `5001`. The Flask API serves the built React app on a single production port. `GET /api/health` is the unauthenticated health response. The dev database initializer creates missing schema and reference categories without dropping rows. You may instead apply `database/schema.sql` and `database/seed.sql` directly to a newly created local MySQL database, then run `python -m backend.init_db` to record/apply additive upgrades.

### Local demo account and admin

Run `python -m backend.seed_demo` to create synthetic example inventory/history in a local SQLite or XAMPP database. The command asks for a unique password, refuses remote/shared database hosts, and clearly labels the sample records as demo data. Its food images are individual representative product photographs, not observations about anyone's actual pantry. To create an administrator, use `python -m backend.bootstrap_admin --email admin@example.test`; it asks for a private password, stores a bcrypt hash, refuses remote/shared database hosts and will not promote/overwrite an existing account. Neither script is intended for the managed Preview/production database.

### Safe checks

```bash
npm run build
npm run test:api
npm run check:python
```

API tests use isolated in-memory SQLite. The app's development server may use a configured database, but the test suite itself does not write to the shared managed database. Do not use demo/seed commands on the managed database.

## Android app

Install its independent lockfile with `cd mobile && npm ci`; verify SDK packages and project configuration with `npm run check`; create a JS bundle with `npm run export`. After Expo SDK patch alignment to `58.0.22`, Expo Doctor passed 20/20 checks and the Android bundle exported successfully in this workspace. A local Android emulator/device build requires the Android SDK/JDK and, for Expo push, an Expo project with a real device token.

Set `EXPO_PUBLIC_API_BASE_URL` to an API host reachable from the device before launching Expo. For an Android emulator, `10.0.2.2` refers to the development host; for a physical phone, use a reachable LAN address or public HTTPS origin. Do not use `localhost` on a physical phone. Set `EXPO_PUBLIC_PROJECT_ID` for the project-specific Expo push token. Run `npx expo start`, or use `npx expo prebuild --platform android` and `npx expo run:android` with the native toolchain installed. The app stores its JWT with Expo SecureStore and requests camera/gallery/notification permissions.

The 2026-11-01 mobile dependency audit recorded 11 moderate transitive Expo-toolchain findings and no high/critical findings. Details and official advisories are in [`mobile/SECURITY_AUDIT.md`](mobile/SECURITY_AUDIT.md); npm's suggested Expo 53 downgrade would be a major SDK change, so it was not applied. Re-run the audit and review compatible Expo fixes before a release build.

## AI, image and food-safety boundaries

`database/reference/foodkeeper.json` is the USDA FSIS English JSON reference (FMA-Data v128, modified 2018). The estimate engine uses only interpretable storage values and supported timeframes; units and assumptions are surfaced in the response. A freshness number is a reference-window indicator, not a safety score. Do not interpret an estimate as permission to ignore a product label or handling history.

The optional `ai/train_shelf_life_model.py` research pipeline requires at least 100 complete labeled observations, at least three food categories and at least 15 observations per category. Each row must carry a unique `observation_id`, `source_ref` and `license_or_consent` field. The script records these provenance fields but cannot verify their authenticity; an operator must independently validate the source, rights, representativeness and leakage before training. It uses a held-out category split and reports error metrics, but the output remains evaluation-only and is never loaded by the application. No training dataset or validated model is included, so the transparent FoodKeeper rules remain the runtime behavior.

Photo scan requires the correct category. See START-HERE.md for supported fruit types and evaluation.

## Email, push and reminder operation

Password resets and expiry-email delivery require SMTP values (`SMTP_HOST`, `SMTP_PORT`, optional `SMTP_USER`/`SMTP_PASSWORD`, `SMTP_FROM` and `FOODGUARD_PUBLIC_URL`). If SMTP is missing or rejects the message, the API does not report delivery as successful. Android push delivery requires the Expo project identifier, granted permission, a registered device token and a functioning push service.

Reminder periods are stored per user. The API synchronizes and dispatches pending expiry notices when an authenticated client refreshes `GET /api/notifications`; this project does not run an unattended scheduler when the app is closed. For unattended daily email/push, deploy a secured recurring worker that calls the existing notification service, or connect a platform scheduler before claiming background delivery.

User food photographs are optimized and sent to managed project storage when its runtime service variables are present. Local XAMPP/SQLite development uses the local upload adapter. Do not place private provider keys in frontend or Expo public variables.

## Deployment

The root `Dockerfile` builds Vite assets and runs Gunicorn/Flask on `PORT` (default `3000`) in production mode. MySQL connections use verified TLS in production, with the system trust store by default; supply `FOODGUARD_DB_SSL_CA` when the database uses a private CA. Local XAMPP can leave `FOODGUARD_DB_SSL=false`. The app uses runtime `DATABASE_URL` and secrets; do not bake credentials into the image. Configure the Webdev container health path to `/api/health`, provide a production MySQL URL, JWT secret, allowed web origin, storage integration and SMTP/Expo settings as required. Container-local files are temporary; keep user media in managed storage. Build/Preview success is not a published deployment. Public publishing was not performed as part of this implementation.

## API and sources

See [`docs/API.md`](docs/API.md) for routes, authentication and request shapes. See [`database/migrations/README.md`](database/migrations/README.md) for additive schema upgrades. See [`mobile/README.md`](mobile/README.md) for the Expo-specific setup details.