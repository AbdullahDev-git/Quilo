"use client"

import * as React from "react"

export type CsrfScope = "user" | "superadmin"

const TOKEN_URLS: Record<CsrfScope, string> = {
  user: "/api/csrf/csrf-token",
  superadmin: "/api/superadmin/csrf/csrf-token",
}

const csrfTokens: Record<CsrfScope, string | null> = { user: null, superadmin: null }
const csrfPromises: Record<CsrfScope, Promise<string | null> | null> = { user: null, superadmin: null }

export async function fetchCsrfToken(scope: CsrfScope = "user"): Promise<string | null> {
  if (csrfTokens[scope]) return csrfTokens[scope]
  if (csrfPromises[scope]) return csrfPromises[scope]

  csrfPromises[scope] = (async () => {
    try {
      const res = await fetch(TOKEN_URLS[scope], { credentials: "include" })
      if (res.ok) {
        const data = await res.json()
        csrfTokens[scope] = data.csrfToken ?? null
        return csrfTokens[scope]
      }
    } catch {
      // Ignore errors, return null
    } finally {
      csrfPromises[scope] = null
    }
    return null
  })()

  return csrfPromises[scope]
}

export function getCsrfToken(scope: CsrfScope = "user"): string | null {
  return csrfTokens[scope]
}

export function clearCsrfToken(scope: CsrfScope = "user"): void {
  csrfTokens[scope] = null
  csrfPromises[scope] = null
}

export function withCsrfToken(headers: HeadersInit = {}, scope: CsrfScope = "user"): HeadersInit {
  const token = getCsrfToken(scope)
  if (!token) return headers

  const h = new Headers(headers)
  h.set("x-csrf-token", token)
  return h
}

export function useCsrfToken(scope: CsrfScope = "user") {
  const [token, setToken] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    fetchCsrfToken(scope).then((t) => {
      setToken(t)
      setLoading(false)
    })
  }, [scope])

  return { token, loading, refresh: () => fetchCsrfToken(scope) }
}
