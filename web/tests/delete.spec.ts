import config from '@payload-config'
import { randomBytes } from 'crypto'
import { createLocalReq, getPayload, type Payload, type Where } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { searchKnowledge } from '../src/lib/data'
import { deleteUnreferencedMedia, previewMediaCleanup } from '../src/lib/mediaCleanup'
import * as references from '../src/lib/mediaReferences'
import { ensureBucket } from '../src/lib/s3'
import { reindex } from '../src/lib/search'
import { seed } from '../src/lib/seedData'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
let cat: number
const u: Record<string, Any> = {}
const run = randomBytes(4).toString('hex')
const before = process.env.KM_DELETE_USERNAME

beforeAll(async () => {
  payload = await getPayload({ config })
  await ensureBucket()
  await seed(payload)
  await reindex(payload)
  const A = (await payload.find({ collection: 'units', where: { code: { equals: 'กจร' } } })).docs[0].id
  cat = (await payload.find({ collection: 'categories', where: { slug: { equals: 'data-catalog' } } })).docs[0].id
  for (const [n, role] of [['boss', 'km-admin'], ['admin2', 'km-admin'], ['km', 'km-team'], ['reviewer', 'reviewer'], ['writer', 'contributor'], ['reader', 'reader']] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `${n}-${run}`, keycloakId: `${n}-${run}`, name: n, role, unit: A, active: true } as Any })
    u[n] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
  }
  process.env.KM_DELETE_USERNAME = `boss-${run}`
})
afterAll(async () => {
  process.env.KM_DELETE_USERNAME = before
  await payload?.destroy()
})
const stages = async (id: number, ...list: string[]) => {
  for (const stage of list) await payload.update({ collection: 'knowledge', id, user: u.boss, overrideAccess: false, data: { stage } as Any })
}
const make = async (data: Any = {}) => {
  const k: Any = await payload.create({ collection: 'knowledge', user: u.boss, overrideAccess: false, data: { title: `ลบทดสอบ ${run}`, summary: 's', type: 'sop', category: cat, accessLevel: 'public', ...data } as Any })
  for (const stage of ['in_review', 'approved', 'published']) await payload.update({ collection: 'knowledge', id: k.id, user: u.boss, overrideAccess: false, data: { stage } as Any })
  return k
}
const del = (who: string | null, collection: Any, id: number) => payload.delete({ collection, id, user: who ? u[who] : undefined, overrideAccess: false })
const count = async (id: number) => [
  (await payload.count({ collection: 'knowledge', where: { id: { equals: id } } })).totalDocs,
  (await payload.countVersions({ collection: 'knowledge', where: { parent: { equals: id } } })).totalDocs,
]

const media = async (name: string) => {
  const data = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#1387c1' } }).png().toBuffer()
  return payload.create({
    collection: 'media', user: u.writer, overrideAccess: false, data: { alt: name, accessLevel: 'center' },
    file: { data, mimetype: 'image/png', name: `${name}-${run}.png`, size: data.length },
  })
}
const uploadBody = (id: number) => ({
  root: { type: 'root', direction: 'ltr' as const, format: '' as const, indent: 0, version: 1, children: [
    { type: 'upload', version: 3, format: '', id: randomBytes(12).toString('hex'), fields: null, relationTo: 'media', value: id },
  ] },
})
const newDraft = (data: Any) => payload.create({
  collection: 'knowledge', user: u.boss, overrideAccess: false,
  data: { title: `ร่างทดสอบไฟล์ ${run}`, summary: 'ทดสอบไฟล์', type: 'sop', category: cat, accessLevel: 'center', ...data },
})
const cleanupReq = (who: string, snapshot?: string, origin = process.env.APP_URL || '') => createLocalReq({
  user: u[who],
  req: { headers: new Headers({ origin, 'Content-Type': 'application/json' }), json: async () => ({ snapshot }) },
}, payload)

