import { apiRead, handle } from '@/lib/kmApi'

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(req, 'mcp.read', async (ctx) => {
    const body = await apiRead(ctx, (await params).id, new URL(req.url).searchParams.get('cursor'))
    return { body, target: `${body.id} ตอน ${body.part}/${body.parts}` }
  })
