import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseEmbed } from '../src/lib/embeds'
import { TYPES } from '../src/lib/options'
import { plainText } from '../src/lib/search'
import { seed } from '../src/lib/seedData'
import { buildTemplate, hasTemplate } from '../src/lib/templates'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const run = randomBytes(4).toString('hex')
let cat: number

beforeAll(async () => {
  payload = await getPayload({ config })
  await seed(payload)
  const unit = async (code: string) => (await payload.find({ collection: 'units', where: { code: { equals: code } } })).docs[0].id
  const A = await unit('กจร')
  const B = await unit('กมส')
  cat = (await payload.find({ collection: 'categories', where: { slug: { equals: 'data-catalog' } } })).docs[0].id
  for (const [n, role, un] of [['writer', 'contributor', A], ['r1', 'reviewer', A], ['r2', 'reviewer', A], ['rB', 'reviewer', B], ['km', 'km-team', A], ['reader', 'reader', A], ['admin', 'km-admin', null]] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `${n.toLowerCase()}-${run}`, keycloakId: `${n}-${run}`, name: n, role, unit: un, active: true } as Any })
    u[n] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
  }
})
afterAll(async () => {
  await payload?.destroy()
})
const create = (who: string, data: Any = {}) =>
  payload.create({ collection: 'knowledge', user: u[who], overrideAccess: false, data: { title: `เนื้อหา ${run}`, summary: 'สรุป', type: 'sop', category: cat, accessLevel: 'public', ...data } as Any }) as Promise<Any>
const update = (who: string, id: number, data: Any) => payload.update({ collection: 'knowledge', id, user: u[who], overrideAccess: false, data, depth: 0 }) as Promise<Any>
const draft = async (who: string | null, id: number) =>
  (await payload.find({ collection: 'knowledge', draft: true, depth: 0, where: { id: { equals: id } }, overrideAccess: false, user: who ? u[who] : undefined })).docs[0] as Any

describe('แม่แบบ', () => {
  it('มีครบทุกประเภท', () => {
    for (const t of TYPES) expect(hasTemplate(t.value), t.value).toBe(true)
  })
  it.each(TYPES.map((t) => t.value))('แม่แบบ %s บันทึกได้และอ่านกลับเหมือนเดิม', async (type) => {
    const body = buildTemplate(type)
    const k = await create('writer', { type, body })
    expect((await draft('writer', k.id)).body).toEqual(body)
    expect(plainText(body).length).toBeGreaterThan(20)
  })
})

describe('บล็อกในเนื้อหา', () => {
  const wrap = (fields: Any) => ({ root: { type: 'root', direction: 'ltr', format: '', indent: 0, version: 1, children: [{ type: 'block', version: 2, format: '', fields: { id: randomBytes(12).toString('hex'), blockName: '', ...fields } }] } })
  it('ลิงก์ฝังที่ไม่ใช่ https ถูกปฏิเสธ', async () => {
    const ok = await create('writer', { body: wrap({ blockType: 'embed', url: 'https://youtu.be/dQw4w9WgXcQ', title: 'วิดีโอ' }) })
    const bad = wrap({ blockType: 'embed', url: 'javascript:alert(1)', title: 'x' })
    await update('writer', ok.id, { body: bad }).catch(() => null)
    await expect(update('writer', ok.id, { body: bad, stage: 'in_review' })).rejects.toThrow()
  })
  it('ข้อมูลไม่ครบส่งตรวจไม่ได้ แต่บันทึกร่างได้', async () => {
    const k = await create('writer', { summary: '', body: wrap({ blockType: 'callout', tone: 'warn', title: '', text: '' }) })
    await expect(update('writer', k.id, { stage: 'in_review' })).rejects.toThrow(/สรุปย่อ.*กล่องข้อความ/)
    await update('writer', k.id, { summary: 'ครบแล้ว', body: null })
    expect((await update('writer', k.id, { stage: 'in_review' })).stage).toBe('in_review')
  })
  it('ค้นเนื้อหาในบล็อกได้', () => {
    expect(plainText(wrap({ blockType: 'code', language: 'python', code: 'package_show()' }))).toContain('package_show')
    expect(plainText(wrap({ blockType: 'callout', tone: 'warn', title: 'ระวัง', text: 'ข้อมูลส่วนบุคคล' }))).toContain('ข้อมูลส่วนบุคคล')
  })
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?t=5', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://stathub.nso.go.th/x', 'https://stathub.nso.go.th/x'],
    ['https://nso.go.th.evil.com/', null], ['https://evilnso.go.th/', null], ['https://example.com/', null],
    ['https://www.youtube.com/watch?v=../../x', null], ['https://km.nso.go.th/k/1', null],
  ])('%s', (url, frame) => {
    expect(parseEmbed(url, 'km.nso.go.th')?.frame).toBe(frame)
  })
  it.each(['http://nso.go.th', 'javascript:alert(1)', 'data:text/html,x', '//nso.go.th', 'https://u:p@nso.go.th', '', null])('ปฏิเสธ %j', (url) => {
    expect(parseEmbed(url)).toBeNull()
  })
})

