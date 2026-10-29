import dotenv from "dotenv"
dotenv.config()

const nodeEnv = process.env.NODE_ENV || "development"

function requireEnv(key: string): string {
  const value = process.env[key]
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value
}

function requireEnvInProduction(key: string): string {
  if (nodeEnv === "production") {
    return requireEnv(key)
  }
  return process.env[key] || ""
}

export const config = {
  port: parseInt(process.env.PORT || "4000", 10),
  nodeEnv,
  appUrl: process.env.APP_URL || "",
  cookieDomain: process.env.COOKIE_DOMAIN || "",

  database: {
    url: requireEnvInProduction("DATABASE_URL") || "./quilo.db",
  },

  redis: {
    url: process.env.REDIS_URL || "redis://localhost:6379",
  },

  jwt: {
    secret: requireEnvInProduction("JWT_SECRET"),
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },

  shopify: {
    clientId: process.env.SHOPIFY_CLIENT_ID || "",
    clientSecret: process.env.SHOPIFY_CLIENT_SECRET || "",
    appUrl: process.env.SHOPIFY_APP_URL || "",
    apiVersion: process.env.SHOPIFY_API_VERSION || "2024-10",
  },

  woocommerce: {
    appName: "Quilo - Returns Automation",
    scope: "read_write",
  },

  lemonSqueezy: {
    apiKey: requireEnvInProduction("LEMON_SQUEEZY_API_KEY"),
    storeId: requireEnvInProduction("LEMON_SQUEEZY_STORE_ID"),
    webhookSecret: requireEnvInProduction("LEMON_SQUEEZY_WEBHOOK_SECRET"),
  },

  sentry: {
    dsn: process.env.SENTRY_DSN || "",
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  },

  googleAI: {
    apiKey: requireEnvInProduction("GOOGLE_AI_API_KEY"),
  },

  smtp: {
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "",
  },

  dashboard: {
    minutesSavedPerRefund: parseFloat(process.env.MINUTES_SAVED_PER_REFUND || "9"),
  },

  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",

  superadmin: {
    jwtSecret: requireEnvInProduction("SUPERADMIN_JWT_SECRET"),
    jwtExpiresIn: process.env.SUPERADMIN_JWT_EXPIRES_IN || "12h",
    totpIssuer: process.env.SUPERADMIN_TOTP_ISSUER || "Quilo Superadmin",
    maxLoginAttempts: parseInt(process.env.SUPERADMIN_MAX_LOGIN_ATTEMPTS || "5", 10),
    lockoutDurationMinutes: parseInt(process.env.SUPERADMIN_LOCKOUT_MINUTES || "15", 10),
    alertEmail: process.env.SUPERADMIN_ALERT_EMAIL || "",
  },
}
