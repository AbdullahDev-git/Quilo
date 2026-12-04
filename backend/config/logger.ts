import pino from "pino"

const level = process.env.LOG_LEVEL || (process.env.NODE_ENV === "production" ? "info" : "debug")

const redactFields = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.body.password",
  "req.body.passwordHash",
  "req.body.idToken",
  "res.headers",
  "err.stack",
  "password",
  "passwordHash",
  "accessToken",
  "refreshToken",
  "session",
  "superadmin_session",
  "totp_secret",
  "apiKey",
  "apiSecret",
  "webhookSecret",
  "smtpPass",
  "smtpUser",
]

export const logger = pino({
  level,
  transport: process.env.NODE_ENV !== "production"
    ? { target: "pino/file", options: { destination: 1 } }
    : undefined,
  redact: redactFields,
  formatters: {
    level(label) {
      return { level: label }
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  serializers: {
    err: pino.stdSerializers.err,
    req: pino.stdSerializers.req,
    res: pino.stdSerializers.res,
  },
})

export function createContextLogger(context: Record<string, any>) {
  return logger.child(context)
}
