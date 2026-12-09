# Google Play Store Readiness Checklist — Inaiya Kanakku (`com.inaiyakanakku.app`)

This document captures all store-compliance links, listing assets, Data Safety answers, and build commands prepared in advance so the app can be submitted cleanly whenever you decide to publish.

---

## 1. Public Compliance URLs (Served on Web + Linked In-App)

Hosted via Vercel SPA routing ([vercel.json](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/vercel.json)) and [PublicLegalView.tsx](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/src/components/views/PublicLegalView.tsx), plus linked directly inside [AccountScreen.tsx](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/mobile/src/screens/AccountScreen.tsx) → **Privacy & Legal**:

| Play Console Field | Production URL | Notes |
|---|---|---|
| **Privacy Policy URL** | `https://www.inaiyakanakku.com/privacy` | Discloses account, Google OAuth, Photo Library (`expo-image-picker`), and billing/GST data usage & HTTPS encryption. |
| **Account & Data Deletion URL** | `https://www.inaiyakanakku.com/delete-account` | Self-service deletion portal allowing email/password or Google Sign-In verification + permanent deletion via `DELETE /api/v1/me` after typing `DELETE`. |
| **Terms of Service URL** | `https://www.inaiyakanakku.com/terms` | Subscription quotas, business record ownership, and deletion policy. |

---

## 2. Play Store Graphic Assets (`mobile/store-assets/`)

- **App Icon (`512 × 512` PNG)**: [play-store-icon-512.png](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/mobile/store-assets/play-store-icon-512.png)
- **Feature Graphic (`1024 × 500` PNG)**: [play-store-feature-graphic-1024x500.png](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/mobile/store-assets/play-store-feature-graphic-1024x500.png)
- **Screenshots (To capture when ready)**: Take at least 2–4 phone screenshots (`1080×1920` or `9:16`) covering:
  1. Dashboard Overview
  2. Invoice Creation (Customer & Product searchable dropdowns + GST)
  3. Customers & Products Catalog
  4. Account, Profile Photo & Light/Dark Theme Selector

---

## 3. Data Safety & App Access Form Summary

- **Does the app collect or share required user data?** Yes (collects; **does not share** with third-party advertisers/brokers).
- **Data types collected**:
  - **Personal info**: Name, Email address, User IDs (account management & authentication).
  - **Photos and videos**: Profile avatar photo (optional, user-initiated via `expo-image-picker`).
  - **Financial info**: Customer invoices, line items, and payment receipts stored inside your tenant workspace (`app functionality`).
- **Security practices**:
  - Data encrypted in transit (HTTPS/TLS).
  - Users can request data/account deletion at `https://www.inaiyakanakku.com/delete-account`.
- **App Access (Play Review)**: Provide a test workspace email & password (or allow Google Sign-In) in Play Console's **App Access** section so reviewers can sign in cleanly.

---

## 4. App Versioning & Production `.aab` Build Commands

Configured in [app.json](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/mobile/app.json) (`package: "com.inaiyakanakku.app"`, `version: "1.0.0"`, `android.versionCode: 1`, [withAndroidReleaseSigning.js](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/mobile/plugins/withAndroidReleaseSigning.js) for CI keystore signing & dynamic `ANDROID_VERSION_CODE`, plus `expo-build-properties` with R8 minification/resource shrinking, `useLegacyPackaging: true`, and `buildArchs: ["arm64-v8a"]` for compact ~15–20 MB APKs):

> Note: If you want the Play Store `.aab` to also cover legacy 32-bit ARM devices, add `"armeabi-v7a"` to `android.buildArchs` in `mobile/app.json` (Play Store serves per-device splits from `.aab` so users still only download one architecture).

1. **Build Play Store App Bundle (`.aab`) & `.apk` via GitHub Actions**:
   - Trigger automatically by pushing to `main` (touching `mobile/**`), pushing a `mobile-v*` tag, or manually via **GitHub Actions → Build Android App (APK & AAB) → Run workflow** (`both` or `aab`).
   - Configured in [android-build.yml](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/.github/workflows/android-build.yml) (with signing secrets stored in `inaiyakanakku/inaiyakanakku` GitHub Secrets).
2. **Release Upload**: Download `inaiya-kanakku.aab` from the GitHub Actions run artifacts (or GitHub Release `latest-android`) and upload it in Google Play Console under **Testing → Internal testing** or **Closed testing** (12 testers for 14 days if using a personal Google Play Developer account; direct Production allowed for verified Organization accounts).
