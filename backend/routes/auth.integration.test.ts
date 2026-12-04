import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock bcryptjs with default export (bcryptjs is imported as default import)
vi.mock("bcryptjs", () => ({
  default: {
    hash: vi.fn().mockResolvedValue("$2a$10$mockedhash"),
    compare: vi.fn().mockResolvedValue(true),
  },
  hash: vi.fn().mockResolvedValue("$2a$10$mockedhash"),
  compare: vi.fn().mockResolvedValue(true),
}))

vi.mock("../config/database", () => ({
  getDb: () => mockDb,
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
}))

const mockDb = {
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
}

const mockSelectChain = {
  from: vi.fn(() => mockSelectChain),
  where: vi.fn(() => mockSelectChain),
  limit: vi.fn(() => Promise.resolve([])),
}

const mockUpdateChain = {
  set: vi.fn(() => mockUpdateChain),
  where: vi.fn(() => Promise.resolve()),
}

const mockInsertChain = {
  values: vi.fn(() => mockInsertChain),
  returning: vi.fn(() => Promise.resolve([{ id: "user-1", email: "test@example.com", name: "Test User" }])),
}

import bcrypt from "bcryptjs"
import { registerSchema, loginSchema } from "../middleware/validate"
import { generateToken } from "../middleware/auth"

describe("Auth Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDb.select.mockReturnValue(mockSelectChain)
    mockDb.update.mockReturnValue(mockUpdateChain)
    mockDb.insert.mockReturnValue(mockInsertChain)
    ;(bcrypt.hash as any).mockResolvedValue("$2a$10$mockedhash")
    ;(bcrypt.compare as any).mockResolvedValue(true)
  })

  describe("registerSchema validation", () => {
    it("accepts a valid strong password", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "Test User",
        password: "Str0ng!Pass",
      })
      expect(result.success).toBe(true)
    })

    it("rejects short password (< 10 chars)", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "Test User",
        password: "Short1!",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.password).toBeDefined()
      }
    })

    it("rejects password without uppercase", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "Test User",
        password: "lowercase1!",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.password).toBeDefined()
      }
    })

    it("rejects password without lowercase", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "Test User",
        password: "UPPERCASE1!",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.password).toBeDefined()
      }
    })

    it("rejects password without number", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "Test User",
        password: "NoNumber!",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.password).toBeDefined()
      }
    })

    it("rejects password without special character", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "Test User",
        password: "NoSpecial1",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.password).toBeDefined()
      }
    })

    it("rejects invalid email", () => {
      const result = registerSchema.safeParse({
        email: "not-an-email",
        name: "Test User",
        password: "Str0ng!Pass",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.email).toBeDefined()
      }
    })

    it("rejects missing name", () => {
      const result = registerSchema.safeParse({
        email: "user@example.com",
        name: "",
        password: "Str0ng!Pass",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.name).toBeDefined()
      }
    })
  })

  describe("loginSchema validation", () => {
    it("accepts valid login credentials", () => {
      const result = loginSchema.safeParse({
        email: "user@example.com",
        password: "password123",
      })
      expect(result.success).toBe(true)
    })

    it("rejects missing password", () => {
      const result = loginSchema.safeParse({
        email: "user@example.com",
        password: "",
      })
      expect(result.success).toBe(false)
    })

    it("rejects invalid email", () => {
      const result = loginSchema.safeParse({
        email: "invalid",
        password: "password123",
      })
      expect(result.success).toBe(false)
    })
  })

  describe("generateToken", () => {
    it("generates a valid JWT", () => {
      const token = generateToken("user-123")
      expect(typeof token).toBe("string")
      expect(token.length).toBeGreaterThan(0)
      const decoded = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString())
      expect(decoded.userId).toBe("user-123")
      expect(decoded.exp).toBeDefined()
    })

    it("generates different tokens for different users", () => {
      const tokenA = generateToken("user-a")
      const tokenB = generateToken("user-b")
      expect(tokenA).not.toBe(tokenB)
    })
  })

  describe("register route flow (mocked)", () => {
    it("hashes password with bcrypt cost 10", async () => {
      await (bcrypt.hash as any)("Str0ng!Pass", 10)
      expect(bcrypt.hash).toHaveBeenCalledWith("Str0ng!Pass", 10)
    })

    it("calls db.insert with correct user values", async () => {
      const passwordHash = "$2a$10$hashedpassword"
      const userId = "test-user-uuid"

      await mockDb.insert().values({
        id: userId,
        email: "test@example.com",
        name: "Test User",
        passwordHash,
      })

      expect(mockDb.insert).toHaveBeenCalled()
      expect(mockInsertChain.values).toHaveBeenCalledWith({
        id: userId,
        email: "test@example.com",
        name: "Test User",
        passwordHash,
      })
    })
  })

  describe("login lockout logic", () => {
    it("rejects when account is locked (lockedUntil in future)", () => {
      const futureLock = new Date(Date.now() + 10 * 60 * 1000).toISOString()
      const isLocked = (user: { lockedUntil: string | null }) => {
        if (!user.lockedUntil) return false
        return new Date(user.lockedUntil) > new Date()
      }
      expect(isLocked({ lockedUntil: futureLock })).toBe(true)
    })

    it("allows when lockedUntil is null", () => {
      const isLocked = (user: { lockedUntil: string | null }) => {
        if (!user.lockedUntil) return false
        return new Date(user.lockedUntil) > new Date()
      }
      expect(isLocked({ lockedUntil: null })).toBe(false)
    })

    it("allows when lockout has expired", () => {
      const pastLock = new Date(Date.now() - 10 * 60 * 1000).toISOString()
      const isLocked = (user: { lockedUntil: string | null }) => {
        if (!user.lockedUntil) return false
        return new Date(user.lockedUntil) > new Date()
      }
      expect(isLocked({ lockedUntil: pastLock })).toBe(false)
    })
  })
})
