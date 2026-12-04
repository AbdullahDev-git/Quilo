import { NextResponse } from "next/server"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

async function proxy(req: Request, path: string[]) {
  const cookie = req.headers.get("cookie") || ""
  const url = new URL(req.url)
  const backendUrl = `${API_URL}/api/superadmin/support/${path.join("/")}${url.search}`

  const init: RequestInit = { headers: { cookie, "x-csrf-token": req.headers.get("x-csrf-token") || "" } }
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.method = req.method
    init.headers = { ...init.headers, "Content-Type": "application/json" }
    init.body = await req.text()
  }

  try {
    const res = await fetch(backendUrl, init)
    const data = await res.json().catch(() => null)
    return NextResponse.json(data ?? { error: "Bad response from backend" }, { status: res.status })
  } catch {
    return NextResponse.json({ error: "Support service unreachable" }, { status: 502 })
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxy(req, path)
}

export async function POST(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxy(req, path)
}

export async function PUT(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxy(req, path)
}

export async function DELETE(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxy(req, path)
}
