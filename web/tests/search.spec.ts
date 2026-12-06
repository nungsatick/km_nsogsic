import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { searchKnowledge } from '../src/lib/data'
import { parseQuery, reindex, searchIds, snippet } from '../src/lib/search'
import { seed } from '../src/lib/seedData'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const id: Record<string, number> = {}
const run = randomBytes(4).toString('hex')
const name = process.env.OPENSEARCH_INDEX!
let cat: number, catB: number

const body = (...lines: string[]) => ({
  root: {
    type: 'root', direction: 'ltr', format: '', indent: 0, version: 1,
    children: lines.map((text) => ({
      type: 'paragraph', direction: 'ltr', format: '', indent: 0, version: 1, textFormat: 0,
      children: [{ type: 'text', text, detail: 0, format: 0, mode: 'normal', style: '', version: 1 }],
    })),
  },
})
const refresh = () => fetch(`${process.env.OPENSEARCH_URL}/${name}/_refresh`, { method: 'POST' })
const update = (who: string, k: number, data: Any) =>
  payload.update({ collection: 'knowledge', id: k, user: u[who], overrideAccess: false, data }) as Promise<Any>
const make = async (data: Any, publish = true) => {
  const k = await payload.create({
    collection: 'knowledge', user: u.writer, overrideAccess: false,
    data: { summary: `สรุป ${run}`, type: 'sop', category: cat, accessLevel: 'public', ...data } as Any,
  })
  if (publish) await live(k.id)
  return k.id
}
const live = async (k: number) => {
  await update('writer', k, { stage: 'in_review' })
  await update('reviewer', k, { stage: 'approved' })
  await update('km', k, { stage: 'published' })
}
const find = async (q: string, who: string | null = null, where: Any[] = [], page = 1, limit = 200) => {
  await refresh()
  return searchKnowledge({ payload, user: who ? u[who] : null }, q, where, page, limit)
}
const ids = async (q: string, who: string | null = null) => (await find(q, who)).docs.map((d) => d.id)

beforeAll(async () => {
  if (!/test/.test(name)) throw new Error('ต้องใช้ index ทดสอบเท่านั้น')
  payload = await getPayload({ config })
  await seed(payload)
  await reindex(payload)
  const unit = async (code: string) => (await payload.find({ collection: 'units', where: { code: { equals: code } } })).docs[0].id
  const A = await unit('กจร')
  const B = await unit('กมส')
  cat = (await payload.find({ collection: 'categories', where: { slug: { equals: 'data-catalog' } } })).docs[0].id
  catB = (await payload.find({ collection: 'categories', where: { slug: { equals: 'stat-exchange' } } })).docs[0].id
  const mk = async (n: string, role: string, unitId?: number) => {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `${n}-${run}`, keycloakId: `${n}-${run}`, name: n, role, unit: unitId, active: true } as Any })
    u[n] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
  }
  await mk('writer', 'contributor', A)
  await mk('reviewer', 'reviewer', A)
  await mk('km', 'km-team', A)
  await mk('mate', 'reader', A)
  await mk('other', 'reader', B)
  await mk('outsider', 'reader')

  id.import = await make({ title: `คู่มือการนำเข้าชุดข้อมูลสู่บัญชีข้อมูลภาครัฐ ${run}`, tags: ['ฮาร์เวสต์'] })
  id.census = await make({ title: `บทเรียนสำมะโนประชากรและเคหะ ปี ๒๕๖๘ ${run}`, body: body('การลงพื้นที่เก็บรวบรวมข้อมูล', 'ปัญหาที่พบคือสัญญาณอินเทอร์เน็ตไม่เสถียรในพื้นที่สูง') })
  id.meta = await make({ title: `มาตรฐาน Metadata ของ SDMX ${run}` })
  for (const l of ['public', 'nso', 'center', 'restricted']) id[l] = await make({ title: `ชั้นความลับ${l} ทับทิมกรอบ ${run}`, accessLevel: l })
  id.draft = await make({ title: `ทับทิมกรอบฉบับร่าง ${run}` }, false)
})
afterAll(async () => {
  await payload?.destroy()
})

