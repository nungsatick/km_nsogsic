import config from '@payload-config'
import { getPayload } from 'payload'
import { redeemInvite } from '@/lib/invites'

export async function POST(req: Request) {
  if (req.headers.get('origin') !== process.env.APP_URL) return Response.json({ error: 'คำขอไม่ถูกต้อง' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const ok = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max
  if (!b || !ok(b.token, 100) || !ok(b.username, 50) || !ok(b.password, 200))
    return Response.json({ error: 'กรอกข้อมูลไม่ครบ' }, { status: 400 })
  const r = await redeemInvite(await getPayload({ config }), b.token, b.username, b.password)
  return Response.json(r, { status: r.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } })
}
