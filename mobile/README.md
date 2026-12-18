# FoodGuard Android (Expo)

This is a standalone Expo React Native app in the monorepo. It calls the same Flask REST API and MySQL-backed account/inventory as the web UI. It does not contain a separate database.

## SDK and evidence

Expo's installer aligned this workspace to SDK patch `58.0.22` on 2026-11-01. The source of truth for platform setup is the [official Expo SDK documentation](https://docs.expo.dev/versions/latest/) and Expo's own installer, not a registry snapshot. Run `npx expo install --check` after dependency changes and use `npx expo install <package>` for native packages so Expo can select SDK-compatible versions.

## Configure and run

1. Install Python dependencies from the repository root (`python -m pip install -r requirements.txt`) and start the Flask API (`python -m backend.dev`). The API listens on port `5001`.
2. In `mobile/`, run `npm ci`, then verify the selected SDK with `npm run check` and verify JavaScript bundling with `npm run export`. Set `EXPO_PUBLIC_API_BASE_URL` to a base URL reachable from the target Android device. Android Emulator's host alias is commonly `http://10.0.2.2:5001`; a physical phone needs a reachable HTTPS or LAN host, not `localhost`.
3. Set `EXPO_PUBLIC_PROJECT_ID` to the actual Expo/EAS project ID to register remote push notifications. Do not invent a project ID or commit credentials.
4. Run `npx expo start`, open Expo Go or an Android development build, and grant camera/photo/notification permissions when requested.

Use the app's Sign in/Register flow with the same FoodGuard account as the web application. The bearer token is stored in `expo-secure-store`. Camera/gallery photos are uploaded to the same authenticated API. Push tokens are registered to `/api/notifications/devices`; actual delivery requires notification permission, a valid Expo project/device token, the Expo push service and a working network.

## Screens and flows

Splash, login, registration, dashboard, inventory, add food, food details, expiry estimate, camera/gallery visual-cue analysis, notifications, analytics, profile and settings. Tab screens use live API records; forms/actions send to the shared API. FoodKeeper estimates and CV observations remain explicitly limited and do not establish food safety.

## Android build and verification boundary

For local native development, run `npx expo run:android` with Android Studio/SDK and a connected emulator/device. For a distributable build, configure EAS for the user's Expo account and use its Android build workflow, for example `eas build --platform android --profile preview`. After aligning Expo to `58.0.22`, `npm run check` passed 20/20 Expo Doctor checks and `npm run export` produced the Android JavaScript bundle. No signed APK, physical-device camera session or real push delivery is claimed. Expiry emails/push dispatch are attempted when an authenticated client refreshes the notification API; there is no unattended notification worker in this project. The current transitive package findings are recorded in [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md). The project is not auto-published to an app store.
