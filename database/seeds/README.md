# Seed scripts

These scripts fill Firebase with fictional demo data. They write to the **local emulator** by default.
They only write to the shared cloud project `pci-colombo-team-f` when you add the `--cloud` flag
(`npm run seed:cloud`). The safety check for both modes is in `target.cjs`.

## Seed the shared cloud project (Yasasmi only, once)

Run this **only from Yasasmi's laptop**. Running it again is safe: it updates the same demo
records and doesn't create duplicates. It does **not** run `seed-services.cjs`, which stays emulator-only.

```powershell
cd database\seeds
npm install
$env:GOOGLE_APPLICATION_CREDENTIALS = (Resolve-Path ..\..\server\serviceAccountKey.json).Path
$env:DEMO_TEST_PASSWORD = "ask-the-leader"   # never commit this
npm run seed:cloud
```

The first line of each script must say `CLOUD MODE: writing to the shared project pci-colombo-team-f`.
Check the data in the Firebase console (Firestore and Authentication).

## Seed the local emulator (Windows PowerShell)

1. Terminal 1, in the `Group-F` folder: `firebase emulators:start`
2. Terminal 2:

```powershell
cd database\seeds
npm install
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
$env:DEMO_TEST_PASSWORD="ask-the-leader"   # never commit this
npm run seed
```
3. Check the data at http://127.0.0.1:4000/firestore

The emulator forgets all data when it stops, so run `npm run seed` again each time.

## What each script creates (run order)

| # | Script | npm command | Creates |
|---|---|---|---|
| 1 | `seed-auth.cjs` | `npm run seed:auth` | 4 test logins + `users` profiles (`role`, `status`) |
| 2 | `seed-phase2.cjs` | `npm run seed:phase2` | `roles`, 5 `pestCategories`, `inventoryItems`, `stockMovements`, `leaveRequests` |
| 3 | `seed.cjs` | `npm run seed:base` | `customers`, `employees`, `serviceLocations`, 4 `serviceCategories`, one `pending` `serviceRequests` |
| 4 | `seed-services.cjs` | `npm run seed:services` | (emulator only) Workflow: inspection → quotation → job → visit → assignment → invoice |

`npm run seed` runs all four in this order against the emulator and stops if one fails.
`npm run seed:cloud` runs only scripts 1–3 against the cloud.

## Rules

- Field names and IDs follow `docs/INTERIM_PLAN.md` §3 (`role`, `status`, camelCase, lowercase status codes).
- Each collection is created by **one** script only. Don't add the same collection to two scripts.
- Inventory stock (`quantityOnHand`) must equal the total of that item's `stockMovements`.
- Seed data may use fixed past timestamps (DECISIONS B5); API code always uses server timestamps.
- All data is fictional. Test accounts: `admin@example.test`, `subadmin@example.test`, `customer@example.test`, `employee@example.test`.