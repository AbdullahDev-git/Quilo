import express from "express"
import cors from "cors"
import helmet from "helmet"
import pinoHttp from "pino-http"
import cookieParser from "cookie-parser"
import rateLimit from "express-rate-limit"
import { config } from "./config"
import { logger } from "./config/logger"
import { initDatabase, testConnection } from "./config/database"
import { authenticate } from "./middleware/auth"
import { csrfProtection, superadminCsrfProtection } from "./middleware/csrf"
import { requirePaidPlan } from "./middleware/plan-gate"
import authRoutes from "./routes/auth"
import csrfRoutes from "./routes/csrf"
import superadminCsrfRoutes from "./routes/superadmin/csrf"
import rulesRoutes from "./routes/rules"
import storesRoutes from "./routes/stores"
import { handleShopifyWebhook, syncOrders } from "./controllers/shopify"
import { handleLemonSqueezyWebhook } from "./controllers/lemon-squeezy"
import { startWorkers, stopWorkers, getQueueHealth } from "./jobs/queue"
import ordersRoutes from "./routes/orders"
import analyticsRoutes from "./routes/analytics"
import approvalsRoutes from "./routes/approvals"
import customersRoutes from "./routes/customers"
import chatRoutes from "./routes/chat"
import webhooksMgmtRoutes from "./routes/webhooks_mgmt"
import dashboardRoutes from "./routes/dashboard"
import activityRoutes from "./routes/activity"
import usersRoutes from "./routes/users"
import integrationsRoutes from "./routes/integrations"
import spendCapsRoutes from "./routes/spend-caps"
import teamMembersRoutes from "./routes/team-members"
import aiRoutes from "./routes/ai"
import woocommerceRoutes from "./routes/woocommerce"
import lemonSqueezyRoutes from "./routes/lemon-squeezy"
import superadminAuthRoutes from "./routes/superadmin/auth"
import superadminDashboardRoutes from "./routes/superadmin/dashboard"
import superadminUsersRoutes from "./routes/superadmin/users"
import superadminStoresRoutes from "./routes/superadmin/stores"
import superadminAuditRoutes from "./routes/superadmin/audit"
import superadminRulesRoutes from "./routes/superadmin/rules"
import superadminBillingRoutes from "./routes/superadmin/billing"
import superadminAnalyticsRoutes from "./routes/superadmin/analytics"
import superadminSupportRoutes from "./routes/superadmin/support"
import superadminConfigRoutes from "./routes/superadmin/config"
import shopifyAuthRoutes from "./routes/auth/shopify"
import woocommerceAuthRoutes from "./routes/auth/woocommerce"
import portalRoutes from "./routes/portal"
import demoRoutes from "./routes/demo"

const app = express()

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "https://fonts.googleapis.com"],
        imgSrc: ["'self'", "data:", "https://cdn.shopify.com", "https://*.myshopify.com"],
        connectSrc: [
          "'self'",
          config.frontendUrl || "http://localhost:3000",
          process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api",
        ],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    crossOriginEmbedderPolicy: false,
  })
)
app.use(cors({
  origin: config.frontendUrl,
  credentials: true,
}))
app.use(pinoHttp({ logger }))
app.use(cookieParser())

// Rate limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: "Too many attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
})

const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 100,
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
})

// Stricter rate limits for public/unauthenticated endpoints that trigger AI calls
const portalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 20, // Much stricter for public portal
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
})

const chatLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30, // Stricter for chat (AI calls)
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
})

// Lemon Squeezy needs raw body for signature verification
app.use("/api/webhooks/lemon-squeezy", express.raw({ type: "application/json" }))
app.use(express.json({ limit: "2mb" }))

// Routes
app.use("/api/auth", authLimiter, authRoutes)
app.use("/api/csrf", apiLimiter, csrfRoutes)
app.use("/api/superadmin/csrf", superadminCsrfRoutes)
app.use("/api/rules", apiLimiter, authenticate, csrfProtection, rulesRoutes)
app.use("/api/stores", apiLimiter, authenticate, csrfProtection, storesRoutes)
app.use("/api/orders", apiLimiter, authenticate, csrfProtection, ordersRoutes)
app.use("/api/analytics", apiLimiter, authenticate, csrfProtection, analyticsRoutes)
app.use("/api/approvals", apiLimiter, authenticate, csrfProtection, approvalsRoutes)
app.use("/api/customers", apiLimiter, authenticate, csrfProtection, customersRoutes)
// Chat has both public widget endpoints and authenticated merchant endpoints.
// Auth/CSRF are applied per-route inside the chat router so the widget can post
// without a merchant session.
app.use("/api/chat", chatLimiter, chatRoutes)
app.use("/api/portal", portalLimiter, portalRoutes)
app.use("/api/webhooks", apiLimiter, authenticate, csrfProtection, requirePaidPlan, webhooksMgmtRoutes)
app.use("/api/dashboard", apiLimiter, authenticate, csrfProtection, dashboardRoutes)
app.use("/api/activity", apiLimiter, authenticate, csrfProtection, activityRoutes)
app.use("/api/users", apiLimiter, authenticate, csrfProtection, usersRoutes)
app.use("/api/integrations", apiLimiter, authenticate, csrfProtection, requirePaidPlan, integrationsRoutes)
app.use("/api/spend-caps", apiLimiter, authenticate, csrfProtection, requirePaidPlan, spendCapsRoutes)
app.use("/api/team-members", apiLimiter, authenticate, csrfProtection, teamMembersRoutes)
app.use("/api/ai", apiLimiter, authenticate, csrfProtection, requirePaidPlan, aiRoutes)
app.use("/api/woocommerce", apiLimiter, authenticate, csrfProtection, woocommerceRoutes)
app.use("/api/billing", apiLimiter, authenticate, csrfProtection, lemonSqueezyRoutes)
app.use("/api/demo", apiLimiter, authenticate, csrfProtection, demoRoutes)

