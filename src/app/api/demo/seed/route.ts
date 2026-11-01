import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

export async function POST(req: Request) {
  try {
    const cookie = req.headers.get("cookie") || ""
    const csrfToken = req.headers.get("x-csrf-token") || ""
    const res = await fetch(`${API_URL}/api/demo/seed`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie,
        "x-csrf-token": csrfToken,
      },
      cache: "no-store",
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      return NextResponse.json({ error: data?.error || "Failed to load sample data" }, { status: res.status })
    }
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: "Backend server not reachable" }, { status: 502 })
  }
}
