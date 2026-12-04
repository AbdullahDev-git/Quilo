import { Router, Request, Response } from "express"
import { getDb } from "../../config/database"
import { users, stores, orders, adminAuditLogs } from "../../models/schema"
import { authenticateSuperadmin, SuperadminAuthRequest } from "../../middleware/superadmin-auth"
import { eq, desc, count, like, sql } from "drizzle-orm"

const router = Router()

router.get("/", authenticateSuperadmin, async (req: SuperadminAuthRequest, res: Response) => {
  try {
    const db = getDb()
    const search = req.query.search as string | undefined
    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 20
    const offset = (page - 1) * limit

    let query = db.select({
      id: users.id,
      email: users.email,
      name: users.name,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      lockedUntil: users.lockedUntil,
    }).from(users)

    if (search) {
      query = query.where(
        sql`${users.email} ILIKE ${"%" + search + "%"} OR ${users.name} ILIKE ${"%" + search + "%"}`
      ) as any
    }

    const userList = await query
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset)

    const [total] = await db.select({ value: count() }).from(users)
    // Header cards show platform-wide counts, not counts of the current page.
    const [lockedUsers] = await db
      .select({ value: count() })
      .from(users)
      .where(sql`${users.lockedUntil} IS NOT NULL AND ${users.lockedUntil} > ${new Date().toISOString()}`)

    // Get store/order counts per user
    const userIds = userList.map(u => u.id)
    const storeCounts = userIds.length > 0 ? await db
      .select({ userId: stores.userId, count: count() })
      .from(stores)
      .where(sql`${stores.userId} IN ${userIds}`)
      .groupBy(stores.userId) : []

    const orderCounts = userIds.length > 0 ? await db
      .select({ userId: orders.userId, count: count() })
      .from(orders)
      .where(sql`${orders.userId} IN ${userIds}`)
      .groupBy(orders.userId) : []

    const enrichedUsers = userList.map(user => ({
      ...user,
      storeCount: storeCounts.find(s => s.userId === user.id)?.count || 0,
      orderCount: orderCounts.find(o => o.userId === user.id)?.count || 0,
      status: user.lockedUntil && new Date(user.lockedUntil) > new Date() ? "locked" : "active",
    }))

    return res.json({
      users: enrichedUsers,
      total: total.value,
      summary: { activeUsers: total.value - lockedUsers.value, lockedUsers: lockedUsers.value },
      page,
      limit,
      totalPages: Math.ceil(total.value / limit),
    })
  } catch (error) {
    console.error("Fetch users error:", error)
    return res.status(500).json({ error: "Failed to fetch users" })
  }
})

router.get("/:id", authenticateSuperadmin, async (req: SuperadminAuthRequest, res: Response) => {
  try {
    const db = getDb()
    const [user] = await db.select().from(users).where(eq(users.id, req.params.id as string)).limit(1)
    if (!user) {
      return res.status(404).json({ error: "User not found" })
    }

    const [storeCount] = await db.select({ value: count() }).from(stores).where(eq(stores.userId, user.id))
    const [orderCount] = await db.select({ value: count() }).from(orders).where(eq(orders.userId, user.id))

    return res.json({
      user: {
        ...user,
        passwordHash: undefined,
        storeCount: storeCount.value,
        orderCount: orderCount.value,
      },
    })
  } catch (error) {
    console.error("Fetch user error:", error)
    return res.status(500).json({ error: "Failed to fetch user" })
  }
})

router.post("/:id/lock", authenticateSuperadmin, async (req: SuperadminAuthRequest, res: Response) => {
  try {
    const db = getDb()
    const [user] = await db.select().from(users).where(eq(users.id, req.params.id as string)).limit(1)
    if (!user) {
      return res.status(404).json({ error: "User not found" })
    }

    // A far-future lock keeps the account blocked until an admin unlocks it.
    const lockedUntil = new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString()
    await db
      .update(users)
      .set({ lockedUntil, updatedAt: new Date().toISOString() })
      .where(eq(users.id, user.id))

    await db.insert(adminAuditLogs).values({
      adminId: req.adminId,
      event: "USER_LOCKED",
      description: `Locked merchant account ${user.email}`,
      metadata: { userId: user.id, email: user.email },
    })

    return res.json({ success: true, status: "locked" })
  } catch (error) {
    console.error("Lock user error:", error)
    return res.status(500).json({ error: "Failed to lock user" })
  }
})

router.post("/:id/unlock", authenticateSuperadmin, async (req: SuperadminAuthRequest, res: Response) => {
  try {
    const db = getDb()
    const [user] = await db.select().from(users).where(eq(users.id, req.params.id as string)).limit(1)
    if (!user) {
      return res.status(404).json({ error: "User not found" })
    }

    await db
      .update(users)
      .set({ lockedUntil: null, loginAttempts: 0, updatedAt: new Date().toISOString() })
      .where(eq(users.id, user.id))

    await db.insert(adminAuditLogs).values({
      adminId: req.adminId,
      event: "USER_UNLOCKED",
      description: `Unlocked merchant account ${user.email}`,
      metadata: { userId: user.id, email: user.email },
    })

    return res.json({ success: true, status: "active" })
  } catch (error) {
    console.error("Unlock user error:", error)
    return res.status(500).json({ error: "Failed to unlock user" })
  }
})

export default router
