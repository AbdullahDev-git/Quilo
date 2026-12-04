import { proxyToBackend } from "@/lib/proxy"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/api/stores/${encodeURIComponent(id)}/connect`, { method: "POST" })
}
