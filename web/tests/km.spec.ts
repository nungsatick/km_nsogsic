import config from '@payload-config'
import { randomBytes } from 'crypto'
import { format } from 'date-fns'
import { th } from 'date-fns/locale/th'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TYPES } from '../src/lib/options'
import { parseQuery } from '../src/lib/search'
import { seed } from '../src/lib/seedData'
import { loadSynonyms } from '../src/lib/synonyms'
import { buildTemplate, freshIds } from '../src/lib/templates'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const run = randomBytes(4).toString('hex')
const made: number[] = []

beforeAll(async () => {
  payload = await getPayload({ config })
  await seed(payload)
  for (const role of ['reader', 'contributor', 'reviewer', 'km-team', 'km-admin'] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `${role}-${run}`, keycloakId: `${role}-${run}`, name: role, role, active: true } as Any })
    u[role] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
  }
})
afterAll(async () => {
  for (const id of made) await payload.delete({ collection: 'synonyms', id }).catch(() => null)
  await payload?.destroy()
})
const syn = async (who: string, data: Any) => {
  const d = (await payload.create({ collection: 'synonyms', user: u[who], overrideAccess: false, data })) as Any
  made.push(d.id)
  return d
}
const words = async (q: string) => {
  await loadSynonyms(payload)
  return parseQuery(q).flat()
}

describe('คำพ้อง', () => {
  it('ทีม KM เพิ่ม แก้ ปิด และลบ มีผลกับการค้นหา', async () => {
    const [a, b, c] = ['กก', 'ขข', 'คค'].map((x) => `${x}${run}`)
    const g = await syn('km-team', { terms: [` ${a} `, b.toUpperCase(), b], active: true })
    expect(g.terms).toEqual([a, b])
    expect(await words(a)).toEqual([a, b])
    await payload.update({ collection: 'synonyms', id: g.id, user: u['km-team'], overrideAccess: false, data: { terms: [a, c] } })
    expect(await words(a)).toEqual([a, c])
    await payload.update({ collection: 'synonyms', id: g.id, user: u['km-team'], overrideAccess: false, data: { active: false } })
    expect(await words(a)).toEqual([a])
    await payload.update({ collection: 'synonyms', id: g.id, user: u['km-team'], overrideAccess: false, data: { active: true } })
    await expect(payload.delete({ collection: 'synonyms', id: g.id, user: u['km-team'], overrideAccess: false })).rejects.toThrow()
    await payload.delete({ collection: 'synonyms', id: g.id })
    expect(await words(a)).toEqual([a])
  })
  it.each([[['คำเดียว']], [['ซ้ำกัน', ' ซ้ำกัน']], [['สั้น', 'กข']], [['ยาว'.repeat(40), 'ปกติ']]])('ปฏิเสธ %j', async (terms) => {
    await expect(syn('km-team', { terms })).rejects.toThrow()
  })
  it('คำเดียวกันอยู่สองกลุ่มไม่ได้', async () => {
    await syn('km-team', { terms: [`หนึ่ง${run}`, `สอง${run}`] })
    await expect(syn('km-team', { terms: [`สอง${run}`, `สาม${run}`] })).rejects.toThrow('แล้ว')
  })
  it('อักขระพิเศษไม่ทำให้การค้นหาล้ม', async () => {
    await syn('km-team', { terms: [`c++(${run}`, `[a-z]*${run}`] })
    expect((await words(`c++(${run}`)).length).toBeGreaterThan(0)
  })
  it.each(['reader', 'contributor', 'reviewer'])('%s แก้ไม่ได้', async (who) => {
    await expect(syn(who, { terms: [`x${run}${who}`, `y${run}${who}`] })).rejects.toThrow()
  })
})

describe('แม่แบบในฐานข้อมูล', () => {
  const get = async (type: string) => (await payload.find({ collection: 'templates', where: { type: { equals: type } }, depth: 0 })).docs[0] as Any
  it('มีครบทุกประเภท', async () => {
    for (const t of TYPES) expect(await get(t.value), t.value).toBeTruthy()
  })
  it('ทีม KM แก้ได้และมีประวัติ ประเภทเปลี่ยนไม่ได้', async () => {
    const t = await get('faq')
    const body = buildTemplate('howto')
    await payload.update({ collection: 'templates', id: t.id, user: u['km-team'], overrideAccess: false, data: { body, type: 'sop' } as Any })
    const now = await get('faq')
    expect(now.body).toEqual(body)
    expect((await payload.findVersions({ collection: 'templates', where: { parent: { equals: t.id } } })).totalDocs).toBeGreaterThan(0)
    await payload.update({ collection: 'templates', id: t.id, data: { body: t.body } })
  })
  it('seed ซ้ำไม่เขียนทับที่แก้แล้ว', async () => {
    const t = await get('cop')
    await payload.update({ collection: 'templates', id: t.id, data: { name: `แก้แล้ว ${run}` } })
    await seed(payload)
    expect((await get('cop')).name).toBe(`แก้แล้ว ${run}`)
    await payload.update({ collection: 'templates', id: t.id, data: { name: t.name } })
  })
  it.each(['reader', 'contributor', 'reviewer'])('%s แก้ไม่ได้', async (who) => {
    const t = await get('faq')
    await expect(payload.update({ collection: 'templates', id: t.id, user: u[who], overrideAccess: false, data: { name: 'x' } })).rejects.toThrow()
  })
  it('ผู้เขียนอ่านได้ ผู้ไม่ login อ่านไม่ได้', async () => {
    expect((await payload.find({ collection: 'templates', user: u.contributor, overrideAccess: false })).totalDocs).toBe(TYPES.length)
    await expect(payload.find({ collection: 'templates', overrideAccess: false })).rejects.toThrow()
  })
  it('วางแต่ละครั้งได้รหัสบล็อกใหม่ เนื้อหาเดิม', () => {
    const a = buildTemplate('data-recipe')
    const b = freshIds(a)
    const ids = (x: Any) => x.root.children.filter((n: Any) => n.type === 'block').map((n: Any) => n.fields.id)
    expect(ids(a).length).toBeGreaterThan(1)
    expect(ids(b).some((i: string) => ids(a).includes(i))).toBe(false)
    expect(new Set(ids(b)).size).toBe(ids(b).length)
  })
})

describe('วันที่ พ.ศ. ในหลังบ้าน', () => {
  it.each([['2026-12-02T10:05:00', '2 ธ.ค. 2569 10:05'], ['2027-01-01T00:00:00', '1 ม.ค. 2570 00:00'], ['2028-02-29T23:59:00', '29 ก.พ. 2571 23:59']])('%s', (d, want) => {
    expect(format(new Date(d), 'd MMM yo HH:mm', { locale: th })).toBe(want)
  })
  it('ลำดับอื่นไม่เปลี่ยน', () => {
    expect(format(new Date('2026-12-02'), 'do', { locale: th })).toBe('2')
  })
})
