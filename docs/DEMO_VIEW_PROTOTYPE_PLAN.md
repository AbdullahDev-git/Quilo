# Quilo `demo-view` — Complete Working Prototype Plan

> Status: **PLAN ONLY** — no prototype code has been written yet.
> Awaiting the single explicit command **"start"** before execution.
> Branch: `demo-view` (created from the updated `demo-prep`, pushed to origin).

---

## 1. Goal (Definition of Done)

A presentation-ready, fully clickable prototype of **two products** running against the
real backend + seeded Postgres data:

1. **Quilo merchant app** — every screen loads real seeded data and core actions work.
2. **Quilo Superadmin console** — all 10 screens load and operate on the same data.

A presenter must be able to run one scripted path without hitting a dead end:

```
Landing → Login (email) → My Stores (email's stores) → Connect → Dashboard
        → Returns Hub → open customer return portal → submit return → see decision
        → Rules / Approvals / Orders / Analytics / Chatbot / Settings
        → Superadmin login → Overview / Users / Stores / Billing / Analytics
        → Rule Monitor / Audit Log / Support / Configuration
```

**Global DoD**

- [ ] Every route in both apps renders with seeded data and no unhandled error screens.
- [ ] No console errors / failed network calls on the scripted demo path.
- [ ] `npx tsc --noEmit -p backend/tsconfig.json` → 0 errors.
- [ ] `npm run lint` → exits 0.
- [ ] `npm run test` → all tests pass (baseline 88).
- [ ] `npm run build` → green.
- [ ] Returns Hub works for merchants **and** the customer return portal completes a request.
- [ ] Onboarding contains working Connect Store buttons.
- [ ] Email login shows the stores tied to that email, each with a Connect button;
      Connect redirects to the dashboard.
- [ ] Superadmin login works with seeded credentials and all screens are functional.
- [ ] `docs/DEMO_RUNBOOK.md` exists with credentials, seed commands, and the demo script.

---

## 2. Verified Current State (as of plan creation)

### Environment
- Frontend: Next.js 16 (Turbopack), dev at `http://localhost:3001` (3000 may be busy).
- Backend: Express + tsx at `http://localhost:4000`.
- Database: **live PostgreSQL (Neon)** already populated.
- Redis: not required for the demo (queues fall back inline).

### Seeded data already present
| Table | Count |
|---|---|
| users | 14 (12 sample + 2 real) |
| stores | 21 |
| orders | 66 |
| rules | 14 |
| subscriptions | 12 |
| admins | 1 |

Demo merchant `demo@quilo.app` owns 3 stores: **Kapda Clothing** (shopify, active),
**Noor Home Goods** (woocommerce, active), **Test Boutique (Legacy)** (shopify, error).

11 additional sample merchants exist (e.g. `rida@organicspa.pk`, `hamza@techmarket.pk`,
`zeeshan@sportswearhub.pk`). All sample merchants share the same seeded password.

### Credentials
| Role | Email | Password |
|---|---|---|
| Merchant (rich data) | `demo@quilo.app` | `DemoPass123!` |
| Merchant (any sample) | e.g. `hamza@techmarket.pk` | `DemoPass123!` |
| Superadmin | `admin@quilo.io` | `SuperAdmin123!` (2FA disabled) |

### Seed commands
```bash
npm run db:migrate     # only if schema is missing
npm run seed:demo      # full dataset (merchant + platform + superadmin)
npm run seed:reset     # remove ONLY is_sample='true' rows
```
In-app: `POST /api/demo/seed` (authenticated) seeds sample data for the current account.

### Existing screens
**Merchant:** dashboard, rules, approval-queue, orders, chatbot, analytics, settings,
stores, connect-store, billing, activity, webhooks, team-members/accept, onboarding.

**Public:** landing, login, register, customer return portal `/returns/[storeId]`, widget.

**Superadmin:** overview, users, stores, billing, analytics, rules-monitor, audit-log,
support, configuration, login.

### Confirmed gaps (what this plan must fix)
1. **Login goes straight to `/dashboard`.** No "stores for this email → Connect" step.
2. **No dedicated Returns Hub.** The header link "Returns Hub" points to `/dashboard/orders`.
3. **Onboarding exists but is not part of the login flow**, and its Connect buttons call
   real Shopify/WooCommerce OAuth (cannot complete in a demo).
