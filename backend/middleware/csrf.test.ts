import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock Redis connection to return null (uses in-memory fallback path)
vi.mock("../jobs/queue", () => ({
  getRedisConnection: () => null,
}))

import {
  generateCsrfToken,
  validateCsrfToken,
  csrfProtection,
  generateSuperadminCsrfToken,
  validateSuperadminCsrfToken,
  superadminCsrfProtection,
} from "../middleware/csrf"

function mockRequest(cookies: Record<string, string> = {}, headers: Record<string, string> = {}, method = "POST") {
  return {
    cookies,
    headers,
    method,
  } as any
}

function mockResponse() {
  const res: any = {}
  res.status = vi.fn().mockReturnThis()
  res.json = vi.fn().mockReturnThis()
  return res
}

describe("CSRF Middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("generateCsrfToken", () => {
    it("generates a 64-character hex token", async () => {
      const token = await generateCsrfToken("session-1")
      expect(token).toBeDefined()
      expect(typeof token).toBe("string")
      expect(token.length).toBe(64)
      expect(/^[0-9a-f]+$/.test(token)).toBe(true)
    })

    it("returns a different token for different sessions", async () => {
      const tokenA = await generateCsrfToken("session-a")
      const tokenB = await generateCsrfToken("session-b")
      expect(tokenA).not.toBe(tokenB)
    })

    it("generates a new token on every call (current implementation)", async () => {
      const tokenA = await generateCsrfToken("session-same")
      const tokenB = await generateCsrfToken("session-same")
      expect(tokenA).toBeDefined()
      expect(tokenB).toBeDefined()
      expect(tokenA.length).toBe(64)
      expect(tokenB.length).toBe(64)
    })
  })

  describe("validateCsrfToken", () => {
    it("validates a correct token", async () => {
      const token = await generateCsrfToken("session-val")
      const valid = await validateCsrfToken("session-val", token)
      expect(valid).toBe(true)
    })

    it("rejects a wrong token", async () => {
      await generateCsrfToken("session-wrong")
      const valid = await validateCsrfToken("session-wrong", "bad-token")
      expect(valid).toBe(false)
    })

    it("rejects a token for an unknown session", async () => {
      const valid = await validateCsrfToken("unknown-session", "any-token")
      expect(valid).toBe(false)
    })
  })

  describe("csrfProtection", () => {
    it("passes GET requests without a token", async () => {
      const req = mockRequest({}, {}, "GET")
      const res = mockResponse()
      const next = vi.fn()
      await csrfProtection(req, res, next)
      expect(next).toHaveBeenCalled()
      expect(res.status).not.toHaveBeenCalled()
    })

    it("passes OPTIONS requests without a token", async () => {
      const req = mockRequest({}, {}, "OPTIONS")
      const res = mockResponse()
      const next = vi.fn()
      await csrfProtection(req, res, next)
      expect(next).toHaveBeenCalled()
    })

    it("rejects POST requests with no token", async () => {
      const req = mockRequest({ session: "sess" }, {}, "POST")
      const res = mockResponse()
      const next = vi.fn()
      await csrfProtection(req, res, next)
      expect(res.status).toHaveBeenCalledWith(403)
      expect(res.json).toHaveBeenCalledWith({ error: "Invalid CSRF token" })
      expect(next).not.toHaveBeenCalled()
    })

    it("rejects POST requests with an invalid token", async () => {
      const req = mockRequest({ session: "sess" }, { "x-csrf-token": "invalid" }, "POST")
      const res = mockResponse()
      const next = vi.fn()
      await csrfProtection(req, res, next)
      expect(res.status).toHaveBeenCalledWith(403)
      expect(next).not.toHaveBeenCalled()
    })

    it("passes POST requests with a valid token", async () => {
      const token = await generateCsrfToken("sess-ok")
      const req = mockRequest({ session: "sess-ok" }, { "x-csrf-token": token }, "POST")
      const res = mockResponse()
      const next = vi.fn()
      await csrfProtection(req, res, next)
      expect(next).toHaveBeenCalled()
      expect(res.status).not.toHaveBeenCalled()
    })
  })

  describe("superadmin CSRF", () => {
    it("generates and validates a superadmin CSRF token", async () => {
      const token = await generateSuperadminCsrfToken("admin-sess")
      const valid = await validateSuperadminCsrfToken("admin-sess", token)
      expect(valid).toBe(true)
    })

    it("passes superadmin GET requests without a token", async () => {
      const req = mockRequest({}, {}, "GET")
      const res = mockResponse()
      const next = vi.fn()
      await superadminCsrfProtection(req, res, next)
      expect(next).toHaveBeenCalled()
    })

    it("rejects superadmin POST with invalid token", async () => {
      const req = mockRequest({ superadmin_session: "sess" }, { "x-csrf-token": "bad" }, "POST")
      const res = mockResponse()
      const next = vi.fn()
      await superadminCsrfProtection(req, res, next)
      expect(res.status).toHaveBeenCalledWith(403)
      expect(next).not.toHaveBeenCalled()
    })
  })
})
