"use client"

import { getCsrfToken } from "./csrf"

export async function fetchWithCsrf(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getCsrfToken()
  const headers = new Headers(init.headers)
  
  if (token && !headers.has("x-csrf-token")) {
    headers.set("x-csrf-token", token)
  }

  return fetch(input, {
    ...init,
    headers,
    credentials: "include",
  })
}