# Quilo Deployment Guide

## Architecture Overview

Quilo consists of three main services that need to be deployed:

1. **Next.js Frontend** (Vercel) - Dashboard, landing page, auth
2. **Express Backend API** (Vercel Functions / Railway / Render) - REST API, webhooks, auth
3. **BullMQ Worker** (Railway / Render / Fly.io) - Background jobs (rule evaluation, webhook delivery, emails)
4. **PostgreSQL** (Neon / Supabase / Railway) - Primary database
5. **Redis** (Upstash / Railway / Redis Cloud) - Queue, cache, CSRF tokens, rate limiting

---

## Environment Variables

### Required for all environments:
```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/dbname?sslmode=require

# JWT
JWT_SECRET=your-strong-random-secret
JWT_EXPIRES_IN=7d

# Frontend URL
FRONTEND_URL=https://your-frontend-domain.vercel.app

# Redis (for queues, CSRF, rate limiting)
REDIS_URL=redis://user:pass@host:6379

# Next.js public env
NEXT_PUBLIC_API_URL=https://your-backend-domain.vercel.app/api
NEXT_PUBLIC_SHOPIFY_CLIENT_ID=your-shopify-client-id
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id
```

### Required for production:
```bash
# Superadmin
SUPERADMIN_JWT_SECRET=your-superadmin-strong-secret
SUPERADMIN_JWT_EXPIRES_IN=12h
SUPERADMIN_TOTP_ISSUER=Quilo Superadmin
SUPERADMIN_MAX_LOGIN_ATTEMPTS=5
SUPERADMIN_LOCKOUT_MINUTES=15
SUPERADMIN_ALERT_EMAIL=admin@yourdomain.com

# Lemon Squeezy (billing)
LEMON_SQUEEZY_API_KEY=your-lemonsqueezy-api-key
LEMON_SQUEEZY_STORE_ID=your-store-id
LEMON_SQUEEZY_WEBHOOK_SECRET=your-webhook-secret

# Shopify
SHOPIFY_CLIENT_ID=your-shopify-client-id
SHOPIFY_CLIENT_SECRET=your-shopify-client-secret
SHOPIFY_APP_URL=https://your-backend-domain.vercel.app

# Google AI (Gemini)
GOOGLE_AI_API_KEY=your-google-ai-api-key

# Email (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=Quilo <noreply@yourdomain.com>

# Sentry (optional)
SENTRY_DSN=your-sentry-dsn
```

---

## Deployment Options

### Option 1: Vercel (Frontend) + Railway (Backend + Worker + Redis)

#### 1. Deploy Frontend to Vercel
```bash
# Connect repo to Vercel
# Set environment variables in Vercel dashboard
# Deploy
```

#### 2. Deploy Backend to Railway
```bash
# Create new Railway project
# Add PostgreSQL service
# Add Redis service
# Connect GitHub repo
# Set root directory to `/backend`
# Set build command: `npm install`
# Set start command: `npm run server`
# Set environment variables
```

#### 3. Deploy Worker to Railway
```bash
# In same Railway project, add new service
# Set root directory to `/backend`
# Set start command: `npm run worker`
# Set environment variables (same as backend)
```

#### 4. Update Frontend API URL
In Vercel, set `NEXT_PUBLIC_API_URL` to your Railway backend URL:
```
NEXT_PUBLIC_API_URL=https://your-backend.railway.app/api
```

---

### Option 2: All on Vercel (Serverless)

#### 1. Frontend
Standard Vercel Next.js deployment.

#### 2. Backend as Vercel Functions
```json
// vercel.json already configured
{
  "functions": {
    "backend/server.ts": { "maxDuration": 30 }
  }
}
```

**Limitations**: Vercel functions have 30s timeout, no persistent connections. Not ideal for:
- WebSocket connections
- Long-running background jobs
- BullMQ workers (need persistent Redis connection)

#### 3. Worker
Run on Railway/Render/Fly.io separately.

---

### Option 3: Docker (Self-hosted / VPS / Fly.io / Render)

