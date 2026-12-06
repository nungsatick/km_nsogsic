import { apiSearch, handle } from '@/lib/kmApi'

export const GET = (req: Request) =>
  handle(req, 'mcp.search', async (ctx) => {
    const body = await apiSearch(ctx, new URL(req.url).searchParams)
    return { body, target: `${body.items.length} รายการ` }
  })