describe('ลบได้เพียงบัญชีเดียว', () => {
  it('บัญชีอื่นทุกบทบาทลบไม่ได้ รวมผู้ดูแลระบบคนอื่น', async () => {
    const k = await make()
    await stages(k.id, 'archived')
    for (const who of [null, 'reader', 'writer', 'reviewer', 'km', 'admin2']) await expect(del(who, 'knowledge', k.id), String(who)).rejects.toThrow()
    expect((await count(k.id))[0]).toBe(1)
  })
  it('บัญชีที่กำหนดลบได้ หายทั้งเนื้อหา ประวัติ และผลค้นหา พร้อมบันทึก', async () => {
    const k = await make({ title: `มังคุดลบ ${run}` })
    const find = async () => {
      await fetch(`${process.env.OPENSEARCH_URL}/${process.env.OPENSEARCH_INDEX}/_refresh`, { method: 'POST' })
      return (await searchKnowledge({ payload, user: null }, `มังคุดลบ ${run}`)).docs.some((d) => d.id === k.id)
    }
    expect(await find()).toBe(true)
    expect((await count(k.id))[1]).toBeGreaterThan(2)
    await stages(k.id, 'archived')
    await del('boss', 'knowledge', k.id)
    expect(await count(k.id)).toEqual([0, 0])
    expect(await find()).toBe(false)
    const src = await fetch(`${process.env.OPENSEARCH_URL}/${process.env.OPENSEARCH_INDEX}/_doc/${k.id}`)
    expect(src.status).toBe(404)
    const log = await payload.find({ collection: 'audit_logs', where: { and: [{ action: { equals: 'knowledge.delete' } }, { target: { like: k.shortId } }] } })
    expect(log.totalDocs).toBe(1)
  })
  it('ต้องเลิกใช้ก่อน สถานะอื่นลบไม่ได้', async () => {
    const d: Any = await payload.create({ collection: 'knowledge', user: u.boss, overrideAccess: false, data: { title: `x ${run}`, summary: 's', type: 'sop', category: cat, accessLevel: 'public' } as Any })
    for (const s of ['in_review', 'approved', 'published', 'review_due']) {
      await stages(d.id, s)
      await expect(del('boss', 'knowledge', d.id), s).rejects.toThrow()
    }
    await stages(d.id, 'archived', 'draft')
    await expect(del('boss', 'knowledge', d.id), 'เปิดร่างใหม่หลังเลิกใช้').rejects.toThrow()
    await stages(d.id, 'in_review', 'approved', 'published', 'archived')
    await del('boss', 'knowledge', d.id)
    expect(await count(d.id)).toEqual([0, 0])
  })
  it('ร่างที่ไม่เคยเผยแพร่ลบได้ ร่างของเรื่องที่เคยเผยแพร่ลบไม่ได้', async () => {
    const d: Any = await payload.create({ collection: 'knowledge', user: u.writer, overrideAccess: false, data: { title: `ร่าง ${run}`, summary: 's', type: 'sop', category: cat, accessLevel: 'restricted' } as Any })
    for (const who of ['writer', 'reviewer', 'km', 'admin2']) await expect(del(who, 'knowledge', d.id), who).rejects.toThrow()
    await del('boss', 'knowledge', d.id)
    expect(await count(d.id)).toEqual([0, 0])
    const k = await make()
    await stages(k.id, 'draft')
    await expect(del('boss', 'knowledge', k.id)).rejects.toThrow()
  })
  it('ภาพในเนื้อหาที่ใช้อยู่ลบไม่ได้ แม้เป็นฉบับเผยแพร่ที่เปิดร่างใหม่เอาออกแล้ว', async () => {
    const data = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#1387c1' } }).png().toBuffer()
    const m: Any = await payload.create({ collection: 'media', user: u.writer, overrideAccess: false, data: { alt: 'x', accessLevel: 'public' } as Any, file: { data, mimetype: 'image/png', name: `img-${run}.png`, size: data.length } })
    const body = { root: { type: 'root', direction: 'ltr', format: '', indent: 0, version: 1, children: [{ type: 'upload', version: 3, format: '', id: randomBytes(12).toString('hex'), fields: null, relationTo: 'media', value: m.id }] } }
    const k = await make({ body })
    await expect(del('boss', 'media', m.id)).rejects.toThrow('ใช้อยู่')
    await stages(k.id, 'draft')
    await payload.update({ collection: 'knowledge', id: k.id, user: u.boss, overrideAccess: false, data: { body: null } as Any })
    await expect(del('boss', 'media', m.id)).rejects.toThrow('ใช้อยู่')
  })
  it('ลบหลายเรื่องพร้อมกันไม่ได้', async () => {
    const k = await make()
    await stages(k.id, 'archived')
    await expect(payload.delete({ collection: 'knowledge', where: { id: { equals: k.id } }, user: u.boss, overrideAccess: false })).rejects.toThrow('ทีละเรื่อง')
    expect((await count(k.id))[0]).toBe(1)
  })
  it('ปิดบัญชี ลดบทบาท หรือไม่ตั้งค่า ลบไม่ได้', async () => {
    const k = await make()
    const as = (x: Any) => payload.delete({ collection: 'knowledge', id: k.id, user: { ...u.boss, ...x }, overrideAccess: false })
    await stages(k.id, 'archived')
    await expect(as({ active: false })).rejects.toThrow()
    await expect(as({ role: 'km-team' })).rejects.toThrow()
    process.env.KM_DELETE_USERNAME = ''
    await expect(del('boss', 'knowledge', k.id)).rejects.toThrow()
    process.env.KM_DELETE_USERNAME = `boss-${run}`
  })
  it('เปลี่ยน username เพื่อแอบอ้างไม่ได้', async () => {
    await payload.update({ collection: 'users', id: u.admin2.id, user: u.admin2, overrideAccess: false, data: { username: `boss-${run}` } as Any }).catch(() => null)
    expect((await payload.findByID({ collection: 'users', id: u.admin2.id })).username).toBe(`admin2-${run}`)
  })
  it('ไฟล์: ลบได้เฉพาะบัญชีนี้ และต้องไม่แนบอยู่', async () => {
    const data = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#1387c1' } }).png().toBuffer()
    const m: Any = await payload.create({ collection: 'media', user: u.writer, overrideAccess: false, data: { alt: 'x', accessLevel: 'center' } as Any, file: { data, mimetype: 'image/png', name: `ลบ-${run}.png`, size: data.length } })
    await expect(del('admin2', 'media', m.id)).rejects.toThrow()
    const k = await make({ attachments: [m.id] })
    await expect(del('boss', 'media', m.id)).rejects.toThrow('ใช้อยู่')
    await stages(k.id, 'archived')
    await del('boss', 'knowledge', k.id)
    await del('boss', 'media', m.id)
    expect((await payload.count({ collection: 'media', where: { id: { equals: m.id } } })).totalDocs).toBe(0)
  })
  it('ผู้ใช้ กลุ่มงาน หมวด แม่แบบ และบันทึก ยังลบไม่ได้แม้เป็นบัญชีนี้', async () => {
    const first = async (c: Any) => (await payload.find({ collection: c, limit: 1, depth: 0 })).docs[0].id as number
    for (const c of ['users', 'units', 'categories', 'templates', 'audit_logs']) await expect(del('boss', c, await first(c)), c).rejects.toThrow()
  })
})

