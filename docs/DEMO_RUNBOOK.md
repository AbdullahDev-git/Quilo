# Quilo Demo Runbook

> Branch: `demo-view` · Audience: presenter / demo operator
> This runbook is filled in incrementally as the prototype tasks land.

## 1. Credentials

| Role | Email | Password |
|---|---|---|
| Merchant (rich demo data) | `demo@quilo.app` | `DemoPass123!` |
| Merchant (platform samples) | e.g. `hamza@techmarket.pk`, `rida@organicspa.pk` | `SampleMerchant123!` |
| Superadmin | `admin@quilo.io` | `SuperAdmin123!` (2FA disabled for demo) |

`demo@quilo.app` owns **Kapda Clothing** (Shopify), **Noor Home Goods** (WooCommerce) and
**Test Boutique (Legacy)** (Shopify, status `error`). Every sample merchant owns a different
number of stores, so the "email → its stores" step is demonstrably per-account.

## 2. Start the app

Requirements: Node 20+, `.env` with `DATABASE_URL` (Neon PostgreSQL) and `JWT_SECRET`.

```bash
npm install
npm run dev:server   # Express API -> http://localhost:4000
npm run dev          # Next.js     -> http://localhost:3000 (auto-falls back to 3001)
```

Or both at once:

```bash
npm run dev:all
```

Health check: `http://localhost:4000/api/health` → `{"status":"ok", ...}`.

> Ports: if 3000 is busy Next picks 3001; if 3001 is also busy, run `npx next dev -p 3100`.
> If the frontend shows "Backend server not reachable", confirm the API is on port 4000 and
> matches `NEXT_PUBLIC_API_URL`.

## 3. Seed / reset data

```bash
npm run db:migrate   # only when the schema is missing
npm run seed:demo    # authoritative demo data (merchant, stores, orders, rules, admin)
npm run seed:reset   # removes ONLY rows flagged is_sample='true'
```

Idempotent: re-running `seed:demo` refreshes the sample dataset without duplicating demo data.
In-app fallback: **Load sample data** on an empty dashboard or store picker calls
`POST /api/demo/seed` for the signed-in account.

## 4. Demo script (happy path)

1. **Landing → Login** with `demo@quilo.app` / `DemoPass123!`.
2. **Store picker** (`/select-store`) lists exactly the 3 stores linked to that email.
3. Press **Connect** on any store → demo-safe activation → redirect to `/dashboard`.
4. Walk the merchant app: Dashboard → Returns Hub → customer portal → Rules → Approvals →
   Orders → Analytics → Chatbot → Settings.
5. Sign out, open `/superadmin/login`, sign in with `admin@quilo.io` / `SuperAdmin123!`.
6. Walk the Superadmin console: Overview → Users → Stores → Billing → Analytics → Rule
   Monitor → Audit Log → Support → Configuration.

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| Port already in use | Next auto-selects another port; or `npx next dev -p 3100` |
| `Backend server not reachable` | Start `npm run dev:server`; check `NEXT_PUBLIC_API_URL` |
| Login fails for a sample merchant | Use `SampleMerchant123!` (not the primary demo password) |
| Superadmin asks for 2FA | Re-run `npm run seed:demo`; demo admin is seeded with 2FA disabled |
| Redis warning | Expected; queues fall back inline locally |
| Empty screens | Run `npm run seed:demo`, or use **Load sample data** in the app |
