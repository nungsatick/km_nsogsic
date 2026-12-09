import config from '@payload-config'
import { sql } from '@payloadcms/db-postgres'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as createRoute } from '../src/app/api/km/v1/drafts/route'
import { GET as readRoute } from '../src/app/api/km/v1/knowledge/[id]/route'
import { issueToken } from '../src/lib/apiTokens'
import { seed } from '../src/lib/seedData'
import { briefs, cleanRating, isInsider, myRating, recordView, saveRating, summary } from '../src/lib/stats'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const tok: Record<string, string> = {}
const run = randomBytes(3).toString('hex')
let n = Math.floor(Math.random() * 900_000)
const req = (who: string, body?: unknown) =>
  new Request('http://x/y', { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${tok[who]}`, ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) })
const exec = async (q: ReturnType<typeof sql>) => (await (payload.db as Any).drizzle.execute(q)).rows
const stage = (id: number, s: string) => payload.update({ collection: 'knowledge', id, user: u.admin, overrideAccess: false, data: { stage: s } as Any })
const load = async (id: number) => (await payload.findByID({ collection: 'knowledge', id, depth: 0 })) as Any

/** สร้างร่างผ่าน MCP ในชื่อ writer แล้วผ่านขั้นจนเผยแพร่ */
async function published() {
  const r = await createRoute(req('writer', {
    title: `สถิติทดสอบ ${run} ${++n}`, summary: 'สรุปสั้น ๆ', type: 'howto', category: 'data-catalog',
    markdown: '## ขั้นตอน\n\n1. ตรวจ\n2. แก้', sources: [{ ref: `GDC-${3000 + (n % 6000)}-${String(n).padStart(6, '0')}` }],
  }))
  const id = ((await r.json()) as Any).id as string
  const k = (await payload.find({ collection: 'knowledge', draft: true, where: { shortId: { equals: id } }, depth: 0 })).docs[0] as Any
  for (const s of ['in_review', 'approved', 'published']) await stage(k.id, s)
  return load(k.id)
}

beforeAll(async () => {
  process.env.KM_MCP_LEVELS = 'public,nso,center'
  payload = await getPayload({ config })
  await seed(payload)
  const unit = (await payload.find({ collection: 'units', where: { code: { equals: 'กจร' } } })).docs[0].id
  for (const [name, role, scope] of [['admin', 'km-admin', 'draft'], ['writer', 'contributor', 'draft'], ['r1', 'reader', 'read'], ['r2', 'reader', 'read'], ['r3', 'reader', 'read']] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `st-${name}-${run}`, keycloakId: randomBytes(8).toString('hex'), name, role, unit, active: true } as Any })
    u[name] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
    tok[name] = ((await issueToken(payload, u[name], 'ทดสอบ', 30, scope)) as Any).token
  }
})
afterAll(async () => {
  delete process.env.KM_MCP_LEVELS
  await payload?.destroy()
})

describe('ตรวจค่าคะแนน', () => {
  it('ดาวต้องเป็น 1–5 และ 1–2 ดาวต้องมีเหตุผล', () => {
    expect(cleanRating({ stars: 0 })).toHaveProperty('error')
    expect(cleanRating({ stars: 6 })).toHaveProperty('error')
    expect(cleanRating({ stars: 3.5 })).toHaveProperty('error')
    expect(cleanRating({ stars: 2 })).toHaveProperty('error')
    expect(cleanRating({ stars: 2, reason: 'bogus' })).toHaveProperty('error')
    expect(cleanRating({ stars: 2, reason: 'outdated', reused: true })).toMatchObject({ data: { stars: 2, reason: 'outdated', reused: false } })
  })
  it('ดาวสูงไม่เก็บเหตุผล เวลาที่ประหยัดต้องอยู่ในช่วง', () => {
    expect(cleanRating({ stars: 5, reason: 'wrong', reused: true, timeSavedHours: 2, reuseContext: '  งาน  ' })).toMatchObject({ data: { reason: null, reused: true, timeSavedHours: 2, reuseContext: 'งาน' } })
    expect(cleanRating({ stars: 5, reused: true, timeSavedHours: 5000 })).toHaveProperty('error')
    expect(cleanRating({ stars: 4, reused: false, timeSavedHours: 3 })).toMatchObject({ data: { timeSavedHours: null } })
  })
})

describe('คะแนนต่อเรื่อง', () => {
  it('เผยแพร่ครั้งแรกเป็นฉบับที่ 1 ผู้เขียนและผู้รับรองให้คะแนนไม่ได้', async () => {
    const k = await published()
    expect(k.edition).toBe(1)
    expect(isInsider(u.writer.id, k)).toBe(true)
    expect((await saveRating(payload, k, u.writer.id, { stars: 5 })).ok).toBe(false)
    expect((await saveRating(payload, k, u.admin.id, { stars: 5 })).ok).toBe(false)
  })

  it('คนละหนึ่งคะแนนต่อฉบับ แก้ได้ แสดงค่าเฉลี่ยเมื่อครบ 3 คน', async () => {
    const k = await published()
    expect((await saveRating(payload, k, u.r1.id, { stars: 5, reused: true, timeSavedHours: 2 })).ok).toBe(true)
    expect((await saveRating(payload, k, u.r2.id, { stars: 4 })).ok).toBe(true)
    let s = await summary(payload, k)
    expect(s).toMatchObject({ ratings: 2, avg: null, reused: 1, hoursSaved: 2 })
    await saveRating(payload, k, u.r1.id, { stars: 2, reason: 'incomplete' }) // แก้คะแนนเดิม ไม่เพิ่มแถว
    await saveRating(payload, k, u.r3.id, { stars: 3 })
    s = await summary(payload, k)
    expect(s.ratings).toBe(3)
    expect(s.avg).toBeCloseTo(3)
    expect(s.dist).toEqual([0, 1, 1, 1, 0])
    expect(s.reused).toBe(0)
    expect((await myRating(payload, k, u.r1.id))?.reason).toBe('incomplete')
    expect((await briefs(payload, [k.id])).get(k.id)).toMatchObject({ ratings: 3 })
    await expect(payload.create({ collection: 'ratings', user: u.r1, overrideAccess: false, data: { knowledge: k.id, user: u.r1.id, edition: 1, stars: 5 } as Any })).rejects.toThrow()
  })

  it('เปิดร่างแก้แล้วเผยแพร่ใหม่เป็นฉบับที่ 2 คะแนนฉบับใหม่แยกจากเดิม รอบทบทวนไม่เพิ่มฉบับ', async () => {
    const k = await published()
    await saveRating(payload, k, u.r1.id, { stars: 5 })
    for (const s of ['draft', 'in_review', 'approved', 'published']) await stage(k.id, s)
    const k2 = await load(k.id)
    expect(k2.edition).toBe(2)
    expect(await myRating(payload, k2, u.r1.id)).toBeNull()
    await saveRating(payload, k2, u.r1.id, { stars: 3 })
    const s = await summary(payload, k2)
    expect(s.ratings).toBe(2)
    expect(s.current.ratings).toBe(1)
    await stage(k.id, 'review_due')
    await stage(k.id, 'published')
    expect((await load(k.id)).edition).toBe(2)
  })
})

describe('สถิติการอ่าน', () => {
  it('นับครั้งแรก ไม่นับซ้ำใน 30 นาที ไม่นับผู้เขียน ผู้ไม่เข้าระบบนับทุกครั้ง', async () => {
    const k = await published()
    expect(await recordView(payload, k, u.r1.id, 'web')).toBe(true)
    expect(await recordView(payload, k, u.r1.id, 'web')).toBe(false)
    expect(await recordView(payload, k, u.writer.id, 'web')).toBe(false)
    expect(await recordView(payload, k, u.r2.id, 'mcp')).toBe(true)
    expect(await recordView(payload, k, null, 'web')).toBe(true)
    expect(await recordView(payload, k, null, 'web')).toBe(true)
    const s = await summary(payload, k)
    expect(s).toMatchObject({ views: 4, readers90: 2 })
    expect((await briefs(payload, [k.id])).get(k.id)?.views).toBe(4)
    const rows = await exec(sql`SELECT channel, views::int, readers::int FROM view_stats WHERE knowledge_id = ${k.id} ORDER BY channel`)
    expect(rows).toEqual([{ channel: 'mcp', views: 1, readers: 1 }, { channel: 'web', views: 3, readers: 1 }])
  })

  it('เปิดซ้ำหลัง 30 นาทีนับอีกครั้ง แต่ไม่นับเป็นผู้อ่านใหม่ของวัน', async () => {
    const k = await published()
    await recordView(payload, k, u.r1.id, 'web')
    await exec(sql`UPDATE view_events SET at = now() - interval '31 minutes' WHERE knowledge_id = ${k.id}`)
    expect(await recordView(payload, k, u.r1.id, 'web')).toBe(true)
    const [r] = await exec(sql`SELECT views::int, readers::int FROM view_stats WHERE knowledge_id = ${k.id}`)
    expect(r).toEqual({ views: 2, readers: 1 })
  })

  it('คำขอพร้อมกันของผู้อ่านคนเดียวกันนับครั้งเดียวแม้มาจากหลายช่องทาง', async () => {
    const k = await published()
    const counted = await Promise.all([
      ...Array.from({ length: 12 }, (_, i) => recordView(payload, k, u.r1.id, i % 2 ? 'web' : 'mcp')),
      recordView(payload, k, u.r2.id, 'web'),
      recordView(payload, k, null, 'web'),
      recordView(payload, k, null, 'web'),
    ])
    expect(counted.slice(0, 12).filter(Boolean)).toHaveLength(1)
    expect(counted.slice(12)).toEqual([true, true, true])
    const [events] = await exec(sql`SELECT count(*)::int AS n FROM view_events WHERE knowledge_id = ${k.id}`)
    expect(events.n).toBe(4)
    const [stats] = await exec(sql`SELECT sum(views)::int AS views, sum(readers)::int AS readers FROM view_stats WHERE knowledge_id = ${k.id}`)
    expect(stats).toEqual({ views: 4, readers: 2 })
  })

  it('MCP นับเมื่ออ่านตอนแรก ไม่นับตอนถัดไป', async () => {
    const k = await published()
    const res = await readRoute(req('r3'), { params: Promise.resolve({ id: k.shortId }) })
    expect(res.status).toBe(200)
    const [r] = await exec(sql`SELECT views::int FROM view_stats WHERE knowledge_id = ${k.id} AND channel = 'mcp'`)
    expect(r?.views).toBe(1)
  })

  it('ผู้อ่านทั่วไปเปิดดูตารางสถิติและคะแนนไม่ได้', async () => {
    await expect(payload.find({ collection: 'view_stats', user: u.r1, overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'ratings', user: u.r1, overrideAccess: false })).rejects.toThrow()
  })
})
