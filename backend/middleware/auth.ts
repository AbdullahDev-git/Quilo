import { Request, Response, NextFunction } from "express"
import jwt from "jsonwebtoken"
import { eq } from "drizzle-orm"
import { getDb } from "../config/database"
import { users } from "../models/schema"
import { config } from "../config"
import { logger } from "../config/logger"

export interface AuthRequest extends Request {
  userId?: string
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.session || req.headers.authorization?.replace("Bearer ", "")

  if (!token) {
    return res.status(401).json({ error: "Authentication required" })
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as { userId: string }
    req.userId = decoded.userId

    // Defense in depth: reject tokens for locked accounts
    const db = getDb()
    if (db) {
      const [user] = await db.select({ lockedUntil: users.lockedUntil }).from(users).where(eq(users.id, decoded.userId)).limit(1)
      if (user && user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
        logger.warn({ userId: decoded.userId }, "Token used on locked account")
        return res.status(423).json({ error: "Account locked due to too many failed attempts", lockedUntil: user.lockedUntil })
      }
    }

    next()
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" })
  }
}

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn as any,
  })
}