#### Dockerfile (Frontend)
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
```

#### Dockerfile (Backend)
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY backend ./backend
COPY drizzle ./drizzle
EXPOSE 4000
CMD ["node", "backend/server.ts"]
```

#### Docker Compose
```yaml
version: '3.8'
services:
  frontend:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NEXT_PUBLIC_API_URL=http://backend:4000/api
    depends_on:
      - backend

  backend:
    build:
      context: .
      dockerfile: Dockerfile.backend
    ports:
      - "4000:4000"
    environment:
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/quilo
      - REDIS_URL=redis://redis:6379
      - FRONTEND_URL=http://frontend:3000
    depends_on:
      - db
      - redis

  worker:
    build:
      context: .
      dockerfile: Dockerfile.backend
    command: ["npm", "run", "worker"]
    environment:
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/quilo
      - REDIS_URL=redis://redis:6379
    depends_on:
      - db
      - redis

  db:
    image: postgres:16
    environment:
      - POSTGRES_DB=quilo
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=postgres
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

volumes:
  postgres_data:
```

---

## Database Migrations

```bash
# Run on backend deployment
cd backend
npm run db:migrate
# or
npm run db:push
```

---

## Health Checks

- **Frontend**: `GET /` (Vercel handles)
- **Backend**: `GET /api/health` → returns `{ status: "ok", redis: true, queues: {...} }`
- **Worker**: Check Railway/Render logs for "BullMQ workers started"

---

## Webhook URLs to Configure

### Shopify
- **App URL**: `https://your-backend-domain.vercel.app`
- **OAuth Callback**: `https://your-backend-domain.vercel.app/api/auth/shopify/callback`
- **Webhooks**: `https://your-backend-domain.vercel.app/api/webhooks/shopify`

### Lemon Squeezy
- **Webhook URL**: `https://your-backend-domain.vercel.app/api/webhooks/lemon-squeezy`
- **Events**: subscription_created, subscription_updated, subscription_cancelled, subscription_expired

### WooCommerce
- **Callback URL**: `https://your-backend-domain.vercel.app/api/auth/woocommerce/callback`

---

## Scaling Considerations

| Service | Scaling Strategy |
|---------|------------------|
| Frontend (Vercel) | Automatic (edge) |
| Backend API | Horizontal (multiple instances) - stateless with Redis |
| Worker | Horizontal (multiple workers) - BullMQ handles distribution |
| PostgreSQL | Vertical + read replicas (Neon/Supabase auto-scale) |
| Redis | Upstash auto-scales; Railway/Redis Cloud vertical |

---

## Monitoring

- **Vercel Analytics**: Frontend performance
- **Sentry**: Error tracking (configure `SENTRY_DSN`)
- **Pino logs**: Structured logging in backend
- **BullMQ Dashboard**: Queue health at `/api/health`

---

## Rollback Procedure

```bash
# Vercel: Instant rollback via dashboard
# Railway: `railway rollback <deployment-id>`
# Docker: `docker-compose up -d --force-recreate`
```

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| CORS errors | Ensure `FRONTEND_URL` matches exactly in backend config |
| Webhook failures | Check `LEMON_SQUEEZY_WEBHOOK_SECRET` matches; verify raw body parsing |
| CSRF errors | Ensure Redis is accessible; tokens stored in Redis with TTL |
| Queue not processing | Verify `REDIS_URL` and worker is running |
| DB connection pool exhausted | Increase `max` in postgres client config (default 10) |

---

## Security Checklist (Pre-deploy)

- [ ] All secrets in environment variables (not in code)
- [ ] `JWT_SECRET`, `SUPERADMIN_JWT_SECRET` are strong random strings
- [ ] `LEMON_SQUEEZY_WEBHOOK_SECRET` configured and verified
- [ ] HTTPS enforced (Vercel/Railway/Render do this automatically)
- [ ] Rate limits configured (see `server.ts`)
- [ ] CSRF protection on all mutating routes
- [ ] Database SSL required (`sslmode=require`)
- [ ] Superadmin 2FA enabled after first login