import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock config module with SMTP configured
vi.mock("../config", () => {
  return {
    config: {
      smtp: {
        host: "smtp.test.com",
        port: 587,
        secure: false,
        user: "test@example.com",
        pass: "test-pass",
        from: "Quilo <noreply@test.com>",
      },
      frontendUrl: "http://localhost:3000",
    },
  }
})

vi.mock("../config/logger", () => ({
  createContextLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  }),
}))

const sendMailMock = vi.fn().mockResolvedValue({ messageId: "<test@test.com>" })
vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail: sendMailMock })),
  },
  createTransport: vi.fn(() => ({ sendMail: sendMailMock })),
}))

import { sendEmail, isEmailConfigured, buildOrderNotificationEmail, buildTeamInviteEmail, buildWelcomeEmail } from "./email"
import { config } from "../config"

describe("Email Service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendMailMock.mockClear()
  })

  describe("config mock verification", () => {
    it("has SMTP user configured", () => {
      expect(config.smtp.user).toBe("test@example.com")
    })
  })

  describe("isEmailConfigured", () => {
    it("returns true when SMTP user is set", () => {
      expect(isEmailConfigured()).toBe(true)
    })
  })

  describe("sendEmail", () => {
    it("sends an email and returns true", async () => {
      const result = await sendEmail({
        to: "customer@example.com",
        subject: "Test Subject",
        html: "<p>Hello</p>",
      })
      expect(result).toBe(true)
      expect(sendMailMock).toHaveBeenCalledWith({
        from: "Quilo <noreply@test.com>",
        to: "customer@example.com",
        subject: "Test Subject",
        html: "<p>Hello</p>",
        text: undefined,
      })
    })

    it("returns false when SMTP is not configured", async () => {
      const originalUser = config.smtp.user
      ;(config as any).smtp.user = ""

      const result = await sendEmail({
        to: "customer@example.com",
        subject: "Test",
        html: "<p>Hello</p>",
      })
      expect(result).toBe(false)
      expect(sendMailMock).not.toHaveBeenCalled()

      ;(config as any).smtp.user = originalUser
    })

    it("returns false when sendMail throws", async () => {
      sendMailMock.mockRejectedValueOnce(new Error("SMTP error"))
      const result = await sendEmail({
        to: "customer@example.com",
        subject: "Test",
        html: "<p>Hello</p>",
      })
      expect(result).toBe(false)
    })
  })

  describe("buildOrderNotificationEmail", () => {
    it("builds email with order details", () => {
      const email = buildOrderNotificationEmail({
        orderId: "order-123",
        action: "Refunded",
        details: "Item damaged in transit",
      })
      expect(email.subject).toBe("[Quilo] Order order-123 — Refunded")
      expect(email.html).toContain("order-123")
      expect(email.html).toContain("Refunded")
      expect(email.html).toContain("Item damaged in transit")
    })
  })

  describe("buildTeamInviteEmail", () => {
    it("builds invite email with inviter name and link", () => {
      const email = buildTeamInviteEmail("Alice", "https://quilo.app/invite/abc")
      expect(email.subject).toBe("[Quilo] You've been invited to join a team")
      expect(email.html).toContain("Alice")
      expect(email.html).toContain("https://quilo.app/invite/abc")
      expect(email.html).toContain("Accept Invitation")
    })
  })

  describe("buildWelcomeEmail", () => {
    it("builds welcome email with name and dashboard link", () => {
      const email = buildWelcomeEmail("Bob")
      expect(email.subject).toBe("[Quilo] Welcome!")
      expect(email.html).toContain("Welcome to Quilo, Bob!")
      expect(email.html).toContain("http://localhost:3000/dashboard")
    })
  })
})
