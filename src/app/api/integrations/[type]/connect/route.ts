import { proxyToBackend } from "@/lib/proxy"

export async function POST(
  req: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  const { type } = await params
  return proxyToBackend(req, `/api/integrations/${type}/connect`)
}
