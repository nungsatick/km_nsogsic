import { handle } from '@/lib/kmApi'
import { readDraft } from '@/lib/kmDrafts'

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(req, 'mcp.draft', async (ctx) => {
    const body = await readDraft(ctx, (await params).id, new URL(req.url).searchParams.get('cursor'))
    return { body, target: `${body.id} ตอน ${body.part}/${body.parts}` }
  }, 'draft')
