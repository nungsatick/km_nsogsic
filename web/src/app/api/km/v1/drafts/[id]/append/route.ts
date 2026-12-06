import { handle, jsonBody } from '@/lib/kmApi'
import { appendDraft } from '@/lib/kmDrafts'

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(req, 'mcp.append', async (ctx) => {
    const body = await appendDraft(ctx, (await params).id, await jsonBody(req))
    return { body, target: `${body.id} ${body.sources.map((s) => s.ref.slice(0, 20)).join(' ')}`.slice(0, 500) }
  }, 'draft')
