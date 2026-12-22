import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ensureBucket } from '../src/lib/s3'
import { seed } from '../src/lib/seedData'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
let catA: number, catB: number
const run = randomBytes(3).toString('hex')

beforeAll(async () => {
  payload = await getPayload({ config })
  await ensureBucket()
  await seed(payload)
  const unit = async (code: string) => (await payload.find({ collection: 'units', where: { code: { equals: code } } })).docs[0].id
  const cat = async (slug: string) => (await payload.find({ collection: 'categories', where: { slug: { equals: slug } } })).docs[0].id
  const A = await unit('กจร')
  const B = await unit('กมส')
  catA = await cat('data-catalog')
  catB = await cat('stat-exchange')
  const mk = async (name: string, role: string, unitId?: number) => {
    const doc = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `${name.toLowerCase()}-${run}`, keycloakId: `${name}-${run}`, name, role, unit: unitId, active: true } as Any })
    u[name] = { ...(await payload.findByID({ collection: 'users', id: doc.id, depth: 0 })), collection: 'users' }
  }
  await mk('admin', 'km-admin') // ผู้ดูแลระบบ
  await mk('writerA', 'contributor', A)
  await mk('mateA', 'contributor', A)
  await mk('reviewerA', 'reviewer', A)
  await mk('writerB', 'contributor', B)
  await mk('reviewerB', 'reviewer', B)
  await mk('km', 'km-team', A)
  await mk('reader', 'reader', B)
  await mk('outsider', 'reader') // สสช. แต่ไม่อยู่ใน ศย.
})
afterAll(async () => {
  await payload?.destroy()
})

const create = (who: string, data: Any = {}) =>
  payload.create({ collection: 'knowledge', user: u[who], overrideAccess: false, data: { title: `เรื่อง ${run}`, summary: 'สรุป', type: 'sop', category: catA, accessLevel: 'center', ...data } as Any })
const update = (who: string, id: Any, data: Any) =>
  payload.update({ collection: 'knowledge', id, user: u[who], overrideAccess: false, data }) as Promise<Any>
const read = async (who: string | null, id: Any, draft = false) =>
  (await payload.find({ collection: 'knowledge', where: { id: { equals: id } }, draft, overrideAccess: false, user: who ? u[who] : undefined })).docs[0] as Any
const publish = async (data: Any = {}) => {
  const k = await create('writerA', data)
  await update('writerA', k.id, { stage: 'in_review' })
  await update('reviewerA', k.id, { stage: 'approved' })
  await update('km', k.id, { stage: 'published' })
  return k.id
}

describe('ข้อมูลตั้งต้น', () => {
  it('มี 9 กลุ่มงาน 8 หมวด และใส่ซ้ำไม่เพิ่ม', async () => {
    expect((await payload.count({ collection: 'units' })).totalDocs).toBe(9)
    expect((await payload.count({ collection: 'categories' })).totalDocs).toBe(8)
    expect(await seed(payload)).toBe(0)
  })
})

