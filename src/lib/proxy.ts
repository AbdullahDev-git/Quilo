import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

export async function proxyToBackend(
  req: Request,
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<NextResponse> {
  const method = options.method || req.method
  const cookie = req.headers.get("cookie") || ""
  const csrf = req.headers.get("x-csrf-token") || ""
  const headers: Record<string, string> = { cookie }
  if (csrf) headers["x-csrf-token"] = csrf

  let body: string | undefined
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json"
    body = JSON.stringify(options.body)
  } else if (method !== "GET" && method !== "HEAD") {
    try {
      const parsed = await req.json()
      headers["Content-Type"] = "application/json"
      body = JSON.stringify(parsed)
    } catch {
      // no body
    }
  }

  try {
    const res = await fetch(`${API_URL}${path}`, { method, headers, body })
    const text = await res.text()
    let data: unknown
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = { error: text || "Upstream error" }
    }

    const response = NextResponse.json(data, { status: res.status })
    const setCookie = res.headers.get("set-cookie")
    if (setCookie) response.headers.set("set-cookie", setCookie)
    return response
  } catch {
    return NextResponse.json({ error: "Backend server not reachable" }, { status: 502 })
  }
}