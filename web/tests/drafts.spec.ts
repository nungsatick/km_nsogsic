import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listRoute, POST as createRoute } from '../src/app/api/km/v1/drafts/route'
import { GET as draftRoute } from '../src/app/api/km/v1/drafts/[id]/route'
import { POST as appendRoute } from '../src/app/api/km/v1/drafts/[id]/append/route'
import { POST as replaceRoute } from '../src/app/api/km/v1/drafts/[id]/replace/route'
import { POST as imageRoute } from '../src/app/api/km/v1/drafts/[id]/images/route'
import { POST as checkRoute } from '../src/app/api/km/v1/sources/check/route'
import { issueToken } from '../src/lib/apiTokens'
import { findSecrets, fromMarkdown } from '../src/lib/fromMarkdown'
import { toBlocks } from '../src/lib/markdown'
import { seed } from '../src/lib/seedData'
import { ensureBucket } from '../src/lib/s3'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const tok: Record<string, string> = {}
const run = randomBytes(3).toString('hex')
let n = Math.floor(Math.random() * 900_000)
const ref = () => ({ ref: `GDC-${3000 + Math.floor(Math.random() * 6000)}-${String(++n).padStart(6, '0')}` })
const file = (label = 'คู่มือ.docx') => ({ ref: `sha256:${randomBytes(32).toString('hex')}`, label })
const req = (who: string, body?: unknown) =>
  new Request('http://x/y', { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${tok[who]}`, ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) })
const out = async (r: Response) => ({ status: r.status, body: (await r.json()) as Any })
const p = (id: string) => ({ params: Promise.resolve({ id }) })
const base = () => ({ title: `ร่างทดสอบ ${run}`, summary: 'สรุปสั้น ๆ', type: 'howto', category: 'data-catalog', markdown: '## อาการ\n\nเข้าเว็บไม่ได้\n\n1. ตรวจ\n2. แก้', sources: [ref()] })
const create = async (who: string, x: Any = {}) => out(await createRoute(req(who, { ...base(), ...x })))
const append = async (who: string, id: string, body: Any) => out(await appendRoute(req(who, body), p(id)))
const replace = async (who: string, id: string, version: string, ...r: [string, string][]) => out(await replaceRoute(req(who, { version, replacements: r.map(([find, replace]) => ({ find, replace })) }), p(id)))
const get = async (who: string, id: string) => out(await draftRoute(req(who), p(id)))
const check = async (who: string, refs: Any) => out(await checkRoute(req(who, { refs })))
const stage = (id: number, s: string) => payload.update({ collection: 'knowledge', id, user: u.admin, overrideAccess: false, data: { stage: s } as Any })
const byId = async (shortId: string, draft = true) => (await payload.find({ collection: 'knowledge', draft, where: { shortId: { equals: shortId } }, depth: 0 })).docs[0] as Any
const publish = async (id: string) => {
  const k = await byId(id)
  for (const s of ['in_review', 'approved', 'published']) await stage(k.id, s)
}

beforeAll(async () => {
  process.env.KM_MCP_LEVELS = 'public,nso,center'
  payload = await getPayload({ config })
  await seed(payload)
  const unit = async (code: string) => (await payload.find({ collection: 'units', where: { code: { equals: code } } })).docs[0].id
  const A = await unit('กจร')
  const B = await unit('กมส')
  for (const [name, role, un, scope] of [['admin', 'km-admin', A, 'draft'], ['writer', 'contributor', A, 'draft'], ['writer2', 'contributor', A, 'draft'], ['writer3', 'contributor', A, 'draft'], ['other', 'contributor', B, 'draft'], ['reader', 'reader', A, 'read'], ['readonly', 'contributor', A, 'read']] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `dr-${name.toLowerCase()}-${run}`, keycloakId: randomBytes(8).toString('hex'), name, role, unit: un, active: true } as Any })
    u[name] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
    tok[name] = ((await issueToken(payload, u[name], 'ทดสอบ', 30, scope)) as Any).token
  }
})
afterAll(async () => {
  delete process.env.KM_MCP_LEVELS
  await payload?.destroy()
})

describe('ขอบเขตโทเคน', () => {
  it('ผู้อ่านออกโทเคนเขียนร่างไม่ได้ โทเคนอ่านเรียกส่วนร่างไม่ได้', async () => {
    expect((await issueToken(payload, u.reader, 'x', 30, 'draft')).ok).toBe(false)
    for (const r of [await create('readonly'), await check('readonly', [ref().ref]), await get('readonly', 'ABCDEF'), await out(await listRoute(req('readonly')))]) expect(r.status).toBe(403)
  })
  it('ถูกลดบทบาทแล้ว โทเคนเขียนร่างเดิมสร้างไม่ได้', async () => {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `dr-x-${run}`, keycloakId: randomBytes(8).toString('hex'), name: 'x', role: 'contributor', unit: u.writer.unit, active: true } as Any })
    u.x = await payload.findByID({ collection: 'users', id: d.id, depth: 0 })
    tok.x = ((await issueToken(payload, u.x, 'x', 30, 'draft')) as Any).token
    await (payload.db as Any).pool.query("update users set role = 'reader' where id = $1", [d.id])
    expect((await create('x')).status).toBe(403)
  })
})

describe('ฝังภาพในร่าง', () => {
  it('จำกัดสิทธิ์และชนิดไฟล์ และบันทึกเพียงภาพเดียวเมื่อส่ง version เดียวพร้อมกัน', async () => {
    await ensureBucket()
    const { body: draft } = await create('writer')
    const image = (await sharp({ create: { width: 8, height: 8, channels: 3, background: 'white' } }).png().toBuffer()).toString('base64')
    const data = { version: draft.version, image, alt: 'ภาพประกอบอาการ', caption: 'ภาพจากคู่มือ' }
    const upload = async (who: string, fields = data) => out(await imageRoute(req(who, fields), p(draft.id)))

    expect((await upload('readonly')).status).toBe(403)
    expect((await upload('other')).status).toBe(404)
    expect((await upload('writer', { ...data, image: Buffer.from('not an image').toString('base64') })).status).toBe(400)
    const results = await Promise.all([upload('writer'), upload('writer')])
    expect(results.map((result) => result.status).sort()).toEqual([200, 409])
    const saved = results.find((result) => result.status === 200)!.body
    const k = await byId(draft.id)
    expect(k.stage).toBe('draft')
    expect(k.body.root.children.filter((node: { type: string }) => node.type === 'upload')).toMatchObject([{ relationTo: 'media', value: saved.image.id }])
    const media = await payload.findByID({ collection: 'media', id: saved.image.id, depth: 0 })
    expect(media).toMatchObject({ caption: data.caption, alt: data.alt, mimeType: 'image/webp', accessLevel: k.accessLevel, ownerUnit: k.ownerUnit })
  })

  it('บันทึกทั้งชุดตามลำดับ หรือไม่บันทึกเลยเมื่อมีภาพเสีย', async () => {
    await ensureBucket()
    const { body: draft } = await create('writer')
    const png = async (background: string) => (await sharp({ create: { width: 8, height: 8, channels: 3, background } }).png().toBuffer()).toString('base64')
    const first = { alt: 'ภาพหน้า 8', image: await png('red') }
    const second = { alt: 'ภาพหน้า 11', image: await png('blue') }
    const send = async (images: object[]) => out(await imageRoute(req('writer', { version: draft.version, images }), p(draft.id)))
    const count = () => payload.count({ collection: 'media' }).then((x) => x.totalDocs)
    const before = await count()
    expect((await send([first, { ...second, image: 'aW52YWxpZA==' }])).status).toBe(400)
    expect(await count()).toBe(before)
    expect((await get('writer', draft.id)).body.version).toBe(draft.version)

    const saved = await send([first, second])
    expect(saved.status).toBe(200)
    expect(saved.body.images.map((image: { alt: string }) => image.alt)).toEqual([first.alt, second.alt])
    const knowledge = await byId(draft.id)
    expect(knowledge.body.root.children.filter((node: { type: string }) => node.type === 'upload')).toMatchObject(
      saved.body.images.map((image: { id: number }) => ({ relationTo: 'media', value: image.id })),
    )
    expect((await send([first, second])).status).toBe(409)
    expect(await count()).toBe(before + 2)
  })
})

describe('สร้างร่าง', () => {
  it('เป็นร่างชั้นศูนย์ของกลุ่มงานเจ้าของโทเคน ติดป้าย AI และมีแหล่งที่มา', async () => {
    const s = [ref(), ref(), file()]
    const r = await create('other', { sources: s })
    expect(r.status).toBe(200)
    const k = await byId(r.body.id)
    expect([k.stage, k._status, k.accessLevel, k.aiAssisted, k.owner]).toEqual(['draft', 'draft', 'center', true, u.other.id])
    expect(k.ownerUnit).toBe(u.other.unit)
    expect(r.body.sources).toHaveLength(3)
    const g = await get('other', r.body.id)
    expect(g.body.markdown).toContain('## อาการ')
    expect(g.body.markdown).toContain(s[0].ref)
    expect(g.body.markdown).toContain('คู่มือ.docx')
    expect(g.body.version).toBe(r.body.version)
  })
  it('แหล่งที่มาซ้ำ ไม่มีอะไรถูกบันทึก แม้มีรายการใหม่ปนอยู่', async () => {
    const a = ref()
    const b = ref()
    expect((await create('writer', { sources: [a] })).status).toBe(200)
    const before = (await payload.count({ collection: 'knowledge' })).totalDocs
    const r = await create('admin', { sources: [b, a] })
    expect(r.status).toBe(409)
    expect(r.body.error.message).toContain(a.ref)
    expect((await payload.count({ collection: 'knowledge' })).totalDocs).toBe(before)
    expect((await check('writer', [a.ref, b.ref])).body.new).toEqual([b.ref])
  })
  it('ส่งพร้อมกัน สำเร็จเพียงครั้งเดียว', async () => {
    const s = [file()]
    const r = await Promise.all(Array.from({ length: 4 }, () => create('writer', { sources: s })))
    expect(r.filter((x) => x.status === 200)).toHaveLength(1)
    expect(r.filter((x) => x.status === 409)).toHaveLength(3)
  })
  it('ตรวจแหล่งที่มา บอกเรื่องที่บันทึก แต่ไม่เปิดชื่อเรื่องที่ไม่มีสิทธิ์', async () => {
    const s = ref()
    const r = await create('writer', { sources: [s] })
    expect((await check('writer', [s.ref])).body.recorded[0]).toMatchObject({ ref: s.ref, id: r.body.id })
    expect((await check('other', [s.ref])).body.recorded[0]).toMatchObject({ ref: s.ref, id: null, title: null })
  })
  it('ข้อมูลไม่ถูกต้องถูกปฏิเสธ', async () => {
    for (const x of [{ title: '' }, { summary: 'ก'.repeat(301) }, { markdown: 'สั้น' }, { markdown: 'ก'.repeat(18_001) }, { type: 'x' }, { category: 'x' }, { sources: [] }, { sources: [{ ref: 'GDC-1' }] }, { sources: [{ ref: file().ref }] }, { sources: [{ ...file(), label: 'C:\\a.docx' }] }, { sources: [{ ...ref(), x: 1 }] }, { stage: 'published' }, { accessLevel: 'public' }])
      expect((await create('writer', x)).status, JSON.stringify(x).slice(0, 60)).toBe(400)
    expect((await out(await createRoute(req('writer', '[]')))).status).toBe(400)
    expect((await out(await createRoute(req('writer', '{')))).status).toBe(400)
    expect((await out(await createRoute(req('writer', JSON.stringify({ a: 'x'.repeat(100_001) }))))).status).toBe(413)
  })
  it('ข้อมูลอ่อนไหวถูกปฏิเสธ และไม่สะท้อนค่ากลับ', async () => {
    const s = [ref()]
    for (const bad of ['เครื่อง 10.20.30.40 ล่ม', 'ติดต่อ somchai@example.com', 'โทร 081-234-5678', 'password: Abcd1234']) {
      const r = await create('writer', { sources: s, markdown: `## ขั้นตอนการแก้ไข\n\n${bad}` })
      expect(r.status, bad).toBe(400)
      expect(r.body.error.code).toBe('sensitive')
      expect(JSON.stringify(r.body)).not.toMatch(/10\.20|somchai|081|Abcd/)
    }
    expect((await check('writer', [s[0].ref])).body.new).toHaveLength(1)
  })
})

