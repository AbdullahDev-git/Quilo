"use client"

import * as React from "react"

interface User {
  id: string
  email: string
  name: string
}

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<{ error?: string }>
  loginSuperadmin: (
    email: string,
    password: string
  ) => Promise<{ error?: string; requires2fa?: boolean }>
  register: (name: string, email: string, password: string) => Promise<{ error?: string }>
  loginWithGoogle: (idToken: string) => Promise<{ error?: string }>
  logout: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => ({}),
  loginSuperadmin: async () => ({}),
  register: async () => ({}),
  loginWithGoogle: async () => ({}),
  logout: async () => {},
})

export function useAuth() {
  return React.useContext(AuthContext)
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.user) setUser(data.user)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const login = async (email: string, password: string) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (!res.ok) return { error: data.error || "Login failed" }
    setUser(data.user)
    return {}
  }

  const loginSuperadmin = async (email: string, password: string) => {
    // Fully separate endpoint: own admins table, own superadmin_session cookie.
    // Does not touch the merchant session/user state.
    try {
      const res = await fetch("/api/superadmin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()
      if (!res.ok) return { error: data.error || "Superadmin login failed" }
      if (data.requires2fa) return { requires2fa: true }
      return {}
    } catch {
      return { error: "Could not reach the server. Please try again." }
    }
  }

  const loginWithGoogle = async (idToken: string) => {
    const res = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    })
    const data = await res.json()
    if (!res.ok) return { error: data.error || "Google login failed" }
    setUser(data.user)
    return {}
  }

  const register = async (name: string, email: string, password: string) => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
        signal: AbortSignal.timeout(20000),
      })
      const data = await res.json()
      if (!res.ok) return { error: data.error || "Registration failed" }
      setUser(data.user)
      return {}
    } catch (err) {
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
        return { error: "Account creation is taking longer than expected. Please try again." }
      }
      return { error: "Could not reach the server. Please try again." }
    }
  }

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, loginSuperadmin, register, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  )
}
