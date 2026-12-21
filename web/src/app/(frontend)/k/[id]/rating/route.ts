import { getContext, liveByShortId } from '@/lib/data'
import { isInsider, saveRating } from '@/lib/stats'

const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const text = (value: unknown) => typeof value === 'string' ? value : null

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const site = process.env.APP_URL && new URL(process.env.APP_URL).origin
  if (!site || req.headers.get('origin') !== site) return reply({ error: 'คำขอไม่ถูกต้อง' }, 403)
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? ''))
    return reply({ error: 'รูปแบบคำขอไม่ถูกต้อง' }, 415)

  const { payload, user } = await getContext()
  if (!user) return reply({ error: 'เข้าสู่ระบบก่อนจึงให้คะแนนได้' }, 401)
  const body = await req.json().catch(() => null)
  if (typeof body?.stars !== 'number' || (body.reused != null && typeof body.reused !== 'boolean')
    || (body.timeSavedHours != null && typeof body.timeSavedHours !== 'number'))
    return reply({ error: 'ข้อมูลคะแนนไม่ถูกต้อง' }, 400)

  const k = await liveByShortId(payload, user, (await params).id)
  if (!k) return reply({ error: 'ไม่พบความรู้นี้ หรือคุณไม่มีสิทธิ์อ่าน' }, 404)
  if (k.stage === 'archived') return reply({ error: 'ความรู้นี้เลิกใช้แล้ว ให้คะแนนไม่ได้' }, 403)
  const userId = Number(user.id)
  if (isInsider(userId, k)) return reply({ error: 'ให้คะแนนเรื่องที่ตัวเองเขียนหรือรับรองไม่ได้' }, 403)

  try {
    const result = await saveRating(payload, k, userId, {
      stars: body.stars,
      reason: text(body.reason),
      note: text(body.note),
      reused: body.reused,
      reuseContext: text(body.reuseContext),
      timeSavedHours: body.timeSavedHours,
    })
    return result.ok ? reply({ ok: true }) : reply({ error: result.error }, 400)
  } catch (err) {
    payload.logger.error({ err, msg: `Could not save rating for knowledge ${k.id}` })
    return reply({ error: 'บันทึกคะแนนไม่สำเร็จ กรุณาลองอีกครั้ง' }, 500)
  }
}