describe('ต่อเติม', () => {
  it('ร่างเดิมได้เนื้อหาเพิ่ม ของเดิมอยู่ครบ', async () => {
    const r = await create('writer')
    const s = ref()
    const a = await append('writer', r.body.id, { version: r.body.version, markdown: '## กรณีเพิ่มเติม\n\nรายละเอียดของกรณีใหม่', sources: [s] })
    expect(a.status).toBe(200)
    expect(a.body.sources).toHaveLength(2)
    const md = (await get('writer', r.body.id)).body.markdown
    expect(md).toContain('## อาการ')
    expect(md).toContain('## กรณีเพิ่มเติม')
    expect((await append('writer', r.body.id, { version: r.body.version, sources: [ref()], markdown: 'เนื้อหาที่ตามหลังมาแบบเก่า' })).status).toBe(409)
  })
  it('ผูกแหล่งที่มาอย่างเดียวไม่แก้เนื้อหาและไม่เปิดร่าง', async () => {
    const r = await create('writer')
    await publish(r.body.id)
    const g = await get('writer', r.body.id)
    const a = await append('writer', r.body.id, { version: g.body.version, sources: [ref()] })
    expect(a.status).toBe(200)
    expect(a.body.stage).toBe('published')
    expect(a.body.version).toBe(g.body.version)
  })
  it('เรื่องที่เผยแพร่แล้วเปิดเป็นร่าง ฉบับเผยแพร่คงเดิม', async () => {
    const r = await create('writer')
    await publish(r.body.id)
    const g = await get('writer2', r.body.id)
    const a = await append('writer2', r.body.id, { version: g.body.version, markdown: '## ใหม่\n\nเพิ่มจากเคสล่าสุด', sources: [ref()] })
    expect(a.status).toBe(200)
    expect(a.body.stage).toBe('draft')
    const live = await byId(r.body.id, false)
    expect([live.stage, JSON.stringify(live.body).includes('เพิ่มจากเคสล่าสุด')]).toEqual(['published', false])
    expect(JSON.stringify((await byId(r.body.id)).body)).toContain('เพิ่มจากเคสล่าสุด')
  })
  it('หน้าแก้ไข: เรื่องที่เผยแพร่อยู่ทุกช่องอ่านอย่างเดียว เปิดร่างแล้วแก้ได้', async () => {
    const tabs = payload.collections.knowledge.config.fields.find((f: Any) => f.type === 'tabs') as Any
    const field = (name: string) => [...payload.collections.knowledge.config.fields, ...tabs.tabs.flatMap((t: Any) => t.fields)].find((f: Any) => f.name === name)
    const can = (name: string, doc: Any, data: Any = doc) => field(name).access.update({ req: { user: u.admin, payload }, doc, data, siblingData: data })
    for (const name of ['title', 'summary', 'body', 'type', 'category', 'accessLevel', 'tags', 'datasets']) {
      for (const s of ['published', 'review_due', 'archived']) expect([name, s, await can(name, { stage: s })]).toEqual([name, s, false])
      for (const s of ['draft', 'approved']) expect([name, s, await can(name, { stage: s })]).toEqual([name, s, true])
      expect(await can(name, { stage: 'published' }, { stage: 'draft' })).toBe(true) // เปิดร่างพร้อมแก้ในคำขอเดียว (MCP)
    }
    expect(field('stage').access?.update).toBeUndefined()
  })
  it('ระหว่างตรวจเพิ่มเนื้อหาไม่ได้ เลิกใช้แล้วทำอะไรไม่ได้', async () => {
    const r = await create('writer')
    const k = await byId(r.body.id)
    await stage(k.id, 'in_review')
    const v = (await get('writer', r.body.id)).body.version
    expect((await append('writer', r.body.id, { version: v, markdown: 'เพิ่มเนื้อหาระหว่างตรวจ ๆ', sources: [ref()] })).body.error.code).toBe('in_review')
    await stage(k.id, 'approved')
    await stage(k.id, 'published')
    await stage(k.id, 'archived')
    const v2 = (await get('admin', r.body.id)).body.version
    expect((await append('admin', r.body.id, { version: v2, sources: [ref()] })).body.error.code).toBe('archived')
  })
  it('คนต่างกลุ่มอ่านหรือต่อเติมร่างไม่ได้ ชั้นจำกัดไม่ผ่าน MCP แม้ผู้ดูแล', async () => {
    const r = await create('writer')
    for (const who of ['other', 'writer2']) {
      expect((await get(who, r.body.id)).status, who).toBe(404)
      expect((await append(who, r.body.id, { version: r.body.version, sources: [ref()] })).status).toBe(404)
    }
    const k = await byId(r.body.id)
    await payload.update({ collection: 'knowledge', id: k.id, user: u.admin, overrideAccess: false, data: { accessLevel: 'restricted' } as Any })
    expect((await get('admin', r.body.id)).status).toBe(404)
  })
  it('อ่านเรื่องเผยแพร่ได้แต่แก้ไม่ได้ ต่อเติมไม่ได้', async () => {
    const r = await create('writer')
    await publish(r.body.id)
    expect((await get('other', r.body.id)).status).toBe(404)
  })
  it('มีคนแก้อยู่ในหลังบ้าน ต่อเติมไม่ได้', async () => {
    const r = await create('writer')
    const k = await byId(r.body.id)
    const lock = await payload.create({ collection: 'payload-locked-documents', data: { document: { relationTo: 'knowledge', value: k.id }, globalSlug: undefined, user: { relationTo: 'users', value: u.admin.id } } as Any })
    const a = await append('writer', r.body.id, { version: r.body.version, markdown: 'เพิ่มขณะมีคนเปิดแก้ไขอยู่', sources: [ref()] })
    expect(a.body.error?.code).toBe('locked')
    await payload.delete({ collection: 'payload-locked-documents', id: lock.id })
  })
  it('ค้นร่างของตัวเอง', async () => {
    const t = `เฉพาะ${run}ก`
    const r = await create('writer', { title: `${t} หัวข้อ` })
    const l = async (who: string) => out(await listRoute(new Request(`http://x/?${new URLSearchParams({ query: t })}`, req(who))))
    expect((await l('writer')).body.items.map((x: Any) => x.id)).toEqual([r.body.id])
    expect((await l('other')).body.items).toHaveLength(0)
  })
})

