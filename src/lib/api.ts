"use client"

import { clearCsrfToken, fetchCsrfToken, type CsrfScope } from "./csrf"

async function fetchWithScope(input: RequestInfo | URL, init: RequestInit, scope: CsrfScope): Promise<Response> {
  const token = (await fetchCsrfToken(scope)) ?? undefined
  const headers = new Headers(init.headers)
  if (token && !headers.has("x-csrf-token")) headers.set("x-csrf-token", token)

  let res = await fetch(input, { ...init, headers, credentials: "include" })

  // Expired/rotated server-side token: refresh once and replay the request
  if (res.status === 403) {
    const method = (init.method || "GET").toUpperCase()
    if (method !== "GET" && method !== "HEAD") {
      const body = init.body
      if (typeof body === "string") {
        clearCsrfToken(scope)
        const fresh = await fetchCsrfToken(scope)
        if (fresh) {
          const retryHeaders = new Headers(init.headers)
          retryHeaders.set("x-csrf-token", fresh)
          res = await fetch(input, { ...init, headers: retryHeaders, credentials: "include" })
        }
      }
    }
  }

  return res
}

export async function fetchWithCsrf(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  return fetchWithScope(input, init, "user")
}

export async function fetchWithSuperadminCsrf(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  return fetchWithScope(input, init, "superadmin")
}
