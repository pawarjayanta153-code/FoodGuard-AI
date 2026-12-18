# FoodGuard REST API

The Flask API uses `/api`. JSON endpoints return JSON errors as `{"error":"..."}`; authenticated requests use `Authorization: Bearer <token>`. Registration and login return `{ "user": ..., "token": ... }`. Web stores the token in session storage; Android uses Expo SecureStore. User-owned food, notification, image-history, settings and prediction queries are scoped to the authenticated account. `/api/admin/*` routes require the `ADMIN` role on the server.

## Public and account routes

- `GET /api/health` — unauthenticated JSON liveness response.
- `POST /api/auth/register` — JSON `{name,email,password}`; password must be 10–128 characters. Creates a `USER` and settings row.
- `POST /api/auth/login` — JSON `{email,password}`.
- `POST /api/auth/logout` — authenticated token revocation.
- `GET /api/auth/profile` and `PUT /api/auth/profile` — read/update the signed-in user's display name.
- `POST /api/auth/forgot-password` — JSON `{email}`; always returns a generic `202` response. Reset messages require configured SMTP.
- `POST /api/auth/reset-password` — JSON `{token,password}`; a token is single-use and expires after 30 minutes.

## Inventory routes

- `GET /api/food/categories` — active category choices.
- `GET /api/food?q=milk&category=Dairy&storage=Refrigerator&sort=expiry` — active non-empty records. `sort=name` is also supported and `expired=true` filters to expired label/estimate dates.
- `POST /api/food` — `multipart/form-data`, including an actual `image` file and fields `name`, `category`, `storage_type`, `purchase_date`, `quantity`, and `unit`; opening/manufacturing/label dates, temperature, packaging, initial condition, notes and unit cost are optional.
- `GET /api/food/{id}` — one owned active item.
- `PUT /api/food/{id}` — JSON or multipart update; attach `image` to replace the photo.
- `DELETE /api/food/{id}` — archives it from active inventory; consumption/waste history remains recorded.
- `POST /api/food/{id}/consume` and `POST /api/food/{id}/waste` — JSON `{quantity,note?}` or `{quantity,reason?}`; quantity must be positive and no greater than the available quantity.

Image uploads accept JPEG, PNG and WebP, must decode as an image, be at least 80×80 pixels and stay within the configured size limit. The server re-encodes and resizes to a bounded JPEG before storing it.

## Estimates and visible-photo cues

- `POST /api/ai/predict-expiry` — JSON may supply an owned `food_item_id`, or standalone input fields: `food_name`, `category`, `storage_type`, `purchase_date`, `opening_date`, `manufacture_date`, `manufacturer_expiry_date`, `storage_temperature_c`, `packaging_type` and `initial_condition`. The response includes a saved prediction plus its result/assumptions, confidence, references, date window, score (when supported), limitations and warnings.
- `GET /api/ai/history` or `GET /api/ai/prediction-history` — the caller's saved estimate and image-analysis history.
- `POST /api/ai/analyze-freshness` — `multipart/form-data` with `image`, optional user-selected `category`, and optional owned `food_item_id`. Results are conservative OpenCV visible-cue observations, not a category classifier or safety judgement.

For linked predictions, the most recently uploaded item's photo-analysis cue is attached as limited context when available. Category may constrain FoodKeeper matches; packaging, adverse condition, temperature and photo observations are explicitly qualified because this reference has no supported numeric modifiers for them. These context fields do not change the reference date range.

## Dashboard, notification and recommendation routes

- `GET /api/dashboard/stats` — live counts, seven-day expiry series, category distribution, estimated recorded waste value, consumption-event count and recent activity. Consumption events are logs, not verified food saved.
- `GET /api/dashboard/analytics` — recorded monthly/weekly waste, recorded consumed value, category losses, on-hand expired quantities and `recorded_consumption_share_pct` (recorded consumed value divided by recorded consumed plus waste value). This is not a counterfactual waste-reduction measurement.
- `GET /api/dashboard/insights` and `GET /api/dashboard/recipes` — consume-first items, storage guidance and inventory-constrained recipe suggestions/fallbacks.
- `GET /api/notifications` — refreshes the caller's reminder records and attempts configured delivery; includes read state and honest email/push delivery flags.
- `PUT /api/notifications/{id}/read` — marks an owned notification as read.
- `GET/PUT /api/notifications/preferences` — reminder days, email/push preferences, theme and timezone.
- `POST /api/notifications/devices` — register an Expo device token; `DELETE /api/notifications/devices/{device_id}` removes an owned token.

## Admin routes

All require an active administrator token:

- `GET /api/admin/users?q=...`; `PATCH /api/admin/users/{id}` to change role/active state.
- `GET /api/admin/analytics`; `GET /api/admin/predictions` for saved-estimate metadata.
- `GET/POST /api/admin/categories`; `PATCH /api/admin/categories/{id}` to manage app categories.
- `GET /api/admin/reference-data?q=apple&limit=15` to search and inspect the bundled USDA FoodKeeper rows and timing values; the official source dataset is read-only in the console.

Material administrator changes create audit-log entries. Self-demotion/deactivation is rejected, and at least one category must remain active.

## Example

```bash
TOKEN='copy-token-from-login-response'
curl -sS http://localhost:5001/api/food \
  -H "Authorization: Bearer $TOKEN"
```

The Vite Preview serves the web app on port `3000` and proxies `/api` to Flask on port `5001`. The production container serves web and API on its configured `PORT`.