describe('ค้นภาษาไทย', () => {
  it.each([
    ['นำเข้า', 'import'], ['การนำเข้า', 'import'], ['ชุดข้อมูล', 'import'], ['ภาครัฐ', 'import'], ['นำเข้าชุดข้อมูล ภาครัฐ', 'import'],
    ['ฮาร์เวสต์', 'import'], ['ประชากร', 'census'], ['สำมะโนประชากร', 'census'], ['2568', 'census'], ['๒๕๖๘', 'census'],
    ['อินเทอร์เน็ต', 'census'], ['พื้นที่สูง', 'census'], ['sdmx', 'meta'], ['SDMX', 'meta'],
  ])('คำว่า %s พบเรื่อง %s', async (q, k) => {
    expect(await ids(`${q} ${run}`)).toContain(id[k])
  })
  it.each([['CKAN', 'import'], ['data catalog', 'import'], ['เมทาดาตา', 'meta'], ['census', 'census']])('คำพ้อง %s พบเรื่อง %s', async (q, k) => {
    const r = await ids(`${q} ${run}`)
    expect(r).toContain(id[k])
    expect(r).toHaveLength(1)
  })
  it('สระอำแบบแยก เเ ซ้อน และอักขระซ่อน', async () => {
    expect(await ids(`นําเข้า ${run}`)).toContain(id.import)
    expect(await ids(`นำ​เข้า ${run}`)).toContain(id.import)
  })
  it('ทุกคำต้องพบ', async () => {
    expect(await ids(`นำเข้า อินเทอร์เน็ต ${run}`)).toEqual([])
  })
  it('สะกดผิดได้ผลใกล้เคียง', async () => {
    const r = await find('สำมะโนประชากอนและเคหะ')
    expect(r.mode).toBe('near')
    expect(r.docs.map((d) => d.id)).toContain(id.census)
  })
  it('ชื่อเรื่องมาก่อนเนื้อหา', async () => {
    const b = await make({ title: `เรื่องอื่น ${run}`, body: body('กล่าวถึงกระบองเพชรเล็กน้อย') })
    const t = await make({ title: `กระบองเพชร ${run}` })
    expect((await ids(`กระบองเพชร ${run}`)).slice(0, 2)).toEqual([t, b])
  })
})

describe('สิทธิ์ในผลค้นหา', () => {
  const levels = async (who: string | null) => {
    const r = await ids(`ทับทิมกรอบ ${run}`, who)
    expect(r).not.toContain(id.draft)
    return ['public', 'nso', 'center', 'restricted'].filter((l) => r.includes(id[l])).join()
  }
  it('เห็นตามชั้น', async () => {
    expect(await levels(null)).toBe('public')
    expect(await levels('outsider')).toBe('public,nso')
    expect(await levels('other')).toBe('public,nso,center')
    expect(await levels('mate')).toBe('public,nso,center,restricted')
  })
  it('จำนวนที่แจ้งไม่นับเรื่องที่อ่านไม่ได้ และแบ่งหน้าถูก', async () => {
    const r = await find(`ทับทิมกรอบ ${run}`, 'other', [], 2, 2)
    expect([r.total, r.pages, r.docs.length]).toEqual([3, 2, 1])
  })
  it('มีเรื่องลับตรงคำค้นหรือไม่ ผลที่คนนอกเห็นต้องเหมือนกัน', async () => {
    await make({ title: `ขนมครกลับสุดยอด ${run}`, accessLevel: 'restricted' })
    const secret = await find(`ขนมครกลับสุดยอด ${run}`)
    const none = await find(`ไชโยไม่มีอยู่จริง ${run}`)
    expect([secret.mode, secret.total]).toEqual([none.mode, none.total])
  })
  it('ตัวกรองใช้ร่วมกับคำค้น', async () => {
    expect((await find(`ทับทิมกรอบ ${run}`, 'mate', [{ type: { equals: 'faq' } }])).total).toBe(0)
    expect((await find(`ทับทิมกรอบ ${run}`, 'mate', [{ category: { equals: catB } }])).total).toBe(0)
  })
})

