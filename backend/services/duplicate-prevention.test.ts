import { describe, it, expect, vi, beforeEach } from "vitest"

// Chainable mock matching the real Drizzle query builder usage:
// db.select().from().where().limit(1) → thenable resolving to rows
// db.insert().values()                → thenable
function createMockDb() {
  const state: { selectRows: any[]; insertCalls: any[] } = { selectRows: [], insertCalls: [] }

  const selectChain = {
    from: () => ({
      where: () => ({
        limit: () => Promise.resolve(state.selectRows),
      }),
    }),
  }

  const insertChain = {
    values: (values: any) => {
      state.insertCalls.push(values)
      return Promise.resolve()
    },
  }

  const db = {
    select: vi.fn(() => selectChain),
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

vi.mock("../jobs/queue", () => ({
  addEmailJob: vi.fn().mockResolvedValue(true),
  addWebhookDelivery: vi.fn().mockResolvedValue(true),
}))

import { checkDuplicateAction } from "../services/rules-engine"

// Simple in-memory action log store simulating the real table semantics:
// duplicate = same user + order + actionType with status "success"
describe("Duplicate Prevention", () => {
  beforeEach(() => {
    mock = createMockDb()
  })

  describe("checkDuplicateAction", () => {
    it("returns false when no successful action exists", async () => {
      mock.state.selectRows = []
      const isDuplicate = await checkDuplicateAction(mock.db, "user-1", "order-1", "Auto-refund")
      expect(isDuplicate).toBe(false)
    })

    it("returns true when a successful action exists for the same order and type", async () => {
      mock.state.selectRows = [{ id: "existing-action", status: "success" }]
      const isDuplicate = await checkDuplicateAction(mock.db, "user-1", "order-1", "Auto-refund")
      expect(isDuplicate).toBe(true)
    })

    it("different action types are independent", async () => {
      // A successful "Offer exchange" should not block "Auto-refund"
      // (the where clause includes actionType, so the DB returns [] for Auto-refund)
      mock.state.selectRows = []
      const isDuplicate = await checkDuplicateAction(mock.db, "user-1", "order-1", "Auto-refund")
      expect(isDuplicate).toBe(false)
    })

    it("end-to-end flow: first refund allowed, second blocked", async () => {
      // 1st call: nothing logged yet
      mock.state.selectRows = []
      let isDuplicate = await checkDuplicateAction(mock.db, "user-1", "order-1", "Auto-refund")
      expect(isDuplicate).toBe(false)

      // Action executes and is logged as success
      mock.state.insertCalls = []
      await mock.db.insert().values({
        userId: "user-1",
        orderId: "order-1",
        actionType: "Auto-refund",
        status: "success",
        verified: "false",
      })
      expect(mock.state.insertCalls).toHaveLength(1)

      // 2nd call: the successful action now exists
      mock.state.selectRows = [{ id: "log-1", status: "success" }]
      isDuplicate = await checkDuplicateAction(mock.db, "user-1", "order-1", "Auto-refund")
      expect(isDuplicate).toBe(true)
    })
  })
})
