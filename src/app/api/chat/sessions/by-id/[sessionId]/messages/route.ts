import { proxyToBackend } from "@/lib/proxy"

export async function GET(
  req: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params
  return proxyToBackend(req, `/api/chat/sessions/${sessionId}/messages`)
}
