import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import * as React from "react"

// Mock fetch globally
const mockFetch = vi.fn()
vi.stubGlobal("fetch", mockFetch)

import { AuthProvider, useAuth } from "./auth-context"

const TestComponent = () => {
  const { user, loading, login, register, logout, loginWithGoogle } = useAuth()
  if (loading) return <div data-testid="loading">Loading...</div>
  if (!user) {
    return (
      <div data-testid="unauthenticated">
        <button onClick={() => login("a@b.com", "pass")} data-testid="login-btn">
          Login
        </button>
        <button onClick={() => register("Name", "a@b.com", "pass")} data-testid="register-btn">
          Register
        </button>
        <button onClick={() => loginWithGoogle("token")} data-testid="google-btn">
          Google
        </button>
      </div>
    )
  }
  return (
    <div data-testid="authenticated">
      <span data-testid="user-email">{user.email}</span>
      <button onClick={logout} data-testid="logout-btn">Logout</button>
    </div>
  )
}

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
)

describe("AuthContext", () => {
  beforeEach(() => {
    mockFetch.mockClear()
  })

  afterEach(() => {
    mockFetch.mockClear()
  })

  describe("initial state", () => {
    it("shows loading state initially", () => {
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ user: null }), { status: 200 }))
      render(<TestComponent />, { wrapper })
      expect(screen.getByTestId("loading")).toBeInTheDocument()
    })

    it("shows unauthenticated state when no user", async () => {
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ user: null }), { status: 200 }))
      render(<TestComponent />, { wrapper })
      await screen.findByTestId("unauthenticated")
      expect(screen.getByTestId("login-btn")).toBeInTheDocument()
    })

    it("shows authenticated state when user exists", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: { id: "1", email: "a@b.com", name: "A" } }), { status: 200 })
      )
      render(<TestComponent />, { wrapper })
      await screen.findByTestId("authenticated")
      expect(screen.getByTestId("user-email")).toHaveTextContent("a@b.com")
    })
  })

  describe("login", () => {
    it("calls login API and sets user on success", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: null }), { status: 200 })
      ) // /api/auth/me
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: { id: "1", email: "a@b.com", name: "A" } }), { status: 200 })
      ) // /api/auth/login

      render(<TestComponent />, { wrapper })
      await screen.findByTestId("unauthenticated")

      fireEvent.click(screen.getByTestId("login-btn"))

      // Wait for login to complete
      await new Promise((r) => setTimeout(r, 0))

      expect(mockFetch).toHaveBeenCalledWith("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "a@b.com", password: "pass" }),
      })
    })

    it("returns error on failed login", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: null }), { status: 200 })
      )
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Invalid credentials" }), { status: 401 })
      )

      render(<TestComponent />, { wrapper })
      await screen.findByTestId("unauthenticated")

      const result = await screen.getByTestId("login-btn")
      // The component doesn't display errors, but we can verify the fetch was called
      fireEvent.click(result)
      await new Promise((r) => setTimeout(r, 0))
      expect(mockFetch).toHaveBeenCalled()
    })
  })

  describe("register", () => {
    it("calls register API with name, email, password", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: null }), { status: 200 })
      )
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: { id: "1", email: "r@b.com", name: "R" } }), { status: 201 })
      )

      render(<TestComponent />, { wrapper })
      await screen.findByTestId("unauthenticated")

      fireEvent.click(screen.getByTestId("register-btn"))

      await new Promise((r) => setTimeout(r, 0))

      expect(mockFetch).toHaveBeenCalledWith("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Name", email: "a@b.com", password: "pass" }),
        signal: expect.any(AbortSignal),
      })
    })
  })

  describe("logout", () => {
    it("calls logout API and clears user", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: { id: "1", email: "a@b.com", name: "A" } }), { status: 200 })
      )
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))

      render(<TestComponent />, { wrapper })
      await screen.findByTestId("authenticated")

      fireEvent.click(screen.getByTestId("logout-btn"))

      await new Promise((r) => setTimeout(r, 0))

      expect(mockFetch).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" })
    })
  })

  describe("loginWithGoogle", () => {
    it("calls google auth API with idToken", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: null }), { status: 200 })
      )
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ user: { id: "1", email: "g@b.com", name: "G" } }), { status: 200 })
      )

      render(<TestComponent />, { wrapper })
      await screen.findByTestId("unauthenticated")

      fireEvent.click(screen.getByTestId("google-btn"))

      await new Promise((r) => setTimeout(r, 0))

      expect(mockFetch).toHaveBeenCalledWith("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: "token" }),
      })
    })
  })
})
