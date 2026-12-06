import { cookies } from 'next/headers'
import { getContext, liveByShortId } from '@/lib/data'
import { recordView, SAME_VIEW_MINUTES } from '@/lib/stats'

/** หน้าความรู้เรียกเมื่อเปิดอ่านในเบราว์เซอร์ (บอตที่ไม่รัน JavaScript จึงไม่ถูกนับ)
 *  ผู้ที่ไม่ได้เข้าสู่ระบบกันนับซ้ำด้วยคุกกี้ของเรื่องนั้น 30 นาที ไม่มีรหัสระบุตัว */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id
  const site = process.env.APP_URL && new URL(process.env.APP_URL).origin
  const origin = req.headers.get('origin')
  if (origin && site && origin !== site) return new Response(null, { status: 403 })
  const { payload, user } = await getContext()
  const k = await liveByShortId(payload, user, id)
  if (!k) return new Response(null, { status: 404 })
  const jar = await cookies()
  const mark = `kmv_${k.shortId}`
  if (!user && jar.get(mark)) return new Response(null, { status: 204 })
  await recordView(payload, k, user ? Number(user.id) : null, 'web')
  if (!user) jar.set(mark, '1', { maxAge: SAME_VIEW_MINUTES * 60, path: `/k/${k.shortId}`, httpOnly: true, sameSite: 'lax' })
  return new Response(null, { status: 204 })
}
