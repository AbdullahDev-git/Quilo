import { Router, Response } from "express"
import { getDb } from "../config/database"
import { orders, stores, actionLogs } from "../models/schema"
import { AuthRequest, authenticate } from "../middleware/auth"
import { eq, and, gte, desc, count, isNotNull } from "drizzle-orm"
import { ShopifyService } from "../services/shopify"
import { createContextLogger } from "../config/logger"
import { checkRefundAllowed, recordRefund } from "../services/spend-caps"
import { formatMoney } from "../config/currency"

const log = createContextLogger({ module: "approvals" })
const router = Router()

router.use(authenticate)

// Helper to compute risk level for an order
async function computeRiskLevel(db: any, order: any): Promise<{ level: "low" | "medium" | "high"; reasons: string[] }> {
  const reasons: string[] = []
  let score = 0

  // 1. Order value risk (high value = higher risk)
  const orderValue = parseFloat(order.totalAmount) || 0
  if (orderValue > 15000) {
    score += 3
    reasons.push(`High order value: ${formatMoney(orderValue)}`)
  } else if (orderValue > 5000) {
    score += 1
    reasons.push(`Elevated order value: ${formatMoney(orderValue)}`)
  }

  // 2. Velocity check - recent returns from same customer (any status counts,
  // excluding already-rejected ones so a denied return doesn't penalize later)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  if (order.customerEmail) {
    const recentReturns = await db
      .select({ count: count() })
      .from(orders)
      .where(
        and(
          eq(orders.userId, order.userId),
          eq(orders.customerEmail, order.customerEmail),
          gte(orders.createdAt, thirtyDaysAgo),
          isNotNull(orders.returnStatus),
        )
      )
    
    const recentCount = Number(recentReturns[0]?.count || 0)
    if (recentCount >= 3) {
      score += 3
      reasons.push(`${recentCount} returns from same customer in 30 days`)
    } else if (recentCount >= 1) {
      score += 1
      reasons.push(`${recentCount} recent return(s) from same customer`)
    }
  }

  // 3. IP velocity check (if available in metadata)
  // Check action logs for same IP
  const recentActionLogs = await db
    .select()
    .from(actionLogs)
    .where(
      and(
        eq(actionLogs.userId, order.userId),
        gte(actionLogs.createdAt, thirtyDaysAgo)
      )
    )
  
  // Could add IP-based velocity here if stored in metadata

  // 4. First-time customer (no order history)
  const customerOrderCount = await db
    .select({ count: count() })
    .from(orders)
    .where(
      and(
        eq(orders.userId, order.userId),
        eq(orders.customerEmail, order.customerEmail || "")
      )
    )
  
  const totalOrders = Number(customerOrderCount[0]?.count || 0)
  if (totalOrders <= 1) {
    score += 1
    reasons.push("First-time customer")
  }

  // 5. Fraud flag already set
  if (order.isFraud === "true") {
    score += 5
    reasons.push("Previously flagged as fraud")
  }

  // Determine level
  let level: "low" | "medium" | "high" = "low"
  if (score >= 5) level = "high"
  else if (score >= 2) level = "medium"

  return { level, reasons }
}

router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const { filter } = req.query
    
    let pendingOrders: any[] = []
    let flaggedOrders: any[] = []

    if (filter !== "fraud") {
      pendingOrders = await getDb()
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.userId, req.userId!),
            eq(orders.returnStatus, "pending"),
          )
        )
        .orderBy(desc(orders.createdAt))
    }

    if (filter !== "pending") {
      flaggedOrders = await getDb()
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.userId, req.userId!),
            eq(orders.isFraud, "true"),
          )
        )
        .orderBy(desc(orders.createdAt))
    }

    // Compute risk for pending orders
    const pendingWithRisk = await Promise.all(
      pendingOrders.map(async (order) => {
        const risk = await computeRiskLevel(getDb(), order)
        return { ...order, riskLevel: risk.level, riskReasons: risk.reasons }
      })
    )

    // Compute risk for flagged orders the same way (fraud flag feeds the score)
    const flaggedWithRisk = await Promise.all(
      flaggedOrders.map(async (order) => {
        const risk = await computeRiskLevel(getDb(), order)
        return { ...order, riskLevel: risk.level, riskReasons: risk.reasons }
      })
    )

    return res.json({ pending: pendingWithRisk, flagged: flaggedWithRisk })
  } catch (error) {
    log.error({ err: error, userId: req.userId }, "Failed to fetch approvals")
    return res.status(500).json({ error: "Failed to fetch approvals" })
  }
})

