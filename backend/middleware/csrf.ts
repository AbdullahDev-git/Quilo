import { Request, Response, NextFunction } from "express"
import crypto from "crypto"
import { getRedisConnection } from "../jobs/queue"

const CSRF_TTL = 60 * 60 // 1 hour in seconds
const CSRF_KEY_PREFIX = "csrf:token:"
const SUPERADMIN_CSRF_KEY_PREFIX = "csrf:superadmin:"

// In-memory fallback for when Redis is unavailable (dev only)
const csrfTokens = new Map<string, { token: string; expires: number }>()
const superadminCsrfTokens = new Map<string, { token: string; expires: number }>()

async function getRedis() {
  return getRedisConnection()
}

export async function generateCsrfToken(sessionId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex")
  const redis = await getRedis()
  
  if (redis) {
    const key = `${CSRF_KEY_PREFIX}${sessionId}`
    await redis.setex(key, CSRF_TTL, token)
    return token
  }
  
  // Fallback to in-memory
  csrfTokens.set(sessionId, {
    token,
    expires: Date.now() + 60 * 60 * 1000,
  })
  return token
}

export async function validateCsrfToken(sessionId: string, token: string): Promise<boolean> {
  const redis = await getRedis()
  
  if (redis) {
    const key = `${CSRF_KEY_PREFIX}${sessionId}`
    const stored = await redis.get(key)
    if (!stored) return false
    return stored === token
  }
  
  // Fallback to in-memory
  const stored = csrfTokens.get(sessionId)
  if (!stored) return false
  if (stored.expires < Date.now()) {
    csrfTokens.delete(sessionId)
    return false
  }
  return stored.token === token
}

export async function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next()
  }

  const sessionId = req.cookies?.session || ""
  const token = req.headers["x-csrf-token"] as string

  if (!token || !(await validateCsrfToken(sessionId, token))) {
    return res.status(403).json({ error: "Invalid CSRF token" })
  }

  next()
}

export async function generateSuperadminCsrfToken(sessionId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex")
  const redis = await getRedis()
  
  if (redis) {
    const key = `${SUPERADMIN_CSRF_KEY_PREFIX}${sessionId}`
    await redis.setex(key, CSRF_TTL, token)
    return token
  }
  
  // Fallback to in-memory
  superadminCsrfTokens.set(sessionId, {
    token,
    expires: Date.now() + 60 * 60 * 1000,
  })
  return token
}

export async function validateSuperadminCsrfToken(sessionId: string, token: string): Promise<boolean> {
  const redis = await getRedis()
  
  if (redis) {
    const key = `${SUPERADMIN_CSRF_KEY_PREFIX}${sessionId}`
    const stored = await redis.get(key)
    if (!stored) return false
    return stored === token
  }
  
  // Fallback to in-memory
  const stored = superadminCsrfTokens.get(sessionId)
  if (!stored) return false
  if (stored.expires < Date.now()) {
    superadminCsrfTokens.delete(sessionId)
    return false
  }
  return stored.token === token
}

export async function superadminCsrfProtection(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next()
  }

  const sessionId = req.cookies?.superadmin_session || ""
  const token = req.headers["x-csrf-token"] as string

  if (!token || !(await validateSuperadminCsrfToken(sessionId, token))) {
    return res.status(403).json({ error: "Invalid CSRF token" })
  }

  next()
}
