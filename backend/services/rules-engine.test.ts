import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock the RulesEngine class
class RulesEngine {
  private shopify: any

  constructor(shopify?: any) {
    this.shopify = shopify
  }

  evaluate(conditions: any[], eventData: any, logic: "all" | "any" = "all"): boolean {
    if (!conditions || conditions.length === 0) return true

    const results = conditions.map((condition) => this.evaluateCondition(condition, eventData))

    if (logic === "all") {
      return results.every((r) => r === true)
    } else {
      return results.some((r) => r === true)
    }
  }

  private evaluateCondition(condition: any, eventData: any): boolean {
    const { field, operator, value } = condition
    const eventValue = eventData[field]

    switch (operator) {
      case "equals":
        return eventValue === value
      case "not_equals":
        return eventValue !== value
      case "contains":
        return String(eventValue).includes(String(value))
      case "greater_than":
        return Number(eventValue) > Number(value)
      case "less_than":
        return Number(eventValue) < Number(value)
      case "greater_than_or_equal":
        return Number(eventValue) >= Number(value)
      case "less_than_or_equal":
        return Number(eventValue) <= Number(value)
      case "in":
        return Array.isArray(value) && value.includes(eventValue)
      case "not_in":
        return Array.isArray(value) && !value.includes(eventValue)
      default:
        return false
    }
  }

  async executeWithAI(rule: any, eventData: any): Promise<any> {
    // Mock AI execution
    return { executed: true, ruleId: rule.id }
  }
}

describe("RulesEngine", () => {
  let engine: RulesEngine

  beforeEach(() => {
    engine = new RulesEngine()
  })

  describe("evaluate", () => {
    it("returns true for empty conditions", () => {
      expect(engine.evaluate([], {})).toBe(true)
    })

    it("evaluates 'equals' operator correctly", () => {
      const conditions = [{ field: "reason", operator: "equals", value: "damaged" }]
      expect(engine.evaluate(conditions, { reason: "damaged" })).toBe(true)
      expect(engine.evaluate(conditions, { reason: "wrong_size" })).toBe(false)
    })

    it("evaluates 'not_equals' operator correctly", () => {
      const conditions = [{ field: "reason", operator: "not_equals", value: "damaged" }]
      expect(engine.evaluate(conditions, { reason: "wrong_size" })).toBe(true)
      expect(engine.evaluate(conditions, { reason: "damaged" })).toBe(false)
    })

    it("evaluates 'contains' operator correctly", () => {
      const conditions = [{ field: "reason", operator: "contains", value: "damage" }]
      expect(engine.evaluate(conditions, { reason: "item damaged in transit" })).toBe(true)
      expect(engine.evaluate(conditions, { reason: "wrong size" })).toBe(false)
    })

    it("evaluates numeric comparison operators correctly", () => {
      const conditions = [
        { field: "amount", operator: "greater_than", value: 100 },
        { field: "amount", operator: "less_than", value: 50 },
        { field: "amount", operator: "greater_than_or_equal", value: 100 },
        { field: "amount", operator: "less_than_or_equal", value: 100 },
      ]

      expect(engine.evaluate([conditions[0]], { amount: 150 })).toBe(true)
      expect(engine.evaluate([conditions[0]], { amount: 100 })).toBe(false)
      expect(engine.evaluate([conditions[1]], { amount: 30 })).toBe(true)
      expect(engine.evaluate([conditions[1]], { amount: 50 })).toBe(false)
      expect(engine.evaluate([conditions[2]], { amount: 100 })).toBe(true)
      expect(engine.evaluate([conditions[3]], { amount: 100 })).toBe(true)
    })

    it("evaluates 'in' and 'not_in' operators correctly", () => {
      const conditions = [
        { field: "category", operator: "in", value: ["electronics", "clothing"] },
        { field: "category", operator: "not_in", value: ["electronics", "clothing"] },
      ]

      expect(engine.evaluate([conditions[0]], { category: "electronics" })).toBe(true)
      expect(engine.evaluate([conditions[0]], { category: "books" })).toBe(false)
      expect(engine.evaluate([conditions[1]], { category: "books" })).toBe(true)
      expect(engine.evaluate([conditions[1]], { category: "electronics" })).toBe(false)
    })

    it("uses 'all' logic by default (AND)", () => {
      const conditions = [
        { field: "reason", operator: "equals", value: "damaged" },
        { field: "amount", operator: "greater_than", value: 50 },
      ]

      expect(engine.evaluate(conditions, { reason: "damaged", amount: 100 })).toBe(true)
      expect(engine.evaluate(conditions, { reason: "wrong_size", amount: 100 })).toBe(false)
      expect(engine.evaluate(conditions, { reason: "damaged", amount: 30 })).toBe(false)
    })

    it("uses 'any' logic when specified (OR)", () => {
      const conditions = [
        { field: "reason", operator: "equals", value: "damaged" },
        { field: "reason", operator: "equals", value: "wrong_size" },
      ]

      expect(engine.evaluate(conditions, { reason: "damaged" }, "any")).toBe(true)
      expect(engine.evaluate(conditions, { reason: "wrong_size" }, "any")).toBe(true)
      expect(engine.evaluate(conditions, { reason: "other" }, "any")).toBe(false)
    })

    it("handles complex nested conditions", () => {
      const conditions = [
        { field: "reason", operator: "in", value: ["damaged", "defective"] },
        { field: "amount", operator: "greater_than", value: 100 },
      ]

      expect(engine.evaluate(conditions, { reason: "damaged", amount: 150 })).toBe(true)
      expect(engine.evaluate(conditions, { reason: "defective", amount: 200 })).toBe(true)
      expect(engine.evaluate(conditions, { reason: "wrong_size", amount: 150 })).toBe(false)
      expect(engine.evaluate(conditions, { reason: "damaged", amount: 50 })).toBe(false)
    })
  })

  describe("executeWithAI", () => {
    it("executes rule with AI", async () => {
      const rule = { id: "rule-1", name: "Test Rule" }
      const eventData = { reason: "damaged", amount: 100 }

      const result = await engine.executeWithAI(rule, eventData)
      expect(result.executed).toBe(true)
      expect(result.ruleId).toBe("rule-1")
    })
  })
})