describe('แทนคำ', () => {
  const md = '## ระบบเดิม@1@ใช้ระบบเดิม และ **ระบบเดิม** [ระบบเดิม](https://a.b/x)@1@@T@text@N@k: <x>@N@ระบบเดิม@N@@T@'
  const M = md.replaceAll('@1@', '@N@@N@').replaceAll('@N@', String.fromCharCode(10)).replaceAll('@T@', '`'.repeat(3))
  const nl = String.fromCharCode(10)
  it('แทนในชื่อ สรุป เนื้อหา ลิงก์ และโค้ด โดยรูปแบบไม่หาย', async () => {
    const r = await create('writer3', { title: 'ชื่อระบบเดิม', summary: 'สรุประบบเดิม', markdown: M })
    const a = await replace('writer3', r.body.id, r.body.version, ['ระบบเดิม', 'ระบบใหม่'], ['k: <x>' + nl, 'A: <x>' + nl + 'B: <y>' + nl])
    expect(a.body).toMatchObject({ title: 'ชื่อระบบใหม่', summary: 'สรุประบบใหม่', counts: [7, 1], stage: 'draft' })
    expect(a.body.sources).toHaveLength(1)
    const g = (await get('writer3', r.body.id)).body.markdown
    for (const x of ['## ระบบใหม่', '**ระบบใหม่**', '[ระบบใหม่](<https://a.b/x>)', 'A: <x>' + nl + 'B: <y>']) expect(g).toContain(x)
    expect(g).not.toContain('ระบบเดิม')
    expect((await payload.find({ collection: 'audit_logs', where: { and: [{ action: { equals: 'mcp.replace' } }, { target: { contains: r.body.id } }] } })).totalDocs).toBe(1)
  })
  it('ไม่พบคำใดคำหนึ่ง ไม่มีอะไรถูกบันทึก', async () => {
    const r = await create('writer3', { markdown: M })
    expect((await replace('writer3', r.body.id, r.body.version, ['ระบบเดิม', 'ระบบใหม่'], ['ไม่มีคำนี้', 'x'])).body.error.code).toBe('no_match')
    const g = (await get('writer3', r.body.id)).body
    expect(g.version).toBe(r.body.version)
    expect(g.markdown).toContain('ระบบเดิม')
  })
  it('เผยแพร่แล้วเปิดร่างใหม่ ฉบับเผยแพร่คงเดิม ระหว่างตรวจแก้ไม่ได้', async () => {
    const r = await create('writer3', { markdown: M })
    await publish(r.body.id)
    const g = (await get('admin', r.body.id)).body
    const a = await replace('admin', r.body.id, g.version, ['ระบบเดิม', 'ระบบใหม่'])
    expect([a.status, a.body.stage]).toEqual([200, 'draft'])
    const pub = await byId(r.body.id, false)
    expect([pub._status, JSON.stringify(pub.body).includes('ระบบเดิม')]).toEqual(['published', true])
    await stage(pub.id, 'in_review')
    const h = (await get('admin', r.body.id)).body
    expect((await replace('admin', r.body.id, h.version, ['ระบบใหม่', 'x'])).body.error.code).toBe('in_review')
  })
  it('คนอื่น โทเคนอ่าน ฉบับเก่า และค่าผิด ถูกปฏิเสธ', async () => {
    const r = await create('writer3', { markdown: M })
    const go = (who: string, ...x: [string, string][]) => replace(who, r.body.id, r.body.version, ...x)
    expect((await go('other', ['ระบบเดิม', 'x'])).status).toBe(404)
    expect((await go('readonly', ['ระบบเดิม', 'x'])).status).toBe(403)
    expect((await replace('writer3', r.body.id, 'old', ['ระบบเดิม', 'x'])).status).toBe(409)
    for (const x of [['ร', 'x'], ['ระบบเดิม', 'ระบบเดิม'], ['ระบบเดิม', 'ก' + nl + 'ข'], ['ระบบเดิม', 'ก' + String.fromCharCode(1)], ['ระบบเดิม', '10.0.0.1'], ['<x>', 'a@b.go.th'], ['k: <x>', 'token: abcdef']] as [string, string][]) expect((await go('writer3', x)).status, x[1]).toBe(400)
    expect((await go('writer3')).status).toBe(400)
    // ประกอบคำหลังแทนแล้วเป็นความลับ
    expect((await go('writer3', ['k: <x>', 'pass@@: 12345'], ['@@', 'word'])).body.error.code).toBe('sensitive')
    expect((await go('writer3', ['ร่างทดสอบ ' + run, 'x'])).status).toBe(400)
  })
})

