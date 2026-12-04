# Quilo

Returns-automation platform for Shopify & WooCommerce merchants (Next.js frontend + Express backend + PostgreSQL).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font) for Vercel.

## Demo / Sample Data

The repo ships an idempotent seeder that populates the database with a realistic demo
dataset through the **same tables and API routes the real app uses**. Every seeded row
is marked `is_sample='true'` so it can be removed without touching real data.

```bash
# 1. Configure DATABASE_URL in .env (PostgreSQL), then create the schema:
npm run db:migrate    # applies drizzle/0000_init.sql (all tables, incl. is_sample)

# 2. Populate sample data (safe to re-run; wipes previous sample rows first)
npm run seed:demo

# 3. Remove ONLY sample rows (is_sample='true'); real data is never touched
npm run seed:reset
```

### Demo logins (printed at the end of `npm run seed:demo`)

| Role       | Email             | Password       |
| ---------- | ----------------- | -------------- |
| Merchant   | `demo@quilo.app`  | `DemoPass123!` |
| Superadmin | `admin@quilo.io`  | `SuperAdmin123!` |

What gets seeded:

- 1 demo merchant (Pro plan) with 3 team members (Owner, Admin, Member)
- 3 stores: Shopify (active), WooCommerce (active), 1 with `error` status for health monitoring
- 30 orders over 90 days (mixed statuses, 2-4 line items, PKR amounts)
- Returns across all reasons (damaged, wrong size, not as described, changed mind)
  with refund / exchange / store-credit / partial-refund outcomes
- Repeat returners (3+ returns in 30 days), 10 approval-queue cases with
  risk computed from real signals, 8 IF/AND/THEN rules (priorities 1-8) whose
  trigger counts come from real `action_logs`
- Spend caps with non-zero "spent so far" (recorded via the real spend-cap service)
- Activity/audit entries for rule triggers, refunds, flags and approvals
- ~12 platform merchants across Starter ($29) / Pro ($79) / Enterprise ($199)
  including cancelled and past-due subscriptions, 5 support tickets,
  announcements and feature flags for the superadmin screens

The logged-in demo account can also load account-scoped sample data from the
empty dashboard via **"Load sample data"**, which calls the real
`POST /api/demo/seed` API route.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
