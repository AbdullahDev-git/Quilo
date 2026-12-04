import { NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/proxy"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"

export async function GET() {
  return NextResponse.redirect(`${API_URL}/api/auth/google`)
}

export async function POST(req: Request) {
  return proxyToBackend(req, "/api/auth/google")
}