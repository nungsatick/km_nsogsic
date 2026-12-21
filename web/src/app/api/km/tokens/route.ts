import { CONTINUOUS, issueToken } from '@/lib/apiTokens'
import { reply, withTokenOwner } from './request'

export function POST(req: Request) {
  return withTokenOwner(req, async (payload, user) => {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? ''))
      return reply({ error: 'รูปแบบคำขอไม่ถูกต้อง' }, 415)
    const body = await req.json().catch(() => null)
    if (typeof body?.name !== 'string' || (body.scope !== 'read' && body.scope !== 'draft'))
      return reply({ error: 'กรอกข้อมูลโทเคนให้ครบ' }, 400)
    const days = body.days
    if (typeof days !== 'number' && days !== CONTINUOUS)
      return reply({ error: 'เลือกอายุโทเคน' }, 400)

    const result = await issueToken(payload, user, body.name, days, body.scope)
    return result.ok ? reply({ token: result.token }, 201) : reply({ error: result.error }, 400)
  })
}