describe('การสร้างและขั้นตอนอนุมัติ', () => {
  it('ใช้กลุ่มงานหลักของผู้ร่างและส่งให้ผู้ตรวจของกลุ่มนั้น แม้เปลี่ยนหมวด', async () => {
    const k: Any = await create('writerB', { category: catB })
    expect(k.ownerUnit.id ?? k.ownerUnit).toBe(u.writerB.unit)
    expect(k.shortId).toMatch(/^[2-9A-HJ-NP-Z]{6}$/)
    const reclassified = await update('writerB', k.id, { category: catA })
    expect(reclassified.ownerUnit.id ?? reclassified.ownerUnit).toBe(u.writerB.unit)
    await update('writerB', k.id, { stage: 'in_review' })
    await expect(update('reviewerA', k.id, { stage: 'approved' })).rejects.toThrow()
    expect((await update('reviewerB', k.id, { stage: 'approved' })).stage).toBe('approved')
  })
  it('ผู้อ่านสร้างไม่ได้ ผู้ดูแลที่ไม่มีกลุ่มงานหลักใช้กลุ่มเจ้าของหมวด', async () => {
    await expect(create('reader')).rejects.toThrow()
    const k: Any = await create('admin')
    expect(k.ownerUnit.id ?? k.ownerUnit).toBe(u.writerA.unit)
  })
  it('ปลอมเจ้าของหรือสร้างเป็นเผยแพร่ทันทีไม่ได้', async () => {
    const k: Any = await create('writerA', { owner: u.km.id, _status: 'published' })
    expect(k.owner.id ?? k.owner).toBe(u.writerA.id)
    expect(await read(null, k.id)).toBeUndefined()
    expect((await read('writerA', k.id, true))._status).toBe('draft')
    await expect(create('writerA', { stage: 'published' })).rejects.toThrow()
  })
  it('ข้ามขั้นตอนตรวจไม่ได้', async () => {
    const k = await create('writerA')
    await expect(update('writerA', k.id, { stage: 'published' })).rejects.toThrow()
    await expect(update('km', k.id, { stage: 'published' })).rejects.toThrow()
    await update('writerA', k.id, { stage: 'in_review' })
    await expect(update('writerA', k.id, { stage: 'approved' })).rejects.toThrow()
    await expect(update('km', k.id, { stage: 'approved' })).rejects.toThrow()
    await expect(update('reviewerB', k.id, { stage: 'approved' })).rejects.toThrow()
    const ok = await update('reviewerA', k.id, { stage: 'approved' })
    expect(ok.approvedBy.id ?? ok.approvedBy).toBe(u.reviewerA.id)
    await expect(update('reviewerA', k.id, { stage: 'published' })).rejects.toThrow()
    const pub = await update('km', k.id, { stage: 'published' })
    expect(pub._status).toBe('published')
    expect(new Date(pub.reviewDue).getTime() - Date.now()).toBeGreaterThan(360 * 864e5)
  })
  it('แก้หลังผ่านการตรวจแล้วต้องตรวจใหม่', async () => {
    const k = await create('writerA')
    await update('writerA', k.id, { stage: 'in_review' })
    await update('reviewerA', k.id, { stage: 'approved' })
    expect((await update('writerA', k.id, { title: 'แก้เนื้อหา' })).stage).toBe('draft')
    await expect(update('km', k.id, { stage: 'published' })).rejects.toThrow()
  })
  it('แก้เนื้อหาพร้อมกดอนุมัติเผยแพร่ในคำขอเดียวไม่ทำให้ข้ามการตรวจ', async () => {
    const k = await create('writerA')
    await update('writerA', k.id, { stage: 'in_review' })
    await update('reviewerA', k.id, { stage: 'approved' })
    for (const change of [{ summary: 'ไม่ผ่านการตรวจ' }, { accessLevel: 'public' }, { category: catB }])
      await expect(update('km', k.id, { stage: 'published', ...change })).rejects.toThrow()
    expect((await update('km', k.id, { stage: 'published', tags: ['ckan'] }))._status).toBe('published')
  })
  it('เปิดร่างใหม่แล้วฉบับเผยแพร่ยังอยู่', async () => {
    const id = await publish({ accessLevel: 'public' })
    await expect(update('writerA', id, { title: 'แก้ตรง ๆ' })).rejects.toThrow()
    await update('mateA', id, { stage: 'draft', title: 'ร่างใหม่' })
    expect((await read(null, id)).title).toBe(`เรื่อง ${run}`)
    expect((await read('writerA', id, true)).title).toBe('ร่างใหม่')
    expect(await read(null, id, true)).not.toMatchObject({ title: 'ร่างใหม่' })
  })
  it('คนต่างกลุ่มแก้ไม่ได้ ยกเว้นเป็นผู้ร่วมแก้ไข', async () => {
    const k = await create('writerA')
    await expect(update('writerB', k.id, { title: 'x' })).rejects.toThrow()
    await expect(update('mateA', k.id, { title: 'x' })).rejects.toThrow()
    await update('writerA', k.id, { collaborators: [u.writerB.id] })
    const edited = await update('writerB', k.id, { title: 'ร่วมแก้' })
    expect(edited.title).toBe('ร่วมแก้')
    expect(edited.ownerUnit.id ?? edited.ownerUnit).toBe(u.writerA.unit)
  })
  it('ลบไม่ได้ทุกบทบาท', async () => {
    const k = await create('writerA')
    for (const who of ['writerA', 'reviewerA', 'km', 'admin'])
      await expect(payload.delete({ collection: 'knowledge', id: k.id, user: u[who], overrideAccess: false })).rejects.toThrow()
  })
})

