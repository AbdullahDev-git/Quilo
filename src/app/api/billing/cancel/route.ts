import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

export async function POST(req: Request) {
  try {
    const cookie = req.headers.get("cookie") || ""
    const body = await req.json()
    const res = await fetch(`${API_URL}/api/billing/cancel-subscription`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie, "x-csrf-token": req.headers.get("x-csrf-token") || "" },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) return NextResponse.json(data, { status: res.status })
    return NextResponse.json(data, { status: 200 })
  } catch {
    return NextResponse.json({ error: "Failed to cancel subscription" }, { status: 500 })
  }
}