describe('การลบและ audit', () => {
  it('ลบร่างแล้วแหล่งที่มากลับมานำเข้าได้', async () => {
    const s = ref()
    const r = await create('writer', { sources: [s] })
    await payload.delete({ collection: 'knowledge', id: (await byId(r.body.id)).id })
    expect((await check('writer', [s.ref])).body.new).toEqual([s.ref])
  })
  it('แก้ทะเบียนแหล่งที่มาผ่าน API ของ Payload ไม่ได้', async () => {
    await expect(payload.create({ collection: 'source_refs', user: u.admin, overrideAccess: false, data: {} as Any })).rejects.toThrow()
    const s = (await payload.find({ collection: 'source_refs', limit: 1 })).docs[0]
    await expect(payload.update({ collection: 'source_refs', id: s.id, user: u.admin, overrideAccess: false, data: { label: 'x' } })).rejects.toThrow()
    await expect(payload.delete({ collection: 'source_refs', id: s.id, user: u.admin, overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'source_refs', user: u.reader, overrideAccess: false })).rejects.toThrow()
  })
  it('audit มีการสร้างและต่อเติม', async () => {
    const draft = await create('writer')
    expect(draft.status).toBe(200)
    const logs = (await payload.find({ collection: 'audit_logs', where: { actor: { equals: u.writer.id } }, pagination: false })).docs
    for (const a of ['mcp.create', 'mcp.append', 'mcp.sources', 'mcp.draft', 'mcp.image']) expect(logs.map((l) => l.action)).toContain(a)
    const event = logs.find((l) => l.action === 'mcp.create' && l.target?.startsWith(draft.body.id))
    expect(event).toMatchObject({ channel: 'mcp', statusCode: 200, tokenName: 'ทดสอบ' })
    expect(event?.tokenId).toBeGreaterThan(0)
    expect(logs.some((l) => l.action === 'knowledge.create' && l.target === draft.body.id)).toBe(false)
  })
  it('บันทึกการสร้างและแก้ร่างจากหลังบ้านโดยใช้รหัสเรื่อง', async () => {
    const draft = await payload.create({
      collection: 'knowledge', draft: true, user: u.writer, overrideAccess: false,
      data: { title: 'ร่างจากหลังบ้าน', summary: 'สรุป', type: 'howto', category: (await payload.find({ collection: 'categories', limit: 1 })).docs[0].id },
    })
    await payload.update({ collection: 'knowledge', id: draft.id, draft: true, user: u.writer, overrideAccess: false, data: { summary: 'สรุปที่แก้ไขแล้ว' } })
    const { docs } = await payload.find({ collection: 'audit_logs', where: { target: { equals: draft.shortId } }, user: u.admin, overrideAccess: false })
    expect(docs.map((l) => [l.action, l.channel])).toEqual([['knowledge.edit', 'admin'], ['knowledge.create', 'admin']])
  })
})

