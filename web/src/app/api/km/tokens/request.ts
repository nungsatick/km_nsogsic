import type { Payload } from 'payload'
import { getContext } from '@/lib/data'
import type { User } from '@/payload-types'

export const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function withTokenOwner(req: Request, handle: (payload: Payload, user: User) => Promise<Response>) {
  if (req.headers.get('origin') !== process.env.APP_URL) return reply({ error: 'คำขอไม่ถูกต้อง' }, 403)
  const { payload, user } = await getContext()
  if (!user) return reply({ error: 'เข้าสู่ระบบใหม่แล้วลองอีกครั้ง' }, 401)
  const owner = await payload.findByID({ collection: 'users', id: user.id, depth: 0, disableErrors: true })
  if (!owner?.active) return reply({ error: 'เข้าสู่ระบบใหม่แล้วลองอีกครั้ง' }, 401)
  return handle(payload, owner)
}