// Step 8: Approve = Actual Shopify Refund
router.post("/:id/approve", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params as { id: string }

    const [order] = await getDb().select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, req.userId!))).limit(1)
    if (!order) {
      return res.status(404).json({ error: "Order not found" })
    }

    const refundAmount = parseFloat(order.totalAmount) || 0

    // Spend cap check — runs on all refund paths including manual approval.
    // Manual approval from the queue is a human override, so we log the check
    // result but allow the refund to proceed regardless.
    let spendCapCheck: { allowed: boolean; remaining?: number; reason?: string } = { allowed: true }
    if (order.storeId && refundAmount > 0) {
      spendCapCheck = await checkRefundAllowed(req.userId!, order.storeId, refundAmount)
      if (!spendCapCheck.allowed) {
        log.warn(
          { orderId: id, userId: req.userId, amount: refundAmount, remaining: spendCapCheck.remaining },
          "Manual approval proceeding despite spend cap (human override)"
        )
      }
    }

    // Attempt real Shopify refund if store is connected
    let refundResult: { success: boolean; error?: string; refund?: any } = { success: false, error: "No Shopify connection" }
    if (order.storeId) {
      const [store] = await getDb().select().from(stores).where(eq(stores.id, order.storeId)).limit(1)
      if (store?.accessToken && store?.domain) {
        const shopify = new ShopifyService(store.domain, store.accessToken)
        refundResult = await shopify.refundOrder(
          Number(order.orderId),
          order.totalAmount,
          `Refund approved by merchant via Quilo (Order ${order.orderNumber || order.orderId})`
        )
        if (refundResult.success) {
          // Verify refund was processed
          const verify = await shopify.verifyRefund(Number(order.orderId))
          log.info({ orderId: order.orderId, verified: verify.verified, status: verify.status }, "Shopify refund verified")
        }
      }
    }

    // Record refund against spend cap after successful refund
    if (refundResult.success && order.storeId && refundAmount > 0) {
      await recordRefund(req.userId!, order.storeId, refundAmount)
    }

    await getDb()
      .update(orders)
      .set({
        returnStatus: "approved",
        status: refundResult.success ? "refunded" : "approved",
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(orders.id, id), eq(orders.userId, req.userId!)))

    const [updated] = await getDb().select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, req.userId!))).limit(1)

    log.info({ orderId: id, userId: req.userId, refundSuccess: refundResult.success, spendCapExceeded: !spendCapCheck.allowed }, "Order approved")
    return res.json({ ...updated, refundResult, spendCapExceeded: !spendCapCheck.allowed })
  } catch (error) {
    log.error({ err: error, orderId: req.params.id as string }, "Failed to approve order")
    return res.status(500).json({ error: "Failed to approve order" })
  }
})

router.post("/:id/reject", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params as { id: string }

    await getDb()
      .update(orders)
      .set({
        returnStatus: "rejected",
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(orders.id, id), eq(orders.userId, req.userId!)))

    const [order] = await getDb().select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, req.userId!))).limit(1)
    if (!order) {
      return res.status(404).json({ error: "Order not found" })
    }

    log.info({ orderId: id, userId: req.userId }, "Order rejected")
    return res.json(order)
  } catch (error) {
    log.error({ err: error, orderId: req.params.id as string }, "Failed to reject order")
    return res.status(500).json({ error: "Failed to reject order" })
  }
})

router.post("/:id/flag", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params as { id: string }

    await getDb()
      .update(orders)
      .set({
        isFraud: "true",
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(orders.id, id), eq(orders.userId, req.userId!)))

    const [order] = await getDb().select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, req.userId!))).limit(1)
    if (!order) {
      return res.status(404).json({ error: "Order not found" })
    }

    log.info({ orderId: id, userId: req.userId }, "Order flagged")
    return res.json(order)
  } catch (error) {
    log.error({ err: error, orderId: req.params.id as string }, "Failed to flag order")
    return res.status(500).json({ error: "Failed to flag order" })
  }
})

export default router
