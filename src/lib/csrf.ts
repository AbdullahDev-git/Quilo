"use client"

import * as React from "react"

let csrfToken: string | null = null
let csrfPromise: Promise<string | null> | null = null

export async function fetchCsrfToken(): Promise<string | null> {
  if (csrfToken) return csrfToken
  if (csrfPromise) return csrfPromise

  csrfPromise = (async () => {
    try {
      const res = await fetch("/api/csrf/csrf-token", { credentials: "include" })
      if (res.ok) {
        const data = await res.json()
        csrfToken = data.csrfToken
        return csrfToken
      }
    } catch {
      // Ignore errors, return null
    }
    return null
  })()

  return csrfPromise
}

export function getCsrfToken(): string | null {
  return csrfToken
}

export function clearCsrfToken(): void {
  csrfToken = null
  csrfPromise = null
}

export function withCsrfToken(headers: HeadersInit = {}): HeadersInit {
  const token = getCsrfToken()
  if (!token) return headers

  const h = new Headers(headers)
  h.set("x-csrf-token", token)
  return h
}

export function useCsrfToken() {
  const [token, setToken] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    fetchCsrfToken().then((t) => {
      setToken(t)
      setLoading(false)
    })
  }, [])

  return { token, loading, refresh: fetchCsrfToken }
}