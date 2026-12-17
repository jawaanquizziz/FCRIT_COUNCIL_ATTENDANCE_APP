# Council Attendance — Student & Member Attendance System

A production-ready, mobile-first **Council Attendance** system built with **Flutter (Material 3)** for Android & iOS and a **Node.js + Express + TypeScript + MongoDB Atlas** REST API backend.

---

## Key Features

- **Role-Based Access & Passwordless Staff 2FA**:
  - **Admin Login**: Username + Password authentication (`ADMIN`), full access to staff management, Google Authenticator provisioning, date-wise attendance tables, `.xlsx` Excel downloads, and WhatsApp sharing.
  - **Staff Login**: Passwordless **Username + 6-digit Google Authenticator (RFC 6238 TOTP)** authentication (`staff1`, `staff2`, `staff3`, or any staff added by Admin).
  - Multiple staff phones can be logged in and scanning simultaneously; `staff1` can scan a member **IN** and `staff2` can scan them **OUT**.
- **ID Card Barcode Scanning (`mobile_scanner`)**:
  - Supports existing physical ID card barcodes (Code 128, Code 39, EAN-13, QR, PDF417, DataMatrix, etc.) matched against `barcodeValue` or `rollNo` (`studentId`).
  - **1st scan** marks **IN**, **2nd scan** marks **OUT** (with campus duration), and **3rd+ scans** are rejected (`409 Conflict`).
  - Concurrency-safe atomic MongoDB updates (`findOneAndUpdate` + compound unique index `{ student: 1, date: 1 }`).
  - All dates and timestamps are generated strictly by the backend in **`Asia/Kolkata` (IST)**.
- **Scan-to-Register & Auto Check-In**:
  - Scanning an unregistered ID card automatically opens the **Register** tab with the **Roll No** pre-filled.
  - Free-text registration fields: **Full Name**, **Branch**, **Sem**, **Year of Study**, **Roll No**, and **Role**.
  - Registering a just-scanned member automatically marks them **Checked IN** at the same time.
  - Members remain stored permanently in MongoDB until explicitly deleted (which atomically removes the member and their attendance records).
- **Admin Date-Wise Excel Viewer & WhatsApp Sharing**:
  - View the complete date-wise attendance sheet (`IN`, `OUT`, and `ABSENT` members) right inside the **Admin** tab.
  - Download formatted `.xlsx` reports directly into the phone's public **Downloads** folder (`MediaStore.Downloads` on Android 10+).
  - Share `.xlsx` reports directly to **WhatsApp** / **WhatsApp Business** or the system share sheet via Android `FileProvider`.

---

## Project Structure

```text
attendance_etamax/
├── backend/                # Node.js + Express + TypeScript + Mongoose REST API
│   ├── src/
│   │   ├── config/         # Zod env validation, MongoDB Atlas & transactions, OpenAPI Swagger
│   │   ├── controllers/    # Auth, Users, Students/Members, Attendance, Analytics, Barcodes
│   │   ├── middleware/     # JWT auth, RBAC, Zod validation, rate limiter, error handler
│   │   ├── models/         # User, RefreshToken, Student, Attendance, BarcodeSample, BarcodeConfig
│   │   ├── routes/         # Versioned /api/v1 REST routes
│   │   ├── services/       # Business logic, atomic scan state machine, ExcelJS export, TOTP
│   │   ├── validators/     # Zod schemas
│   │   ├── utils/          # Asia/Kolkata timezone helpers, JWT, RFC 6238 TOTP, AppError
│   │   ├── seeds/          # Admin & 3 Google Authenticator Staff seeder
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/              # Jest + Supertest + MongoDB Memory Replica Set test suite
│   └── .env.example
├── mobile/                 # Flutter Material 3 Android & iOS App ("Council Attendance")
│   ├── lib/
│   │   ├── core/           # AppConfig, Dio API client + JWT refresh interceptor, SecureStorage
│   │   ├── models/         # Auth & Attendance models
│   │   ├── services/       # Auth, Attendance, Member, Admin (Excel & Share), Barcode services
│   │   └── screens/        # Login (Admin/Staff), Scanner, Register, Today, Admin Console
│   ├── android/            # MediaStore Downloads & FileProvider WhatsApp share integration
│   ├── ios/                # Camera & App Transport Security Info.plist configuration
│   └── test/               # Flutter model & widget tests
└── README.md
```

---

## 1. Backend Setup (`backend/`)

1. Configure environment variables (never commit `.env`):
   ```bash
   cd backend
   cp .env.example .env
   ```
   Update `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `SEED_*` values in `backend/.env`.

2. Install dependencies, build, and run automated tests:
   ```bash
   npm install
   npm run build
   npm test
   ```
   *(All 6 Jest test suites / 11 integration tests run against an in-memory MongoDB Replica Set.)*

3. Seed initial `ADMIN` and `staff1`–`staff3` (with Google Authenticator secrets) and start the API:
   ```bash
   npm run seed
   npm run dev
   ```
   - Health Check: `http://localhost:5000/api/v1/health`
   - OpenAPI / Swagger Docs: `http://localhost:5000/api/docs`

---

## 2. Mobile App Setup (`mobile/`)

1. Install Flutter dependencies:
   ```bash
   cd mobile
   flutter pub get
   flutter analyze
   ```

2. Build Android APKs (pointing to your backend URL):
   ```bash
   # Universal APK (all Android devices)
   flutter build apk --release --dart-define=API_BASE_URL=http://<YOUR_BACKEND_HOST>:5000/api/v1

   # Smaller per-ABI APKs (~21–27 MB)
   flutter build apk --release --split-per-abi --dart-define=API_BASE_URL=http://<YOUR_BACKEND_HOST>:5000/api/v1
   ```
   *(On Windows, if your user directory path contains spaces and Dart's `objective_c` hook fails, map a space-free drive with `subst W: "C:\Users\<Your Name>"` and build from `W:\...\mobile`.)*

3. Run on iOS (macOS + Xcode required):
   ```bash
   cd mobile
   flutter pub get
   cd ios && pod install && cd ..
   flutter run --release --dart-define=API_BASE_URL=http://<YOUR_BACKEND_HOST>:5000/api/v1
   ```
