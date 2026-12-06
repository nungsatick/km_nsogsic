import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadDashboard, rangeDays, scopeFor } from '../src/lib/dashboard'
import { logSearch, normalizeQuery } from '../src/lib/searchLog'
import { recordView, saveRating } from '../src/lib/stats'
import { seed } from '../src/lib/seedData'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const run = randomBytes(3).toString('hex')
let unitA: number
let unitB: number
let cat: number
const stage = (id: number, s: string) => payload.update({ collection: 'knowledge', id, user: u.admin, overrideAccess: false, data: { stage: s } as Any })

async function published(owner: string, title: string) {
  const k = await payload.create({ collection: 'knowledge', user: u[owner], overrideAccess: false, data: { title, summary: 'สรุป', type: 'howto', category: cat, accessLevel: 'center' } as Any })
  for (const s of ['in_review', 'approved', 'published']) await stage(k.id, s)
  return (await payload.findByID({ collection: 'knowledge', id: k.id, depth: 0 })) as Any
}

beforeAll(async () => {
  payload = await getPayload({ config })
  await seed(payload)
  const unit = async (code: string) => (await payload.find({ collection: 'units', where: { code: { equals: code } } })).docs[0].id
  unitA = await unit('กจร')
  unitB = await unit('กมส')
  cat = (await payload.find({ collection: 'categories', where: { ownerUnit: { equals: unitA } }, limit: 1 })).docs[0].id as number
  for (const [name, role, un] of [['admin', 'km-admin', unitA], ['team', 'km-team', unitB], ['revA', 'reviewer', unitA], ['revB', 'reviewer', unitB], ['w1', 'contributor', unitA], ['w2', 'contributor', unitA], ['reader', 'reader', unitA], ['r2', 'reader', unitB], ['r3', 'reader', unitB]] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `db-${name.toLowerCase()}-${run}`, keycloakId: randomBytes(8).toString('hex'), name, role, unit: un, active: true } as Any })
    u[name] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
  }
})
afterAll(async () => {
  await payload?.destroy()
})

describe('ขอบเขตหน้าสถิติ', () => {
  it('ผู้อ่านดูไม่ได้ ผู้เขียนเห็นเรื่องตัวเอง ผู้ตรวจเห็นกลุ่มตัวเอง ทีม KM เห็นทั้งศูนย์', () => {
    expect(scopeFor(u.reader)).toBeNull()
    expect(scopeFor(null)).toBeNull()
    expect(scopeFor(u.w1)).toEqual({ kind: 'own', user: u.w1.id, category: undefined })
    expect(scopeFor(u.revA, unitB)).toEqual({ kind: 'units', units: [unitA], unit: undefined, category: undefined }) // ขอกลุ่มอื่นไม่ได้
    expect(scopeFor(u.team, unitA)).toEqual({ kind: 'all', unit: unitA, category: undefined })
    expect(scopeFor(u.admin)?.kind).toBe('all')
  })

  it('ช่วงเวลา: ปีงบประมาณเริ่ม 1 ต.ค. และช่วงก่อนหน้ายาวเท่ากัน', () => {
    const r = rangeDays('fy', new Date('2026-12-06T05:00:00Z'))
    expect(r.since).toBe('2026-10-01')
    expect(r.days).toBe(67)
    expect(rangeDays('fy', new Date('2027-03-01T05:00:00Z')).since).toBe('2026-10-01')
    expect(rangeDays('7', new Date('2026-12-06T05:00:00Z'))).toMatchObject({ since: '2026-11-30', prev: '2026-11-23', days: 7 })
  })
})

describe('ตัวเลขบนหน้าสถิติ', () => {
  it('ผู้เขียนเห็นเฉพาะยอดของเรื่องตัวเอง ทีม KM เห็นรวม', async () => {
    const a = await published('w1', `สถิติ A ${run}`)
    const b = await published('w2', `สถิติ B ${run}`)
    await recordView(payload, a, u.r2.id, 'web')
    await recordView(payload, a, u.r3.id, 'mcp')
    await recordView(payload, b, u.r2.id, 'web')
    for (const r of ['r2', 'r3', 'reader']) await saveRating(payload, a, u[r].id, { stars: 2, reason: 'outdated' })
    const own = await loadDashboard(payload, scopeFor(u.w1)!, '7', false)
    expect(own.kpi.live).toBe(1)
    expect(own.kpi.views).toBe(2)
    expect(own.usage.top.map((t) => t.title)).toEqual([a.title])
    expect(own.usage.daily.at(-1)).toMatchObject({ web: 1, mcp: 1 })
    expect(own.quality.improve).toMatchObject([{ title: a.title, ratings: 3, reason: 'outdated' }])
    expect(own.quality.dist).toEqual([0, 3, 0, 0, 0])
    expect(own.kpi.avg).toBeCloseTo(2)
    expect(own.gaps.search).toBeNull()
    const all = await loadDashboard(payload, scopeFor(u.team)!, '30', true)
    expect(all.kpi.views).toBeGreaterThanOrEqual(3)
    expect(all.kpi.live).toBeGreaterThan(own.kpi.live) // ฐานทดสอบมีเรื่องสะสมจากรอบก่อน จึงไม่เช็ก 10 อันดับ
    const other = await loadDashboard(payload, scopeFor(u.revB)!, '30', false)
    expect(other.usage.top.map((t) => t.title)).not.toContain(a.title)
  })

  it('เวลารอตรวจและเรื่องที่ค้าง นับจากประวัติฉบับ', async () => {
    const k = await payload.create({ collection: 'knowledge', user: u.w1, overrideAccess: false, data: { title: `รอตรวจ ${run}`, summary: 'สรุป', type: 'howto', category: cat } as Any })
    await stage(k.id, 'in_review')
    const db = (payload.db as Any).drizzle
    const { sql } = await import('@payloadcms/db-postgres')
    await db.execute(sql`UPDATE _knowledge_v SET created_at = now() - interval '10 days' WHERE parent_id = ${k.id}`)
    const d = await loadDashboard(payload, scopeFor(u.w1)!, '30', false)
    expect(d.production.stuck.find((s) => s.id === k.id)?.days).toBeGreaterThan(9)
    expect(d.production.waitCount).toBeGreaterThanOrEqual(1) // เรื่อง A ของ w1 ผ่านการตรวจแล้ว
  })
})

describe('คำค้น', () => {
  it('เก็บแบบไม่ระบุผู้ค้น แสดงเฉพาะคำที่ค้นตั้งแต่ 2 ครั้ง', async () => {
    expect(normalizeQuery('  DNS   Server ')).toBe('dns server')
    const word = `ไม่มีเรื่องนี้${run}`
    await logSearch(payload, word, 0, 'web')
    await logSearch(payload, `${word.toUpperCase()} `, 0, 'mcp')
    await logSearch(payload, `ครั้งเดียว${run}`, 0, 'web')
    await logSearch(payload, '   ', 0, 'web')
    const d = await loadDashboard(payload, scopeFor(u.team)!, '7', true)
    expect(d.gaps.search?.noResults.map((x) => x.query)).toContain(word)
    expect(d.gaps.search?.noResults.map((x) => x.query)).not.toContain(`ครั้งเดียว${run}`)
    await expect(payload.find({ collection: 'search_logs', user: u.w1, overrideAccess: false })).rejects.toThrow()
  })
})
