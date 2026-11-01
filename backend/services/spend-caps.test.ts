import { describe, it, expect, vi, beforeEach } from "vitest"

// Chainable mock matching the real Drizzle query builder usage:
// db.select().from().where().limit(1)  → thenable resolving to rows
// db.update().set().where()            → thenable
function createMockDb() {
  const state: {
    selectRows: Record<string, unknown>[]
    updateCalls: Record<string, unknown>[]
    insertCalls: Record<string, unknown>[]
  } = { selectRows: [], updateCalls: [], insertCalls: [] }

  const selectChain = {
    from: () => ({
      where: () => ({
        limit: () => Promise.resolve(state.selectRows),
      }),
    }),
  }

  const updateChain = {
    set: (values: Record<string, unknown>) => ({
      where: () => {
        state.updateCalls.push(values)
        return Promise.resolve()
      },
    }),
  }

  const insertChain = {
    values: (values: Record<string, unknown>) => {
      state.insertCalls.push(values)
      return Promise.resolve()
    },
  }

  const db = {
    select: vi.fn(() => selectChain),
    update: vi.fn(() => updateChain),
    insert: vi.fn(() => insertChain),
  }

  return { db, state }
}

let mock = createMockDb()

vi.mock("../config/database", () => ({
  getDb: () => mock.db,
}))

vi.mock("../config/currency", () => ({
  APP_CURRENCY: "PKR",
  CURRENCY_SYMBOL: "Rs.",
  formatMoney: (amount: number | string) => `Rs.${amount}`,
}))

vi.mock("../config/logger", () => ({
  createContextLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  }),
}))

import { checkRefundAllowed, recordRefund } from "../services/spend-caps"

describe("Spend Caps", () => {
  beforeEach(() => {
    mock = createMockDb()
  })

  describe("checkRefundAllowed", () => {
    it("allows refund when no spend cap exists", async () => {
      mock.state.selectRows = []

      const result = await checkRefundAllowed("user-1", "store-1", 50)
      expect(result.allowed).toBe(true)
    })

    it("allows refund when under limit", async () => {
      mock.state.selectRows = [{
        id: "cap-1",
        monthlyLimit: "1000",
        currentSpent: "200",
        periodStart: new Date().toISOString(),
      }]

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(800)
    })

    it("denies refund when would exceed limit", async () => {
      mock.state.selectRows = [{
        id: "cap-1",
        monthlyLimit: "1000",
        currentSpent: "950",
        periodStart: new Date().toISOString(),
      }]

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(false)
      expect(result.reason).toContain("would exceed")
    })

    it("allows refund exactly at limit", async () => {
      mock.state.selectRows = [{
        id: "cap-1",
        monthlyLimit: "1000",
        currentSpent: "900",
        periodStart: new Date().toISOString(),
      }]

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(100)
    })

    it("resets period when period_start is old", async () => {
      const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString()
      mock.state.selectRows = [{
        id: "cap-1",
        monthlyLimit: "1000",
        currentSpent: "900",
        periodStart: oldDate,
      }]

      const result = await checkRefundAllowed("user-1", "store-1", 100)
      expect(result.allowed).toBe(true)
      expect(mock.state.updateCalls[0].currentSpent).toBe("0")
    })
  })

  describe("recordRefund", () => {
    it("records refund and updates spent amount", async () => {
      mock.state.selectRows = [{
        id: "cap-1",
        monthlyLimit: "1000",
        currentSpent: "200",
        periodStart: new Date().toISOString(),
      }]

      await recordRefund("user-1", "store-1", 50)
      expect(mock.db.update).toHaveBeenCalled()
      expect(mock.state.updateCalls[0].currentSpent).toBe("250")
    })

    it("does nothing when no spend cap exists", async () => {
      mock.state.selectRows = []

      await recordRefund("user-1", "store-1", 50)
      expect(mock.db.update).not.toHaveBeenCalled()
      expect(mock.db.insert).not.toHaveBeenCalled()
    })

    it("resets period and records amount when period is old", async () => {
      const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString()
      mock.state.selectRows = [{
        id: "cap-1",
        monthlyLimit: "1000",
        currentSpent: "900",
        periodStart: oldDate,
      }]

      await recordRefund("user-1", "store-1", 50)
      expect(mock.state.updateCalls[0].currentSpent).toBe("50")
    })
  })
})