describe('ผู้เขียนรับรองเรื่องของตัวเองไม่ได้', () => {
  it('เจ้าของ', async () => {
    const k = await create('r1')
    await update('r1', k.id, { stage: 'in_review' })
    await expect(update('r1', k.id, { stage: 'approved' })).rejects.toThrow('ตัวเองเขียน')
    expect((await update('r2', k.id, { stage: 'approved' })).stage).toBe('approved')
  })
  it('ผู้ร่วมแก้ไข แม้ถูกถอดชื่อออกภายหลัง', async () => {
    const k = await create('writer')
    await update('r1', k.id, { title: `แก้โดย r1 ${run}` })
    await update('writer', k.id, { stage: 'in_review' })
    await expect(update('r1', k.id, { stage: 'approved' })).rejects.toThrow('ตัวเองเขียน')
    await expect(update('r1', k.id, { stage: 'approved', authors: [] })).rejects.toThrow('ตัวเองเขียน')
    await update('r2', k.id, { stage: 'approved' })
  })
  it('ผู้ตรวจที่ไม่ได้เขียนรับรองได้ตามปกติ', async () => {
    const k = await create('writer')
    await update('writer', k.id, { stage: 'in_review' })
    expect((await update('r1', k.id, { stage: 'approved' })).approvedBy).toBe(u.r1.id)
  })
  it('รอบแก้ไขใหม่เริ่มนับผู้เขียนใหม่', async () => {
    const k = await create('writer')
    await update('r1', k.id, { summary: 'r1 แก้' })
    await update('writer', k.id, { stage: 'in_review' })
    await update('r2', k.id, { stage: 'approved' })
    await update('km', k.id, { stage: 'published' })
    await update('writer', k.id, { stage: 'draft' })
    await update('writer', k.id, { summary: 'ฉบับใหม่', stage: 'in_review' })
    expect((await update('r1', k.id, { stage: 'approved' })).stage).toBe('approved')
  })
})

describe('ผู้ดูแลระบบทำได้ทุกอย่าง', () => {
  it('เขียน ตรวจ เผยแพร่ เรื่องของตัวเองคนเดียวได้ และมีบันทึก', async () => {
    const k = await create('admin', { accessLevel: 'restricted' })
    for (const stage of ['in_review', 'approved', 'published', 'review_due', 'published', 'draft']) expect((await update('admin', k.id, { stage })).stage).toBe(stage)
    const logs = await payload.find({ collection: 'audit_logs', where: { and: [{ actor: { equals: u.admin.id } }, { target: { like: k.shortId } }] }, limit: 20 })
    expect(logs.docs.map((l) => l.action).sort()).toEqual(['knowledge.approved', 'knowledge.create', 'knowledge.draft', 'knowledge.in_review', 'knowledge.published', 'knowledge.published', 'knowledge.review_due'])
    expect(logs.docs.some((l) => l.target?.includes('รับรองเรื่องของตัวเอง'))).toBe(true)
  })
  it('เห็นและแก้ร่างชั้นจำกัดของทุกกลุ่ม', async () => {
    const k = await create('writer', { accessLevel: 'restricted' })
    expect(await draft('admin', k.id)).toBeTruthy()
    expect((await update('admin', k.id, { title: 'แก้โดยผู้ดูแล' })).title).toBe('แก้โดยผู้ดูแล')
  })
  it('ข้ามขั้นไม่ได้ ส่งกลับต้องมีเหตุผล และลบความรู้ไม่ได้เหมือนทุกบทบาท', async () => {
    const k = await create('admin')
    await expect(update('admin', k.id, { stage: 'published' })).rejects.toThrow()
    await update('admin', k.id, { stage: 'in_review' })
    await expect(update('admin', k.id, { stage: 'draft' })).rejects.toThrow('เหตุผล')
    await expect(payload.delete({ collection: 'knowledge', id: k.id, user: u.admin, overrideAccess: false })).rejects.toThrow()
    await expect(payload.create({ collection: 'audit_logs', user: u.admin, overrideAccess: false, data: { channel: 'x', action: 'x' } })).rejects.toThrow()
  })
})

