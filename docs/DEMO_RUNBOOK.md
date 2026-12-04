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

### Returns Hub demo (merchant)

`/dashboard/returns` shows every seeded return with live summary tiles, search and
status/store filters, and a copy/open customer-portal link.

- **Approve / Deny / Flag** buttons update the order through `PUT /api/orders/:id/status`
  and the row badge changes instantly.
- **Customer portal** (`/returns/<storeId>`) accepts an order number (`#1026`, `1026` or
  `QML-1026`). The submission runs the merchant's active rules and is written back to the
  same order, so it appears in the Returns Hub right away.
- Demo-ready portal examples on **Kapda Clothing**:
  - `#1026` + reason **Item damaged or defective** → auto-refund (green result screen).
  - `#1029` + reason **Changed my mind** → duplicate-refund guard → submitted for review.
- Seeded/sample stores use placeholder marketplace tokens, so portal decisions run in
  deterministic demo mode (rule's primary action, mock refund, no live Shopify call or
  email). Real connected stores keep the normal AI + Shopify + spend-cap path.

### Chatbot demo (merchant + widget)

Open `/dashboard/chatbot`, keep **Kapda Clothing** selected, then either use the history
tab or open `/widget/<storeId>` to chat as a customer.

- Sample stores answer with a deterministic keyword fallback (no AI call, ~2-4s), so the
  demo never stalls on an external API.
- Try: `I want to return an order #1026` → `Lawn Kurti` → `Item damaged or defective` →
  `refund` → `yes`. The bot confirms the mock refund and the order becomes
  **refunded / approved** in Orders and Returns Hub.
- Order tracking works too: `where is my order #1029?` replies with status, fulfilment
  and total.
- The embeddable widget posts to `/api/chat/message`; merchant session routes use
  `/api/chat/sessions/...` and stay behind login.

### Billing demo

`/dashboard/billing` always shows the Starter / Pro / Scale catalog. Checkout is disabled
in the local demo (no Lemon Squeezy keys) and shows a clear notice: *"Payments are not
connected in this demo environment."* Subscription/seats still render from seeded data.

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| Port already in use | Next auto-selects another port; or `npx next dev -p 3100` |
| `Backend server not reachable` | Start `npm run dev:server`; check `NEXT_PUBLIC_API_URL` |
| Login fails for a sample merchant | Use `SampleMerchant123!` (not the primary demo password) |
| Superadmin asks for 2FA | Re-run `npm run seed:demo`; demo admin is seeded with 2FA disabled |
| Redis warning | Expected; queues fall back inline locally |
| Empty screens | Run `npm run seed:demo`, or use **Load sample data** in the app |