describe('การมองเห็น', () => {
  it('ร่างเห็นเฉพาะเจ้าของ ผู้ตรวจของกลุ่ม และทีม KM', async () => {
    const k = await create('writerA')
    for (const who of ['writerA', 'reviewerA', 'km']) expect(await read(who, k.id, true)).toBeDefined()
    for (const who of ['mateA', 'writerB', 'reviewerB', 'reader', 'outsider', null]) expect(await read(who, k.id, true)).toBeUndefined()
  })
  it('ชั้นการเข้าถึงของฉบับเผยแพร่', async () => {
    const see = async (level: string) => {
      const id = await publish({ accessLevel: level })
      const out: string[] = []
      for (const who of [null, 'outsider', 'reader', 'mateA']) if (await read(who, id)) out.push(who ?? 'anon')
      return out
    }
    expect(await see('public')).toEqual(['anon', 'outsider', 'reader', 'mateA'])
    expect(await see('nso')).toEqual(['outsider', 'reader', 'mateA'])
    expect(await see('center')).toEqual(['reader', 'mateA'])
    expect(await see('restricted')).toEqual(['mateA'])
  })
  it('ประวัติเวอร์ชันไม่เปิดให้คนนอก', async () => {
    const id = await publish({ accessLevel: 'public' })
    const versions = async (who: string) =>
      (await payload.findVersions({ collection: 'knowledge', where: { parent: { equals: id } }, user: u[who], overrideAccess: false })).totalDocs
    expect(await versions('reviewerA')).toBeGreaterThan(0)
    for (const who of ['reader', 'outsider', 'writerB']) expect(await versions(who)).toBe(0)
  })
})

describe('ผู้ใช้และกลุ่มงาน', () => {
  it('เลื่อนบทบาทตัวเองไม่ได้', async () => {
    const me: Any = await payload.update({ collection: 'users', id: u.writerA.id, user: u.writerA, overrideAccess: false, data: { role: 'km-admin', unit: u.writerB.unit } as Any, depth: 0 })
    expect(me.role).toBe('contributor')
    expect(me.unit).toBe(u.writerA.unit)
    await expect(payload.update({ collection: 'users', id: u.km.id, user: u.writerA, overrideAccess: false, data: { name: 'x' } })).rejects.toThrow()
  })
  it('ปิดผู้ดูแลระบบคนสุดท้ายไม่ได้', async () => {
    const admins = await payload.find({ collection: 'users', where: { role: { equals: 'km-admin' } }, limit: 100 })
    for (const a of admins.docs)
      if (a.id !== u.admin.id) await payload.update({ collection: 'users', id: a.id, data: { role: 'reader' }, context: { skipKeycloak: true } })
    await expect(payload.update({ collection: 'users', id: u.admin.id, data: { active: false }, context: { skipKeycloak: true } })).rejects.toThrow()
  })
  it('ทีม KM และผู้ดูแลระบบแก้กลุ่มงานและหมวด และหมวดซ้อนได้ 2 ระดับ', async () => {
    const cat = (who: string, data: Any) => payload.create({ collection: 'categories', user: u[who], overrideAccess: false, data: { ownerUnit: u.km.unit, ...data } as Any })
    const byAdmin = await cat('admin', { slug: `adm-${run}`, name: 'x' })
    await payload.delete({ collection: 'categories', id: byAdmin.id })
    const child = await cat('km', { slug: `c-${run}`, name: 'ย่อย', parent: catB })
    await expect(cat('km', { slug: `g-${run}`, name: 'ชั้น 3', parent: child.id })).rejects.toThrow()
    await payload.delete({ collection: 'categories', id: child.id })
  })
})

describe('ไฟล์บน S3', () => {
  it('อัปโหลดชื่อไทย แปลง WebP และตรวจสิทธิ์ตอนอ่าน', async () => {
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#1387c1' } }).png().toBuffer()
    const doc: Any = await payload.create({
      collection: 'media', user: u.writerA, overrideAccess: false,
      data: { alt: 'ภาพทดสอบ', accessLevel: 'restricted' } as Any,
      file: { data: png, mimetype: 'image/png', name: `ภาพทดสอบ-${run}.png`, size: png.length },
    })
    expect(doc.mimeType).toBe('image/webp')
    const can = async (who: string | null) =>
      (await payload.find({ collection: 'media', where: { id: { equals: doc.id } }, overrideAccess: false, user: who ? u[who] : undefined })).totalDocs
    expect(await can('mateA')).toBe(1)
    expect(await can('writerB')).toBe(0)
    expect(await can(null)).toBe(0)
    const { GetObjectCommand, S3Client } = await import('@aws-sdk/client-s3')
    const { s3Config } = await import('../src/lib/s3')
    const obj = await new S3Client(s3Config()).send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: doc.filename }))
    expect((await obj.Body!.transformToByteArray()).length).toBe(doc.filesize)
    console.log('stored as', doc.filename)
  })
})