describe('ดัชนีตามการเปลี่ยนแปลง', () => {
  it('แก้เป็นร่างไม่กระทบฉบับเผยแพร่ เผยแพร่ใหม่แล้วเปลี่ยนตาม เลิกใช้แล้วหาย', async () => {
    const k = await make({ title: `มะม่วงหาว ${run}` })
    await update('writer', k, { stage: 'draft', title: `ส้มเช้ง ${run}` })
    expect(await ids(`มะม่วงหาว ${run}`)).toEqual([k])
    expect(await ids(`ส้มเช้ง ${run}`)).toEqual([])
    await live(k)
    expect(await ids(`ส้มเช้ง ${run}`)).toEqual([k])
    expect(await ids(`มะม่วงหาว ${run}`)).toEqual([])
    await update('reviewer', k, { stage: 'archived' })
    await refresh()
    expect(await searchIds(`ส้มเช้ง ${run}`)).toEqual([])
    expect(await ids(`ส้มเช้ง ${run}`)).toEqual([])
  })
  it('สร้างดัชนีใหม่แล้วผลเท่าเดิม และไม่เหลือดัชนีเก่า', async () => {
    const before = await ids(`ทับทิมกรอบ ${run}`, 'mate')
    await reindex(payload)
    expect((await ids(`ทับทิมกรอบ ${run}`, 'mate')).sort()).toEqual(before.sort())
    const all = await (await fetch(`${process.env.OPENSEARCH_URL}/${name}-*/_alias`)).json()
    expect(Object.keys(all)).toHaveLength(1)
  })
})

describe('ความทนทาน', () => {
  it.each(['', '   ', '"', '*', '(((', '+-=&&||><!{}[]^~?:\\/', '<script>', "' OR 1=1 --", 'ก', 'ก'.repeat(100), 'a '.repeat(50)])('คำค้นแปลก %j ไม่ทำให้ระบบล้ม', async (q) => {
    expect((await find(q)).mode).not.toBe('basic')
  })
  it('OpenSearch ล่ม ค้นจากฐานข้อมูลแทน ยังคุมสิทธิ์ และบันทึกความรู้ได้', async () => {
    const url = process.env.OPENSEARCH_URL
    const k = await make({ title: `ทดสอบล่ม ${run}` }, false)
    try {
      process.env.OPENSEARCH_URL = 'http://localhost:9'
      const r = await searchKnowledge({ payload, user: null }, `ทับทิมกรอบ ${run}`)
      expect([r.mode, r.docs.map((d) => d.id)]).toEqual(['basic', [id.public]])
      await live(k)
    } finally {
      process.env.OPENSEARCH_URL = url
    }
    expect(await ids(`ทดสอบล่ม ${run}`)).toEqual([])
    await reindex(payload)
    expect(await ids(`ทดสอบล่ม ${run}`)).toEqual([k])
  })
})

describe('การเน้นคำ', () => {
  const k = { summary: 'สรุปทั่วไป', body: body('ก'.repeat(200) + ' พบคำว่า Metadata ที่นี่ ' + 'ข'.repeat(300)) } as Any
  it('ตัดช่วงจากเนื้อหาและเน้นคำพ้อง', () => {
    const s = snippet(k, 'เมทาดาตา')
    expect(s.find(([, hit]) => hit)?.[0]).toBe('Metadata')
    expect(s.map(([t]) => t).join('').length).toBeLessThan(260)
  })
  it('ไม่พบคำใช้สรุป และไม่จับกลางคำอังกฤษ', () => {
    expect(snippet(k, 'ไม่มีคำนี้')).toEqual([['สรุปทั่วไป', false]])
    expect(parseQuery('sponsor')).toEqual([['sponsor']])
  })
})
