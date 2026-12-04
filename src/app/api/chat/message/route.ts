import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

// Public alias used by the embeddable widget script. Kept separate from
// /api/chat so both paths reach the same backend handler.
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const res = await fetch(`${API_URL}/api/chat/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: "Failed to process message" }, { status: 500 })
  }
}
