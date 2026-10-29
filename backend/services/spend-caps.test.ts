import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock database
const mockDb = {
  select: vi.fn().mockReturnThis(),
  from: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  execute: vi.fn(),
}

vi.mock("../config/database", () => ({
  getDb: () => mockDb,
}))

vi.mock("../models/schema", () => ({
  spendCaps: {
    id: "id",
    userId: "user_id",
    storeId: "store_id",
    monthlyLimit: "monthly_limit",
    currentSpent: "current_spent",
    periodStart: "period_start",
  },
}))

import { checkRefundAllowed, recordRefund } from "../services/spend-caps"

describe("Spend Caps", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("checkRefundAllowed", () => {
    it("allows refund when no spend cap exists", async () => {
      mockDb.execute.mockResolvedValueOnce([])

      const result = await checkRefundAllowed("user-1", "store-1", 50)
      expect(result.allowed).toBe(true)
    })

    it("allows refund when under limit", async () => {
      mockDb.execute
        .mockResolvedValueOnce([{ monthly_limit: "1000", current_spent: "200", period_start: new Date().toISOString() }])
        .mockResolvedValueOnce([])

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(700)
    })

    it("denies refund when would exceed limit", async () => {
      mockDb.execute
        .mockResolvedValueOnce([{ monthly_limit: "1000", current_spent: "950", period_start: new Date().toISOString() }])
        .mockResolvedValueOnce([])

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(false)
      expect(result.reason).toContain("would exceed monthly limit")
    })

    it("allows refund exactly at limit", async () => {
      mockDb.execute
        .mockResolvedValueOnce([{ monthly_limit: "1000", current_spent: "900", period_start: new Date().toISOString() }])
        .mockResolvedValueOnce([])

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(0)
    })

    it("resets period when period_start is old", async () => {
      const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString() // 40 days ago
      mockDb.execute
        .mockResolvedValueOnce([{ monthly_limit: "1000", current_spent: "900", period_start: oldDate }])
        .mockResolvedValueOnce([])

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(true)
      // Should reset spent to 0 for new period
    })
  })

  describe("recordRefund", () => {
    it("records refund and updates spent amount", async () => {
      mockDb.execute
        .mockResolvedValueOnce([{ monthly_limit: "1000", current_spent: "200", period_start: new Date().toISOString() }])
        .mockResolvedValueOnce([])

      await recordRefund("user-1", "store-1", 50)
      expect(mockDb.update).toHaveBeenCalled()
    })

    it("creates new spend cap if none exists", async () => {
      mockDb.execute.mockResolvedValueOnce([])

      await recordRefund("user-1", "store-1", 50)
      expect(mockDb.insert).toHaveBeenCalled()
    })
  })
})