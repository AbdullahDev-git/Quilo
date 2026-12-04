import { Request, Response, NextFunction } from "express"
import jwt from "jsonwebtoken"
import { config } from "../config"

export interface SuperadminAuthRequest extends Request {
  adminId?: string
}

export interface SuperadminJwtPayload {
  adminId: string
  sessionId: string
}

/**
 * Secret used to sign and verify superadmin JWTs. Sign and verify must resolve
 * it identically, otherwise an unset SUPERADMIN_JWT_SECRET in development
 * issues tokens that can never be verified and the admin console stays locked.
 */
function superadminJwtSecret(): string {
  return config.superadmin.jwtSecret || "fallback-secret-change-me"
}

/**
 * Middleware to authenticate superadmin requests.
 * Uses a completely separate JWT secret from merchant auth.
 */
export function authenticateSuperadmin(req: SuperadminAuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.superadmin_session || req.headers.authorization?.replace("Bearer ", "")

  if (!token) {
    return res.status(401).json({ error: "Authentication required", code: "SUPERADMIN_AUTH_REQUIRED" })
  }

  try {
    const decoded = jwt.verify(token, superadminJwtSecret()) as SuperadminJwtPayload
    req.adminId = decoded.adminId
    next()
  } catch {
    return res.status(401).json({ error: "Invalid or expired session", code: "SUPERADMIN_SESSION_EXPIRED" })
  }
}

/**
 * Generate a superadmin JWT token.
 */
export function generateSuperadminToken(adminId: string, sessionId: string): string {
  const expiresIn = (config.superadmin.jwtExpiresIn || "12h") as any
  return jwt.sign({ adminId, sessionId }, superadminJwtSecret(), { expiresIn })
}

/**
 * Verify a superadmin JWT token without middleware.
 */
export function verifySuperadminToken(token: string): SuperadminJwtPayload | null {
  try {
    return jwt.verify(token, superadminJwtSecret()) as SuperadminJwtPayload
  } catch {
    return null
  }
}
