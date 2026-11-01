import { Router, Response } from "express"
import { getDb } from "../config/database"
import { AuthRequest, authenticate } from "../middleware/auth"
import { seedAccountSampleData, wipeUserSampleData } from "../scripts/seed-demo"
import { createContextLogger } from "../config/logger"

const log = createContextLogger({ module: "demo" })
const router = Router()

router.use(authenticate)

/**
 * POST /api/demo/seed
 * Seeds sample data for the logged-in account only (stores, orders, rules,
 * team, spend caps, activity). All rows are marked is_sample='true'.
 * Idempotent: previous sample rows for this account are removed first.
 */
router.post("/seed", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!
    const db = getDb()

    await wipeUserSampleData(db, userId)
    const summary = await seedAccountSampleData(db, userId)

    log.info({ userId, summary }, "Sample data seeded for account")
    return res.json({
      success: true,
      message: "Sample data loaded for this account",
      ...summary,
    })
  } catch (error) {
    log.error({ err: error, userId: req.userId }, "Failed to seed sample data")
    return res.status(500).json({ error: "Failed to load sample data. Please try again." })
  }
})

export default router