4. **Connect buttons on existing stores don't exist.** A seeded store is already
   "connected"; we need a demo-safe Connect action that activates it and redirects.
5. **Some screens assume data/edge states** that need a pass for empty/loading/error and
   real seeded values.
6. **No single demo runbook / rehearsal script.**

---

## 3. Data & Demo Strategy

- **Primary:** real backend + seeded Neon Postgres (already working). No mock JSON.
- **Demo-safe connections:** do **not** require real OAuth. Add a demo connect path that
  marks a seeded store active and records an audit entry, then redirects. Real OAuth stays
  available for non-demo use.
- **Multiple merchant identities:** to demo "email → its stores", keep several sample
  merchants with different store counts. All use `DemoPass123!`.
- **Superadmin:** `admin@quilo.io` is seeded with 2FA disabled specifically so the demo
  logs in without an authenticator app. (Production keeps 2FA enforced.)
- **Re-seed safety:** dashboard offers "Load sample data"; CLI `seed:demo` remains the
  authoritative reset before a presentation.

---

## 4. Task Board (executed in order; Coder → QA → Judge)

Every task below uses the loop:
**Coder builds → QA verifies → Judge signs off.** A task is only "done" when the Judge
checks every acceptance criterion. On failure, the Coder fixes the same task and the loop
repeats. No task is skipped.

### Phase 0 — Baseline & Demo Harness
**T0.1 Repository & build baseline**
- Coder: confirm branches pushed (`demo-prep`, `demo-view`), clean tree, add
  `docs/DEMO_RUNBOOK.md` skeleton.
- QA: `git status` clean; branch is `demo-view`; `tsc`, `lint`, `test`, `build` all green.
- Judge: all four commands pass; runbook exists.

**T0.2 Runtime harness**
- Coder: add `scripts/demo-up.md` / npm scripts for starting both servers reliably
  (document port fallback, env requirements). Ensure `/api/health` reachable when backend up.
- QA: start frontend + backend, hit `/api/health`, load `/login`, confirm 200s.
- Judge: both servers run; health OK; login page loads.

**T0.3 Seed verification & reset**
- Coder: verify `seed:demo` idempotency and all required entities (merchant, 3 stores,
  orders with returns, rules, approvals, platform merchants, admin). Add a seed summary check.
- QA: run `seed:demo`; confirm counts and demo credentials; confirm `seed:reset` only removes
  sample rows.
- Judge: data set reproducible; credentials valid; no real data touched.

### Phase 1 — Login → Stores → Connect → Dashboard (KEY REQUIREMENT)
**T1.1 Stores-for-email API**
- Coder: ensure `GET /api/stores` (authenticated) returns the logged-in user's stores with
  `id, name, domain, platform, status`.
- QA: login as demo, call the API, verify exactly the 3 demo stores.
- Judge: correct, scoped to the email, no leakage of other merchants' stores.

**T1.2 Post-login store picker screen**
- Coder: new route `/select-store` (client). After successful email login, redirect here
  (instead of `/dashboard`). Show: greeting with user email, list of stores for that email,
  platform badge, status, and a **Connect** button per store. Include empty state with
  "Connect a new store" (→ onboarding). Include "Continue to dashboard" fallback.
- QA: log in as `demo@quilo.app` → sees exactly 3 stores; log in as `hamza@techmarket.pk`
  → sees that merchant's stores. Buttons present.
- Judge: correct stores per email; no hardcoded list; responsive; accessible labels.

**T1.3 Demo-safe connect action**
- Coder: backend `POST /api/stores/:id/connect` (auth + ownership check) that marks the store
  active, records audit `store.connected`, returns the store. Frontend `POST /api/stores/:id/connect`
  proxy. Connect button calls it, shows success, redirects to `/dashboard`.
- QA: click Connect → store becomes active, audit row created, redirect to dashboard; trying
  another user's store returns 404/403.
- Judge: works end-to-end; idempotent; ownership enforced.

**T1.4 Login/register redirect wiring**
- Coder: after login/register/google success → `/select-store`. Superadmin unaffected.
  Preserve `from` redirect if present.
- QA: all auth entry points land on the store picker; direct `/dashboard` without auth still
  redirects to `/login`.
- Judge: consistent flow, no redirect loops.

