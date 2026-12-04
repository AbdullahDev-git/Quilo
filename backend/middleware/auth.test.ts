import { describe, it, expect, vi, beforeEach } from "vitest"
import jwt from "jsonwebtoken"

// Mock config
vi.mock("../config", () => ({
  config: {
    jwt: {
      secret: "test-secret",
      expiresIn: "7d",
    },
  },
}))

import { authenticate, generateToken } from "../middleware/auth"

describe("Auth Middleware", () => {
  const mockRequest = (cookies = {}, headers = {}) => ({
    cookies,
    headers,
  })

  const mockResponse = () => {
    const res: any = {}
    res.status = vi.fn().mockReturnThis()
    res.json = vi.fn().mockReturnThis()
    return res
  }

  const mockNext = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("generateToken", () => {
    it("generates a valid JWT token", () => {
      const userId = "user-123"
      const token = generateToken(userId)

      expect(token).toBeDefined()
      expect(typeof token).toBe("string")

      const decoded = jwt.verify(token, "test-secret") as { userId: string }
      expect(decoded.userId).toBe(userId)
    })

    it("includes expiration in token", () => {
      const token = generateToken("user-123")
      const decoded = jwt.decode(token) as { exp: number }

      expect(decoded.exp).toBeDefined()
      expect(decoded.exp).toBeGreaterThan(Math.floor(Date.now() / 1000))
    })
  })

  describe("authenticate", () => {
    it("allows request with valid cookie token", async () => {
      const token = generateToken("user-123")
      const req = mockRequest({ session: token })
      const res = mockResponse()

      await authenticate(req as any, res as any, mockNext)

      expect(mockNext).toHaveBeenCalled()
      expect((req as any).userId).toBe("user-123")
    })

    it("allows request with valid Authorization header", async () => {
      const token = generateToken("user-456")
      const req = mockRequest({}, { authorization: `Bearer ${token}` })
      const res = mockResponse()

      await authenticate(req as any, res as any, mockNext)

      expect(mockNext).toHaveBeenCalled()
      expect((req as any).userId).toBe("user-456")
    })

    it("rejects request with no token", async () => {
      const req = mockRequest({}, {})
      const res = mockResponse()

      await authenticate(req as any, res as any, mockNext)

      expect(res.status).toHaveBeenCalledWith(401)
      expect(res.json).toHaveBeenCalledWith({ error: "Authentication required" })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it("rejects request with invalid token", async () => {
      const req = mockRequest({ session: "invalid-token" })
      const res = mockResponse()

      await authenticate(req as any, res as any, mockNext)

      expect(res.status).toHaveBeenCalledWith(401)
      expect(res.json).toHaveBeenCalledWith({ error: "Invalid or expired token" })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it("rejects request with expired token", async () => {
      const expiredToken = jwt.sign({ userId: "user-123" }, "test-secret", { expiresIn: "-1h" })
      const req = mockRequest({ session: expiredToken })
      const res = mockResponse()

      await authenticate(req as any, res as any, mockNext)

      expect(res.status).toHaveBeenCalledWith(401)
      expect(res.json).toHaveBeenCalledWith({ error: "Invalid or expired token" })
      expect(mockNext).not.toHaveBeenCalled()
    })

    it("rejects request with token signed with different secret", async () => {
      const wrongToken = jwt.sign({ userId: "user-123" }, "wrong-secret", { expiresIn: "7d" })
      const req = mockRequest({ session: wrongToken })
      const res = mockResponse()

      await authenticate(req as any, res as any, mockNext)

      expect(res.status).toHaveBeenCalledWith(401)
      expect(res.json).toHaveBeenCalledWith({ error: "Invalid or expired token" })
      expect(mockNext).not.toHaveBeenCalled()
    })
  })
})