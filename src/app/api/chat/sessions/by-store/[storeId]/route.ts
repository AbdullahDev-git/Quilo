import { proxyToBackend } from "@/lib/proxy"

export async function GET(
  req: Request,
  { params }: { params: Promise<{ storeId: string }> }
) {
  const { storeId } = await params
  return proxyToBackend(req, `/api/chat/sessions/${storeId}`)
}
