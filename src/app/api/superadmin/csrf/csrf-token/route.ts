import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

export async function GET(req: Request) {
  try {
    const cookie = req.headers.get("cookie") || ""
    const res = await fetch(`${API_URL}/api/superadmin/csrf/csrf-token`, {
      headers: { cookie },
      cache: "no-store",
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) return NextResponse.json(data || { error: "Failed to get CSRF token" }, { status: res.status })
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: "Backend server not reachable" }, { status: 502 })
  }
}