describe('Markdown เข้า', () => {
  const back = (md: string) => toBlocks({ root: { children: fromMarkdown(md) } }, { levels: ['public'], base: '' }).join('\n\n')
  it('ไปกลับแล้วเหมือนเดิม', () => {
    for (const md of ['## หัวข้อ', '**หนา** *เอียง* ~~ขีด~~ `โค้ด`', '1. ก\n   - ย่อย\n2. ข', '- ก\n- ข', '> อ้าง\n> สอง', '```sql\nselect 1\n\nfrom `x`\n```', '| ก | ข\\|ค |\n| --- | --- |\n| 1 | 2 |', '[ลิงก์](<https://a.b/c>)', '---', 'บรรทัด\nสอง']) expect(back(md)).toBe(md)
  })
  it('คำสั่งในข้อความไม่เพี้ยน', () => {
    for (const md of ['`docker node ls -q | xargs docker inspect`', 'a_b_c และ 2 * 3 * 4', 'ตาราง tracking_summary']) expect(back(md)).toBe(md)
  })
  it('HTML และลิงก์อันตรายเป็นข้อความธรรมดา', () => {
    const j = JSON.stringify(fromMarkdown('<script>alert(1)</script>\n\n[x](javascript:alert(1))'))
    expect(j).not.toContain('"link"')
    expect(j).toContain('<script>')
  })
  it('code ไม่ปิดหรือยาวมากไม่ค้าง', () => {
    expect(fromMarkdown('```\nไม่ปิด')).toHaveLength(1)
    const t = Date.now()
    fromMarkdown('*'.repeat(18_000))
    fromMarkdown('['.repeat(18_000))
    fromMarkdown('`'.repeat(9000) + 'a' + '`'.repeat(8999))
    findSecrets('1'.repeat(18_000) + 'a.'.repeat(9000))
    expect(Date.now() - t).toBeLessThan(3000)
  })
  it('จับข้อมูลอ่อนไหว ไม่จับของปกติ', () => {
    for (const s of ['202.139.200.99', '๑๐.๐.๐.๑', 'a@b.go.th', '02-123-4567', '1-2345-67890-12-3', 'token=abcdef123', 'https://u:p@h/x', 'รหัสผ่าน: สวัสดี1']) expect(findSecrets(s), s).not.toEqual([])
    for (const s of ['CKAN 2.10.7 และ 3.1.0', '127.0.0.1', 'ssh root@<IP>', 'token: <TOKEN>', 'เปลี่ยน API KEY', 'ปี 2569', 'https://chonburi.gdcatalog.go.th/dataset', 'GDC-2026-000050', 'docker_gwbridge']) expect(findSecrets(s), s).toEqual([])
  })
})
