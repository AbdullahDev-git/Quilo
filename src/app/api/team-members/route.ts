import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

export async function GET(req: Request) {
  try {
    const cookie = req.headers.get("cookie") || ""
    const res = await fetch(`${API_URL}/api/team-members`, { headers: { cookie, "x-csrf-token": req.headers.get("x-csrf-token") || "" } })
    if (!res.ok) return NextResponse.json({ error: "Failed to fetch team members" }, { status: res.status })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: "Failed to fetch team members" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const cookie = req.headers.get("cookie") || ""
    const body = await req.json()
    const res = await fetch(`${API_URL}/api/team-members`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie, "x-csrf-token": req.headers.get("x-csrf-token") || "" },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) return NextResponse.json(data, { status: res.status })
    return NextResponse.json(data, { status: 201 })
  } catch {
    return NextResponse.json({ error: "Failed to invite team member" }, { status: 500 })
  }
}