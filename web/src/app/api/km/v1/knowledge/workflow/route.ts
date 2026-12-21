import { handle } from '@/lib/kmApi'
import { searchWorkflow } from '@/lib/kmWorkflowSearch'

export const GET = (req: Request) =>
  handle(req, 'mcp.workflow_search', async (ctx) => {
    const body = await searchWorkflow(ctx, new URL(req.url).searchParams)
    return { body, target: `${body.total} เรื่อง` }
  }, 'draft')
