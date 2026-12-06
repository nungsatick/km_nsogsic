import { handle, jsonBody } from '@/lib/kmApi'
import { createDraft, listDrafts } from '@/lib/kmDrafts'

export const GET = (req: Request) =>
  handle(req, 'mcp.drafts', async (ctx) => {
    const body = await listDrafts(ctx, new URL(req.url).searchParams)
    return { body, target: `${body.items.length} รายการ` }
  }, 'draft')

export const POST = (req: Request) =>
  handle(req, 'mcp.create', async (ctx) => {
    const body = await createDraft(ctx, await jsonBody(req))
    return { body, target: `${body.id} ${body.sources.map((s) => s.ref.slice(0, 20)).join(' ')}` }
  }, 'draft')
