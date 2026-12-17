import { handle, jsonBody } from '@/lib/kmApi'
import { addDraftImage, DRAFT_IMAGE_BODY_BYTES } from '@/lib/kmDrafts'

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(req, 'mcp.image', async (ctx) => {
    const body = await addDraftImage(ctx, (await params).id, await jsonBody(req, DRAFT_IMAGE_BODY_BYTES))
    const files = 'images' in body ? body.images : [body.image]
    return { body, target: `${body.id} media:${files.map((file) => file.id).join(',')}` }
  }, 'draft')
