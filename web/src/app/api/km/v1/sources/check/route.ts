import { handle, jsonBody } from '@/lib/kmApi'
import { checkSources } from '@/lib/kmDrafts'

export const POST = (req: Request) =>
  handle(req, 'mcp.sources', async (ctx) => {
    const body = await checkSources(ctx, await jsonBody(req))
    return { body, target: `ใหม่ ${body.new.length} มีแล้ว ${body.recorded.length}` }
  }, 'draft')
