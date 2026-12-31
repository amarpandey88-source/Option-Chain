# Free cloud sync: Windows PC → Android

This implementation adds the server-side sync gateway and Supabase storage schema.
The existing Windows SQLite database and FYERS connection remain local. Android is
read-only and receives only records explicitly published by the PC.

## Data flow

`Windows app → POST /api/mobile-sync → Supabase PostgreSQL → GET /api/mobile-sync → Android`

- The PC remains the only device that connects to FYERS.
- The PC publishes `signal` and `journal` JSON snapshots.
- Android can read these two record types; it cannot publish or modify them.
- FYERS access/refresh tokens, client secrets, broker settings, passwords and API
  keys are rejected by the gateway and must never be included in payloads.
- This gateway does not place orders and does not run a cloud market-data watcher.

## Free-tier setup

1. Create a Supabase project on its free plan.
2. In the Supabase SQL Editor, run `supabase/mobile-sync.sql`.
3. In Project Settings → API, copy the Project URL and service-role key.
4. Add these server-only environment variables to the hosting service:
   - `SUPABASE_URL`: project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: service-role key (server only)
   - `OCP_MOBILE_SYNC_WRITE_SECRET`: random secret of at least 32 characters, for PC uploads
   - `OCP_MOBILE_SYNC_READ_SECRET`: a different random secret of at least 32 characters, for Android reads
5. Redeploy the Next.js service.

Do not put the Supabase service-role key or the PC write secret in the APK.
The Android app receives only the read secret. Protect the APK because that secret
grants read access to the shared signals and journal.

## API contract

### Publish from Windows (write secret required)

`POST /api/mobile-sync`

Header: `x-ocp-sync-key: <OCP_MOBILE_SYNC_WRITE_SECRET>`

Body:
```json
{
  "items": [
    { "id": "signal:NIFTY:2026-12-31T09:20:00Z", "kind": "signal", "payload": { "symbol": "NIFTY", "action": "BUY CE" } },
    { "id": "journal:<stable-trade-id>", "kind": "journal", "payload": { "symbol": "NIFTY", "status": "OPEN" } }
  ]
}
```

Use stable IDs so repeated uploads update the same record instead of duplicating it.
Maximum 100 records per request; payload limit is 512 KB.

### Read on Android (read secret required)

`GET /api/mobile-sync?kind=signal&limit=100`

or

`GET /api/mobile-sync?kind=journal&limit=100`

Header: `x-ocp-sync-key: <OCP_MOBILE_SYNC_READ_SECRET>`

## Current implementation boundary

This PR adds the protected storage gateway and SQL schema. It deliberately does not
switch the current Prisma/SQLite database to hosted PostgreSQL, alter the trading
engine, or claim automatic sync yet. The Windows publisher and Android read client
must be wired to the existing journal/signal UI in a separately tested change.
Until those clients and the hosting secrets are configured, the app behaves exactly
as before and no data is synchronized.
