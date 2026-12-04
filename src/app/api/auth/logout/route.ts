import { proxyToBackend } from "@/lib/proxy"

export async function POST(req: Request) {
  const res = await proxyToBackend(req, "/api/auth/logout")
  // Clear session cookie on the client side too
  res.cookies.set("session", "", { maxAge: 0, path: "/" })
  return res
}