describe('ไฟล์ที่ไม่มีเรื่องอ้างอิง', () => {
  it('ปุ่มลบจากรายการที่กรองไว้ย้ายเฉพาะไฟล์ที่เลือกลงถังขยะ', async () => {
    const selected = await media('selection-trash')
    const unselected = await media('selection-keep')
    const linked = await media('selection-linked')
    await newDraft({ attachments: [linked.id] })
    const result = await payload.update({
      collection: 'media',
      where: { and: [
        { or: [{ and: [{ unreferenced: { equals: 'true' } }] }] },
        { id: { in: [selected.id, linked.id] } },
      ] },
      user: u.boss, overrideAccess: false, data: { deletedAt: new Date().toISOString() },
    })
    expect(result.errors).toEqual([])
    expect(result.docs.map((doc) => doc.id)).toEqual([selected.id])
    expect((await payload.findByID({ collection: 'media', id: selected.id, trash: true })).deletedAt).toBeTruthy()
    for (const id of [unselected.id, linked.id]) {
      expect((await payload.findByID({ collection: 'media', id })).deletedAt).toBeFalsy()
    }
  })

  it('กรองร่วมกับเงื่อนไขเดิมและกันการลบไฟล์ที่เหลืออ้างอิงในประวัติเวอร์ชัน', async () => {
    const attachment = await media('history-attachment')
    const inline = await media('history-inline')
    const unused = await media('unreferenced')
    const k = await newDraft({ attachments: [attachment.id], body: uploadBody(inline.id) })
    const ids = [attachment.id, inline.id, unused.id]
    const where: Where = { or: [{ and: [{ unreferenced: { equals: 'true' } }, { id: { in: ids } }] }] }
    const filtered = () => payload.find({ collection: 'media', user: u.boss, overrideAccess: false, where, sort: 'id', depth: 0 })
    expect((await filtered()).docs.map((x) => x.id)).toEqual([unused.id])

    await payload.update({ collection: 'knowledge', id: k.id, draft: true, user: u.boss, overrideAccess: false, data: { attachments: [], body: null } })
    expect((await filtered()).docs.map((x) => x.id)).toEqual([unused.id])
    expect((await payload.count({ collection: 'media', where, user: u.boss, overrideAccess: false })).totalDocs).toBe(1)
    await expect(payload.find({ collection: 'media', user: u.writer, overrideAccess: false, where })).rejects.toThrow('เฉพาะผู้ดูแลระบบ')
    for (const id of [attachment.id, inline.id]) {
      await expect(del('boss', 'media', id)).rejects.toThrow('ประวัติเวอร์ชัน')
    }

    await del('boss', 'knowledge', k.id)
    expect((await filtered()).docs.map((x) => x.id)).toEqual(ids)
    await del('boss', 'media', inline.id)
    await expect(newDraft({ body: uploadBody(inline.id) })).rejects.toThrow('ถูกลบแล้ว')
  })

  it('ลบเป็นชุดได้เฉพาะบัญชีที่กำหนด ต้องยืนยันรายการ และตรวจซ้ำทุกไฟล์', async () => {
    const removable = await media('cleanup-remove')
    const reused = await media('cleanup-retain')
    const candidates = vi.spyOn(references, 'unreferencedMediaIds').mockResolvedValue([removable.id, reused.id])
    try {
      expect((await previewMediaCleanup(await cleanupReq('admin2'))).status).toBe(403)
      const { count, snapshot } = await (await previewMediaCleanup(await cleanupReq('boss'))).json()
      expect(count).toBe(2)
      expect((await deleteUnreferencedMedia(await cleanupReq('admin2', snapshot))).status).toBe(403)
      expect((await deleteUnreferencedMedia(await cleanupReq('boss', snapshot, 'http://elsewhere.test'))).status).toBe(403)
      candidates.mockResolvedValueOnce([removable.id])
      expect((await deleteUnreferencedMedia(await cleanupReq('boss', snapshot))).status).toBe(409)
      await newDraft({ body: uploadBody(reused.id) })
      const response = await deleteUnreferencedMedia(await cleanupReq('boss', snapshot))
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ deleted: 1, skipped: 1, failed: 0 })
      expect((await payload.findByID({ collection: 'media', id: removable.id, trash: true })).deletedAt).toBeTruthy()
      expect((await payload.findByID({ collection: 'media', id: reused.id })).id).toBe(reused.id)
    } finally {
      candidates.mockRestore()
    }
  })

  it('การฝังภาพและลบไฟล์พร้อมกันทำสำเร็จได้เพียงงานเดียว', async () => {
    const file = await media('concurrent-reference')
    const draft = await newDraft({})
    const [write, remove] = await Promise.allSettled([
      payload.update({
        collection: 'knowledge', id: draft.id, draft: true, user: u.boss, overrideAccess: false,
        data: { body: uploadBody(file.id) },
      }),
      del('boss', 'media', file.id),
    ])
    expect([write.status, remove.status].sort()).toEqual(['fulfilled', 'rejected'])
    const kept = await payload.findByID({ collection: 'media', id: file.id, disableErrors: true })
    expect(Boolean(kept)).toBe(write.status === 'fulfilled')
  })
})