// Superadmin routes - separate auth system with stricter rate limiting
const superadminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10, // Stricter than regular auth
  message: { error: "Too many attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
})
app.use("/api/superadmin/auth", superadminAuthLimiter, superadminAuthRoutes)
app.use("/api/superadmin/dashboard", apiLimiter, superadminCsrfProtection, superadminDashboardRoutes)
app.use("/api/superadmin/users", apiLimiter, superadminCsrfProtection, superadminUsersRoutes)
app.use("/api/superadmin/stores", apiLimiter, superadminCsrfProtection, superadminStoresRoutes)
app.use("/api/superadmin/audit", apiLimiter, superadminCsrfProtection, superadminAuditRoutes)
app.use("/api/superadmin/rules", apiLimiter, superadminCsrfProtection, superadminRulesRoutes)
app.use("/api/superadmin/billing", apiLimiter, superadminCsrfProtection, superadminBillingRoutes)
app.use("/api/superadmin/analytics", apiLimiter, superadminCsrfProtection, superadminAnalyticsRoutes)
app.use("/api/superadmin/support", apiLimiter, superadminCsrfProtection, superadminSupportRoutes)
app.use("/api/superadmin/config", apiLimiter, superadminCsrfProtection, superadminConfigRoutes)

// Shopify OAuth routes
app.use("/api/auth/shopify", shopifyAuthRoutes)

// WooCommerce OAuth callback (public — WC-Auth server-to-server)
app.use("/api/auth/woocommerce", woocommerceAuthRoutes)

// Webhook handlers (external, no auth needed)
app.post("/api/webhooks/shopify", handleShopifyWebhook)
app.post("/api/webhooks/lemon-squeezy", handleLemonSqueezyWebhook)

// Shopify sync (requires auth)
app.post("/api/stores/:storeId/sync", authenticate, csrfProtection, syncOrders)

// Health check
app.get("/api/health", async (_req, res) => {
  const queueHealth = await getQueueHealth()
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    redis: queueHealth.redis,
    queues: queueHealth.queues,
  })
})

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, "Unhandled error")
  const status = err.statusCode || err.status || 500
  res.status(status).json({
    error: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
  })
})

function validateRequiredEnv() {
  const required = [
    "DATABASE_URL",
    "JWT_SECRET",
    "FRONTEND_URL",
    "REDIS_URL",
  ]

  const requiredInProduction = [
    "SUPERADMIN_JWT_SECRET",
    "LEMON_SQUEEZY_API_KEY",
    "LEMON_SQUEEZY_STORE_ID",
    "LEMON_SQUEEZY_WEBHOOK_SECRET",
    "GOOGLE_AI_API_KEY",
    "SHOPIFY_CLIENT_ID",
    "SHOPIFY_CLIENT_SECRET",
  ]

  const missing: string[] = []

  for (const key of required) {
    if (!process.env[key] || process.env[key].trim() === "") {
      missing.push(key)
    }
  }

  if (config.nodeEnv === "production") {
    for (const key of requiredInProduction) {
      if (!process.env[key] || process.env[key].trim() === "") {
        missing.push(key)
      }
    }
  }

  if (missing.length > 0) {
    const msg = `Missing required environment variables: ${missing.join(", ")}`
    logger.fatal(msg)
    throw new Error(msg)
  }

  if (config.nodeEnv === "production") {
    if (config.jwt.secret.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters in production")
    }
    if (config.superadmin.jwtSecret.length < 32) {
      throw new Error("SUPERADMIN_JWT_SECRET must be at least 32 characters in production")
    }
    if (!config.frontendUrl.startsWith("https://")) {
      throw new Error("FRONTEND_URL must use HTTPS in production")
    }
  }

  logger.info({ env: config.nodeEnv }, "Environment validation passed")
}

async function start() {
  if (process.env.SENTRY_DSN) {
    try {
      const Sentry = await import("@sentry/node")
      Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0.1 })
    } catch {
      // Sentry optional
    }
  }
  validateRequiredEnv()

  await initDatabase()
  const dbConnected = await testConnection()

  if (!dbConnected) {
    logger.warn("Starting without database connection. Some features will be unavailable.")
  }

  // Warn if SMTP is not configured
  const { isEmailConfigured } = await import("./services/email")
  if (!isEmailConfigured()) {
    logger.warn("SMTP not configured — email notifications will be skipped. Set SMTP_USER and SMTP_PASS in .env.")
  }

  await startWorkers()

  app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv, db: dbConnected }, "Quilo API server started")
  })

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutdown signal received, closing workers...")
    await stopWorkers()
    process.exit(0)
  }
  process.on("SIGTERM", () => shutdown("SIGTERM"))
  process.on("SIGINT", () => shutdown("SIGINT"))
}

start().catch((err) => logger.fatal({ err }, "Failed to start server"))

export default app
