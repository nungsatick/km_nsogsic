import { handle, jsonBody } from '@/lib/kmApi'
import { replaceDraft } from '@/lib/kmDrafts'

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(req, 'mcp.replace', async (ctx) => {
    const body = await replaceDraft(ctx, (await params).id, await jsonBody(req))
    return { body, target: `${body.id} แทน ${body.counts.join(',')} แห่ง`.slice(0, 500) }
  }, 'draft')
