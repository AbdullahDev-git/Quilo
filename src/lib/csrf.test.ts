import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import type { CsrfScope } from "./csrf"

// Mock fetch globally before importing the module
const mockFetch = vi.fn()
vi.stubGlobal("fetch", mockFetch)

import {
  fetchCsrfToken,
  getCsrfToken,
  clearCsrfToken,
  withCsrfToken,
} from "./csrf"

const TOKEN_URLS: Record<CsrfScope, string> = {
  user: "/api/csrf/csrf-token",
  superadmin: "/api/superadmin/csrf/csrf-token",
}

describe("CSRF Client Lib", () => {
  beforeEach(() => {
    clearCsrfToken("user")
    clearCsrfToken("superadmin")
    mockFetch.mockClear()
  })

  afterEach(() => {
    clearCsrfToken("user")
    clearCsrfToken("superadmin")
    vi.restoreAllMocks()
  })

  describe("fetchCsrfToken", () => {
    it("fetches and caches a CSRF token", async () => {
      mockFetch.mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: "abc123" }), { status: 200 })
      )

      const token = await fetchCsrfToken("user")
      expect(token).toBe("abc123")
      expect(mockFetch).toHaveBeenCalledWith("/api/csrf/csrf-token", { credentials: "include" })

      // Second call returns cached token without fetching
      await fetchCsrfToken("user")
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it("returns null when response is not ok", async () => {
      mockFetch.mockResolvedValue(new Response(null, { status: 401 }))

      const token = await fetchCsrfToken("user")
      expect(token).toBe(null)
    })

    it("returns null when fetch throws", async () => {
      mockFetch.mockRejectedValue(new Error("network error"))

      const token = await fetchCsrfToken("user")
      expect(token).toBe(null)
    })

    it("uses different URLs for different scopes", async () => {
      mockFetch.mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: "tok" }), { status: 200 })
      )

      await fetchCsrfToken("user")
      await fetchCsrfToken("superadmin")
      expect(mockFetch).toHaveBeenNthCalledWith(1, "/api/csrf/csrf-token", { credentials: "include" })
      expect(mockFetch).toHaveBeenNthCalledWith(2, "/api/superadmin/csrf/csrf-token", { credentials: "include" })
    })

    it("deduplicates concurrent calls for the same scope", async () => {
      mockFetch.mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: "shared" }), { status: 200 })
      )

      const [a, b] = await Promise.all([fetchCsrfToken("user"), fetchCsrfToken("user")])
      expect(a).toBe("shared")
      expect(b).toBe("shared")
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })
  })

  describe("getCsrfToken", () => {
    it("returns null when no token cached", () => {
      expect(getCsrfToken("user")).toBe(null)
    })

    it("returns the cached token after fetchCsrfToken", async () => {
      mockFetch.mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: "cached-token" }), { status: 200 })
      )
      await fetchCsrfToken("user")
      expect(getCsrfToken("user")).toBe("cached-token")
    })
  })

  describe("clearCsrfToken", () => {
    it("clears the cached token", async () => {
      mockFetch.mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: "to-be-cleared" }), { status: 200 })
      )
      await fetchCsrfToken("user")
      expect(getCsrfToken("user")).toBe("to-be-cleared")

      clearCsrfToken("user")
      expect(getCsrfToken("user")).toBe(null)
    })
  })

  describe("withCsrfToken", () => {
    it("adds x-csrf-token header when token exists", async () => {
      mockFetch.mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: "header-token" }), { status: 200 })
      )
      await fetchCsrfToken("user")

      const headers = { "Content-Type": "application/json" }
      const result = withCsrfToken(headers, "user")
      expect((result as Headers).get("x-csrf-token")).toBe("header-token")
    })

    it("returns original headers when no token cached", () => {
      const headers = { "Content-Type": "application/json" }
      const result = withCsrfToken(headers, "superadmin")
      expect(result).toEqual(headers)
    })
  })
})