describe('เหตุผลที่ส่งกลับ', () => {
  it('ต้องมีเหตุผล เก็บไว้ให้ผู้เขียนเห็น และล้างเมื่อรับรอง', async () => {
    const k = await create('writer')
    await update('writer', k.id, { stage: 'in_review' })
    await expect(update('r1', k.id, { stage: 'draft' })).rejects.toThrow('เหตุผล')
    await expect(update('r1', k.id, { stage: 'draft', reviewNote: '    ' })).rejects.toThrow('เหตุผล')
    await update('r1', k.id, { stage: 'draft', reviewNote: 'ขั้นตอนที่ 2 ยังขาดภาพ' })
    const d = await draft('writer', k.id)
    expect([d.stage, d.reviewNote, d.reviewNoteBy]).toEqual(['draft', 'ขั้นตอนที่ 2 ยังขาดภาพ', u.r1.id])
    await update('writer', k.id, { reviewNote: 'ผู้เขียนแก้เหตุผลเอง', summary: 'แก้แล้ว' })
    expect((await draft('writer', k.id)).reviewNote).toBe('ขั้นตอนที่ 2 ยังขาดภาพ')
    await update('writer', k.id, { stage: 'in_review' })
    await update('r1', k.id, { stage: 'approved' })
    await update('km', k.id, { stage: 'published' })
    const pub = (await payload.find({ collection: 'knowledge', where: { id: { equals: k.id } }, overrideAccess: false })).docs[0] as Any
    expect(pub.reviewNote ?? null).toBeNull()
    expect(pub.authors).toBeUndefined()
  })
  it('ทีม KM ส่งกลับได้ ผู้ตรวจกลุ่มอื่นส่งกลับไม่ได้', async () => {
    const k = await create('writer')
    await update('writer', k.id, { stage: 'in_review' })
    await expect(update('rB', k.id, { stage: 'draft', reviewNote: 'ไม่ใช่กลุ่มเจ้าของ' })).rejects.toThrow()
    expect((await update('km', k.id, { stage: 'draft', reviewNote: 'รูปแบบยังไม่ครบ' })).stage).toBe('draft')
  })
})

describe('ตัวอย่างก่อนเผยแพร่', () => {
  it('เห็นร่างเฉพาะผู้เกี่ยวข้อง', async () => {
    const k = await create('writer')
    expect(await draft('writer', k.id)).toBeTruthy()
    expect(await draft('r1', k.id)).toBeTruthy()
    expect(await draft('km', k.id)).toBeTruthy()
    expect(await draft('rB', k.id)).toBeUndefined()
    expect(await draft('reader', k.id)).toBeUndefined()
    expect(await draft(null, k.id)).toBeUndefined()
  })
  it('ร่างใหม่ของเรื่องที่เผยแพร่แล้ว ผู้อ่านไม่เห็น', async () => {
    const k = await create('writer')
    await update('writer', k.id, { stage: 'in_review' })
    await update('r1', k.id, { stage: 'approved' })
    await update('km', k.id, { stage: 'published' })
    await update('writer', k.id, { stage: 'draft' })
    await update('writer', k.id, { title: 'ความลับในร่างใหม่' })
    expect((await draft('reader', k.id))?.title).not.toBe('ความลับในร่างใหม่')
    expect((await draft(null, k.id))?.title).not.toBe('ความลับในร่างใหม่')
  })
})