describe('ถังขยะ', () => {
  const where = (id: number): Where => ({ and: [{ id: { equals: id } }, { deletedAt: { exists: true } }] })
  const deletedAt = () => new Date().toISOString()

  it('ให้เจ้าของย้ายและกู้คืนร่างตนเอง โดยผู้อื่นกู้คืนไม่ได้และเจ้าของลบถาวรไม่ได้', async () => {
    const draft = await payload.create({
      collection: 'knowledge', draft: true, user: u.writer, overrideAccess: false,
      data: { title: `ร่างของฉัน ${run}`, summary: 'ร่างที่บันทึกไว้', type: 'sop', category: cat },
    })
    const update = (who: string, data: { deletedAt: string | null; summary?: string }, trash = false) =>
      payload.update({ collection: 'knowledge', id: draft.id, user: u[who], overrideAccess: false, trash, data })

    await expect(update('reviewer', { deletedAt: deletedAt() })).rejects.toThrow()
    await expect(update('writer', { deletedAt: null, summary: 'พยายามแก้ฉบับที่ไม่ได้อยู่ในถังขยะ' }, true)).rejects.toThrow()
    await expect(update('writer', { deletedAt: deletedAt() })).resolves.toMatchObject({ deletedAt: expect.any(String), stage: 'draft' })
    expect(await payload.findByID({ collection: 'knowledge', id: draft.id, draft: true, user: u.writer, overrideAccess: false, disableErrors: true })).toBeNull()
    await expect(update('reviewer', { deletedAt: null }, true)).rejects.toThrow()
    await expect(payload.delete({ collection: 'knowledge', id: draft.id, trash: true, user: u.writer, overrideAccess: false })).rejects.toThrow()
    await expect(update('writer', { deletedAt: null, summary: 'พยายามแก้พร้อมกู้คืน' }, true))
      .resolves.toMatchObject({ deletedAt: null, stage: 'draft', _status: 'draft', summary: 'ร่างที่บันทึกไว้' })
  })

  it('เจ้าของย้ายร่างที่เปิดแก้ไขจากเรื่องที่เคยเผยแพร่ลงถังขยะไม่ได้', async () => {
    const doc = await payload.create({
      collection: 'knowledge', draft: true, user: u.writer, overrideAccess: false,
      data: { title: `เรื่องที่เผยแพร่ ${run}`, summary: 'สรุป', type: 'sop', category: cat },
    })
    await stages(doc.id, 'in_review', 'approved', 'published', 'draft')
    await expect(payload.update({
      collection: 'knowledge', id: doc.id, user: u.writer, overrideAccess: false, data: { deletedAt: deletedAt() },
    })).rejects.toThrow()
  })

  it('ย้ายร่าง เก็บเวอร์ชันและแหล่งที่มา กู้คืนด้วยผู้ดูแล และลบถาวรจากถังขยะ', async () => {
    const file = await media('trash-draft-attachment')
    const draft = await newDraft({ attachments: [file.id], body: uploadBody(file.id) })
    await payload.update({ collection: 'knowledge', id: draft.id, draft: true, user: u.boss, overrideAccess: false, data: { summary: 'ร่างฉบับล่าสุด' } })
    await payload.create({
      collection: 'source_refs', data: { ref: `sha256:${randomBytes(32).toString('hex')}`, label: 'file.pdf', knowledge: draft.id, createdBy: u.boss.id },
    })
    await expect(payload.update({ collection: 'knowledge', id: draft.id, user: u.writer, overrideAccess: false, data: { deletedAt: deletedAt() } })).rejects.toThrow()
    await payload.update({ collection: 'knowledge', id: draft.id, user: u.admin2, overrideAccess: false, data: { deletedAt: deletedAt() } })
    expect(await payload.findByID({ collection: 'knowledge', id: draft.id, draft: true, disableErrors: true })).toBeNull()
    const trash = await payload.findByID({ collection: 'knowledge', id: draft.id, trash: true, draft: true })
    expect(trash).toMatchObject({ deletedAt: expect.any(String), stage: 'draft', _status: 'draft', summary: 'ร่างฉบับล่าสุด' })
    expect(await payload.findByID({ collection: 'knowledge', id: draft.id, trash: true, user: u.km, overrideAccess: false, disableErrors: true })).toBeNull()
    expect((await payload.count({ collection: 'source_refs', where: { knowledge: { equals: draft.id } } })).totalDocs).toBe(1)
    await expect(del('boss', 'media', file.id)).rejects.toThrow('ประวัติเวอร์ชัน')

    const restored = await payload.update({
      collection: 'knowledge', where: where(draft.id), trash: true, user: u.admin2, overrideAccess: false,
      data: { deletedAt: null, _status: 'published' },
    })
    expect(restored.errors).toEqual([])
    expect((await payload.findByID({ collection: 'knowledge', id: draft.id, draft: true })).summary).toBe('ร่างฉบับล่าสุด')
    expect(restored.docs[0]).toMatchObject({ deletedAt: null, _status: 'draft', stage: 'draft' })

    await payload.update({ collection: 'knowledge', id: draft.id, user: u.boss, overrideAccess: false, data: { deletedAt: deletedAt() } })
    await expect(payload.delete({ collection: 'knowledge', where: where(draft.id), trash: true, user: u.admin2, overrideAccess: false })).rejects.toThrow()
    const removed = await payload.delete({ collection: 'knowledge', where: where(draft.id), trash: true, user: u.boss, overrideAccess: false })
    expect(removed.docs).toHaveLength(1)
    expect((await payload.findVersions({ collection: 'knowledge', trash: true, where: { parent: { equals: draft.id } } })).totalDocs).toBe(0)
  })

  it('ซ่อนไฟล์ในถังขยะ กู้คืนไฟล์เดิม และกันการนำไฟล์ในถังขยะไปฝัง', async () => {
    const file = await media('trash-media')
    const linked = await media('trash-media-linked')
    await newDraft({ attachments: [linked.id] })
    await expect(payload.update({ collection: 'media', id: linked.id, user: u.admin2, overrideAccess: false, data: { deletedAt: deletedAt() } })).rejects.toThrow('ยังใช้อยู่')
    await payload.update({ collection: 'media', id: file.id, user: u.admin2, overrideAccess: false, data: { deletedAt: deletedAt() } })
    expect(await payload.findByID({ collection: 'media', id: file.id, disableErrors: true })).toBeNull()
    expect(await payload.findByID({ collection: 'media', id: file.id, user: u.writer, trash: true, disableErrors: true, overrideAccess: false })).toBeNull()
    await expect(newDraft({ body: uploadBody(file.id) })).rejects.toThrow('ถูกลบแล้ว')
    const restored = await payload.update({
      collection: 'media', where: where(file.id), trash: true, user: u.admin2, overrideAccess: false, data: { deletedAt: null },
    })
    expect(restored.docs[0]).toMatchObject({ filename: file.filename, deletedAt: null })
    await payload.update({ collection: 'media', id: file.id, user: u.admin2, overrideAccess: false, data: { deletedAt: deletedAt() } })
    const removed = await payload.delete({ collection: 'media', where: where(file.id), trash: true, user: u.boss, overrideAccess: false })
    expect(removed.docs).toHaveLength(1)
    expect(await payload.findByID({ collection: 'media', id: file.id, trash: true, disableErrors: true })).toBeNull()
  })

  it('ซ่อนประวัติร่างจากเจ้าของขณะอยู่ในถังขยะ และกู้คืนเรื่องเลิกใช้โดยคงสถานะเดิม', async () => {
    const draft = await payload.create({
      collection: 'knowledge', draft: true, user: u.writer, overrideAccess: false,
      data: { title: `ร่างประวัติ ${run}`, summary: 'ทดสอบ', type: 'sop', category: cat },
    })
    const versions = () => payload.findVersions({
      collection: 'knowledge', trash: true, user: u.writer, overrideAccess: false, where: { parent: { equals: draft.id } },
    })
    expect((await versions()).totalDocs).toBeGreaterThan(0)
    await payload.update({ collection: 'knowledge', id: draft.id, user: u.admin2, overrideAccess: false, data: { deletedAt: deletedAt() } })
    expect((await versions()).totalDocs).toBe(0)

    const published = await make()
    await stages(published.id, 'archived')
    await payload.update({ collection: 'knowledge', id: published.id, user: u.admin2, overrideAccess: false, data: { deletedAt: deletedAt() } })
    const restored = await payload.update({
      collection: 'knowledge', where: where(published.id), trash: true, user: u.admin2, overrideAccess: false,
      data: { deletedAt: null, _status: 'draft' },
    })
    expect(restored.docs[0]).toMatchObject({ deletedAt: null, _status: 'published', stage: 'archived' })
  })
})