### Phase 2 — Onboarding Connect Store (KEY REQUIREMENT)
**T2.1 Onboarding connect buttons (demo-safe)**
- Coder: update onboarding Step 1 so Connect buttons work in demo mode: selecting a platform
  and clicking Connect creates/activates a store via the API (no dead OAuth), shows success,
  and continues to plan/rule steps. Keep real OAuth path for production behind the normal flow.
- QA: complete onboarding with each platform card; store appears for the account; Finish → dashboard.
- Judge: every connect button does something real; no dead ends; rule created on finish.

**T2.2 Entry points**
- Coder: link onboarding from store picker empty state, dashboard empty state, and connect-store page.
- QA: each link opens onboarding; back navigation safe.
- Judge: no broken links.

### Phase 3 — Returns Hub (KEY REQUIREMENT)
**T3.1 Merchant Returns Hub page**
- Coder: new `/dashboard/returns` page + sidebar/header entry. Contains:
  - Store selector (from user's stores) and the public portal URL `/returns/{storeId}` with
    Copy / Open buttons.
  - Return requests table/list from orders that have `returnReason` (customer, order #, reason,
    status, amount, age), with filters (status, store) and search.
  - Row actions: Approve / Deny / Flag (reuse existing approvals/orders endpoints), with toasts
    and refresh.
  - Summary tiles (pending, approved, flagged, refunded).
- QA: data matches seeded orders; filters/search work; approve/deny changes status and persists;
  portal links open the right store.
- Judge: fully functional, no dead controls, correct data.

**T3.2 Update navigation**
- Coder: point "Returns Hub" in the dashboard header to `/dashboard/returns`; add to sidebar.
- QA: link resolves; active states correct.
- Judge: navigation consistent on all dashboard pages.

**T3.3 Customer return portal polish**
- Coder: verify `/returns/[storeId]` loads store info, submits a request, shows a decision,
  handles invalid store and validation. Add a prominent demo entry from Returns Hub.
- QA: submit for a seeded order/customer (and a new case) → decision screen; invalid store →
  friendly error; empty fields blocked.
- Judge: full submit → decision path works in a clean browser session.

**T3.4 Return decision integration**
- Coder: ensure portal submit evaluates rules and updates order/return status + audit/action logs.
- QA: submit an auto-approve case and a flag-for-review case; verify dashboard/Returns Hub updates.
- Judge: decisions persist and appear in merchant views.

### Phase 4 — Merchant Core Screen Audit
For each screen: load real data, verify primary actions, fix empty/error/loading states, ensure
no console errors.

**T4.1 Dashboard** (stats, activity, connected stores, flagged banner, load-sample-data).
**T4.2 Orders** (list, filters, detail, status/timeline).
**T4.3 Rules** (list, create/edit/toggle/delete, templates, AI suggestions optional/graceful).
**T4.4 Approval Queue** (list, approve/reject with optimistic update & toast).
**T4.5 Analytics** (charts/figures from seeded data; date/store filters).
**T4.6 Chatbot** (send message, store context, graceful AI-unavailable fallback).
**T4.7 Settings** (profile, integrations, spend caps, theme; save actions persist).
**T4.8 Stores** (list, connect, disconnect, statuses).
**T4.9 Billing** (plan/subscription display; checkout/cancel gracefully handled).
**T4.10 Activity / Webhooks / Team members** (lists + core actions).

Each sub-task is its own Coder→QA→Judge cycle with explicit assertions.

### Phase 5 — Superadmin Audit
**T5.1 Superadmin login** (`admin@quilo.io` / `SuperAdmin123!`, 2FA-disabled path).
**T5.2 Overview** (KPIs, recent activity).
**T5.3 Users** (list, search, status changes, detail).
**T5.4 Stores** (all merchants' stores, health, filters).
**T5.5 Billing** (subscriptions, MRR/plan breakdown).
**T5.6 Analytics** (platform metrics, charts).
**T5.7 Rule Monitor** (rule stats/definitions).
**T5.8 Audit Log** (admin events).
**T5.9 Support Tools** (tickets, announcements, feature flags; respond/update).
**T5.10 Configuration** (platform config, save/persist).

Each is its own task with data-accuracy and action-persistence checks.

### Phase 6 — Sample Data Coverage
**T6.1 Ensure every screen has data**: no core list/table/chart is empty for `demo@quilo.app`
or the superadmin. Fill gaps via seed updates (returns in all statuses, approvals, tickets,
audit events, announcements, feature flags, billing variety).
**T6.2 Identity variety**: at least 2 merchants with distinct store counts for the login demo.
**T6.3 Reset/rehearse**: `seed:reset` + `seed:demo` produces the exact demo state.

### Phase 7 — Cross-cutting UX & Reliability
**T7.1 Navigation consistency** (sidebar/header/breadcrumbs; "Returns Hub" correct).
**T7.2 Loading/empty/error/toast** pass across both apps.
**T7.3 Responsive check** (1280 + 1440 + mobile widths).
**T7.4 Console/network cleanliness** on the demo path.
**T7.5 Auth guards** (dashboard/superadmin redirect to login when unauthenticated).
**T7.6 Dark mode** sanity (merchant).

### Phase 8 — Final Rehearsal & Handoff
**T8.1 End-to-end scripted rehearsal** in a fresh browser profile, both apps, all screens.
**T8.2 `docs/DEMO_RUNBOOK.md`** final: credentials, start commands, seed/reset, 10-minute
demo script, troubleshooting (port, DB, Redis, 2FA).
**T8.3 Final gate**: tsc 0 / lint 0 errors / tests green / build green / rehearsal pass.
**T8.4 Commit + push** `demo-view`.

---

## 5. QA Protocol (per task)

QA runs, at minimum, on every task:

1. `npx tsc --noEmit -p backend/tsconfig.json`
2. `npm run lint`
3. `npm run test`
4. `npm run build` (for tasks touching shared code)
5. **Runtime smoke:** start backend + frontend, exercise the specific route/action.
6. **Data assertions:** API response contains expected seeded rows; actions persist (re-fetch).
7. **Negative checks:** unauthenticated access, wrong-owner access, invalid input.

Visual checks: no overflow, no dead buttons, correct active nav, toasts on success/error.

## 6. Judge Pass Criteria (the "100%" bar)

A task passes only if **all** are true:
- All QA commands green.
- Every acceptance criterion in the task is demonstrably satisfied.
- The feature works in a fresh browser session against the real backend.
- Data is correct and persisted (not just optimistic UI).
- No console errors on the touched flow.
- No regression in previously passed tasks (Judge re-checks a quick smoke of neighboring flows).

If any item fails: **FAIL**, fix the same task, re-run the loop. No moving on.

---

## 7. Execution Rules After "start"

- The user says **"start"** once. After that: **no questions, no pauses for approval.**
- Run Coder → QA → Judge for every task, in order, until all tasks pass.
- Commit after each passed task with a clear message; push to `origin/demo-view`.
- Keep the app runnable at all times; never leave a broken build at the end of a task.
- If a blocker appears (DB down, port conflict), resolve it autonomously (fallback, reseed,
  alternate port) and document it in the runbook.

## 8. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Neon DB unreachable during demo | Reseed is idempotent; runbook includes fallback + local Postgres via `docker compose` |
| Real OAuth can't complete in demo | Demo-safe Connect endpoint; OAuth kept for production |
| Superadmin 2FA blocks login | Seed sets `totpEnabled=false` for demo admin |
| Redis absent locally | Queues fall back inline (already handled) |
| Port 3000 busy | Next auto-selects 3001; runbook documents it |
| Empty screens | Phase 6 data-coverage pass with explicit assertions |
| Cookie/CSRF issues across BFF | Reuse `proxyToBackend`; QA checks authenticated calls |

---

## 9. Deliverables

- Working merchant app + superadmin on `demo-view`.
- New/updated: store picker, demo connect endpoint, onboarding connect, Returns Hub,
  portal polish, plus screen fixes from Phases 4–7.
- `docs/DEMO_RUNBOOK.md` (credentials, commands, script, troubleshooting).
- All tasks committed and pushed to `origin/demo-view`.

---

## 10. Estimate (order-of-magnitude)

| Phase | Tasks | Approx. |
|---|---|---|
| 0 Baseline | 3 | 0.5 day |
| 1 Login/store connect | 4 | 1 day |
| 2 Onboarding | 2 | 0.5 day |
| 3 Returns Hub | 4 | 1 day |
| 4 Merchant audit | 10 | 1.5 days |
| 5 Superadmin audit | 10 | 1.5 days |
| 6 Sample data | 3 | 0.5 day |
| 7 UX/reliability | 6 | 0.5 day |
| 8 Rehearsal | 4 | 0.5 day |
| **Total** | **46** | **~7 working days** |

Execution is autonomous; the estimate is for visibility, not a request for pacing decisions.
