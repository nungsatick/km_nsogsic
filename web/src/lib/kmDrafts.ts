import { APIError, commitTransaction, createLocalReq, initTransaction, killTransaction, type Where } from 'payload'
import type { Knowledge } from '../payload-types'
import { hasRole } from '../access'
import { findSecrets, fromMarkdown } from './fromMarkdown'
import { contextOf, FLOW } from './flow'
import { ApiFail, type ApiCtx, bad, levels, pack, readable, sha, unpack } from './kmApi'
import { toBlocks, toParts } from './markdown'
import { ACCESS_LEVELS, TYPES } from './options'

/** ส่วนเขียนร่างของ KM API: สร้างหรือต่อเติมร่างเท่านั้น การตรวจและเผยแพร่ทำโดยคนในหลังบ้าน */
type Body = Record<string, unknown>
/** เลขเคส หรือ sha256 ของไฟล์เอกสาร */
const CASE = /^GDC-\d{4}-\d{6}$/
const FILE = /^sha256:[0-9a-f]{64}$/
type Source = { ref: string; label: string }
const MAX_MD = 18_000
const only = (b: Body, keys: string[]) => {
  for (const k of Object.keys(b)) if (!keys.includes(k)) throw bad(`ไม่รู้จักข้อมูล ${k.slice(0, 30)}`)
}
const str = (b: Body, k: string, max: number, min = 1) => {
  const v = typeof b[k] === 'string' ? (b[k] as string).trim() : ''
  if (v.length < min || v.length > max) throw bad(`${k} ต้องยาว ${min}-${max} ตัวอักษร`)
  return v
}
const refList = (v: unknown): string[] => {
  if (!Array.isArray(v) || !v.length || v.length > 100 || !v.every((x) => typeof x === 'string' && (CASE.test(x) || FILE.test(x)))) throw bad('refs ต้องเป็นเลขเคสแบบ GDC-2026-000001 หรือ sha256: ของไฟล์ จำนวน 1-100 รายการ')
  return [...new Set(v as string[])]
}
const sources = (v: unknown): Source[] => {
  if (!Array.isArray(v) || !v.length || v.length > 30) throw bad('sources ต้องมี 1-30 รายการ')
  const list = v.map((x): Source => {
    const { ref, label, ...rest } = (x ?? {}) as Record<string, unknown>
    if (typeof ref !== 'string' || Object.keys(rest).length) throw bad('sources แต่ละรายการต้องมี ref และ label เท่านั้น')
    if (CASE.test(ref)) return { ref, label: ref }
    const name = typeof label === 'string' ? label.trim() : ''
    if (!FILE.test(ref) || !name || name.length > 200 || /[\r\n\\/]/.test(name)) throw bad('เอกสารต้องมี ref เป็น sha256: และ label เป็นชื่อไฟล์ (ไม่มีเส้นทาง)')
    return { ref, label: name }
  })
  return [...new Map(list.map((x) => [x.ref, x])).values()]
}
// อักขระควบคุมที่มองไม่เห็น ยกเว้นขึ้นบรรทัดและแท็บ
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const clean = (...s: string[]) => {
  if (s.some((x) => CONTROL.test(x))) throw bad('ข้อความมีอักขระควบคุมที่มองไม่เห็น ให้ตัดออกแล้วส่งใหม่')
  const f = findSecrets(s.join('\n'))
  if (f.length) throw new ApiFail(400, 'sensitive', `พบ${f.join(' ')} ให้ตัดออกหรือแทนด้วยคำเช่น <IP> แล้วส่งใหม่`)
}
const gone = () => new ApiFail(404, 'not_found', 'ไม่พบความรู้นี้ หรือไม่มีสิทธิ์แก้ไข')
const level = (v: string) => ACCESS_LEVELS.find((x) => x.value === v)?.label ?? v
const adminUrl = (id: number) => `${process.env.APP_URL}/admin/collections/knowledge/${id}`

/** ฉบับล่าสุด (รวมร่าง) ที่ผู้ใช้แก้ได้ และอยู่ในชั้นที่ช่องทางนี้ส่งได้ */
async function editable({ payload, user }: ApiCtx, where: Where, limit = 20) {
  const r = await payload.find({ collection: 'knowledge', draft: true, user, overrideAccess: false, depth: 1, limit, sort: '-updatedAt', where: { and: [where, readable()] } })
  return r.docs
}
async function one(ctx: ApiCtx, id: string): Promise<Knowledge> {
  if (!/^[2-9A-HJ-NP-Z]{4,12}$/.test(id)) throw gone()
  const k = (await editable(ctx, { shortId: { equals: id } }, 1))[0]
  if (!k) throw gone()
  // อ่านได้ไม่ได้แปลว่าแก้ได้ ตรวจกติกาแก้ไขของ Payload ด้วย
  if (!(await canUpdate(ctx, k.id))) throw gone()
  return k
}
async function canUpdate({ payload, user }: ApiCtx, id: number) {
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  const w = await payload.collections.knowledge.config.access.update({ req, id })
  if (typeof w === 'boolean') return w
  return (await payload.find({ collection: 'knowledge', draft: true, depth: 0, limit: 1, where: { and: [{ id: { equals: id } }, w as Where] } })).totalDocs > 0
}
const version = (k: Knowledge) => sha(`${k.id}:${k.updatedAt}`)
const view = async (ctx: ApiCtx, k: Knowledge) => ({
  id: k.shortId!,
  title: k.title,
  stage: k.stage!,
  type: k.type,
  summary: k.summary ?? '',
  access_level: level(k.accessLevel),
  updated_at: k.updatedAt,
  version: version(k),
  sources: (await ctx.payload.find({ collection: 'source_refs', where: { knowledge: { equals: k.id } }, depth: 0, pagination: false, sort: 'label' })).docs.map((r) => ({ ref: r.ref, label: r.label })),
  edit_url: adminUrl(k.id),
})

export async function checkSources(ctx: ApiCtx, b: Body) {
  only(b, ['refs'])
  const list = refList(b.refs)
  const found = (await ctx.payload.find({ collection: 'source_refs', where: { ref: { in: list } }, depth: 0, pagination: false })).docs
  const ids = [...new Set(found.map((f) => f.knowledge as number))]
  const seen = new Map((ids.length ? await editable(ctx, { id: { in: ids } }, 100) : []).map((k) => [k.id, k]))
  return {
    recorded: found.map((f) => ({ ref: f.ref, label: f.label, id: seen.get(f.knowledge as number)?.shortId ?? null, title: seen.get(f.knowledge as number)?.title ?? null })),
    new: list.filter((r) => !found.some((f) => f.ref === r)),
  }
}

export async function listDrafts(ctx: ApiCtx, p: URLSearchParams) {
  const q = (p.get('query') ?? '').trim()
  if (q.length > 200) throw bad('query ยาวไม่เกิน 200 ตัวอักษร')
  const words = q.split(/\s+/).filter(Boolean).slice(0, 8)
  const any: Where[] = words.flatMap((w) => ['title', 'summary'].map((f): Where => ({ [f]: { contains: w } })))
  const docs = await editable(ctx, { and: [{ stage: { in: ['draft', 'in_review', 'approved'] } }, ...(any.length ? [{ or: any }] : [])] })
  return { items: await Promise.all(docs.map((k) => view(ctx, k))) }
}

export async function readDraft(ctx: ApiCtx, id: string, cursor: string | null) {
  const k = await one(ctx, id)
  const parts = toParts(toBlocks(k.body, { levels: levels(), base: process.env.APP_URL ?? '' }))
  let n = 0
  if (cursor) {
    const c = unpack(cursor)
    if (c.i !== k.shortId || !Number.isInteger(c.n) || (c.n as number) < 1) throw bad('cursor ไม่ใช่ของร่างนี้')
    if (c.v !== version(k) || (c.n as number) >= parts.length) throw new ApiFail(409, 'changed', 'ร่างถูกแก้ระหว่างอ่าน เริ่มอ่านใหม่โดยไม่ใส่ cursor')
    n = c.n as number
  }
  return { ...(await view(ctx, k)), part: n + 1, parts: parts.length, markdown: parts[n], next_cursor: n + 1 < parts.length ? pack({ i: k.shortId, n: n + 1, v: version(k) }) : null }
}

const sourceLine = (list: Source[]) => fromMarkdown(`แหล่งที่มา: ${list.map((x) => `\`${x.label.replace(/`/g, '')}\``).join(' ')}`)
/** ทำในธุรกรรมเดียว แหล่งที่มาซ้ำหรือผิดพลาด = ไม่มีอะไรถูกบันทึก */
async function transact<T>(ctx: ApiCtx, list: Source[], run: (req: Awaited<ReturnType<typeof createLocalReq>>) => Promise<{ kid: number; value: T }>): Promise<T> {
  const req = await createLocalReq({ user: ctx.user ?? undefined }, ctx.payload)
  await initTransaction(req)
  try {
    const { kid, value } = await run(req)
    for (const s of list) await ctx.payload.create({ collection: 'source_refs', data: { ...s, knowledge: kid, createdBy: ctx.user!.id as number }, req })
    await commitTransaction(req)
    return value
  } catch (e) {
    await killTransaction(req)
    const dup = !list.length ? [] : (await ctx.payload.find({ collection: 'source_refs', where: { ref: { in: list.map((x) => x.ref) } }, depth: 0, pagination: false })).docs
    if (dup.length) throw new ApiFail(409, 'recorded', `บันทึกไปแล้ว: ${dup.map((d) => d.label).join(', ')} ไม่มีอะไรถูกบันทึกในครั้งนี้`)
    if (e instanceof ApiFail) throw e
    if (e instanceof APIError && e.status === 423) throw new ApiFail(409, 'locked', 'มีคนกำลังแก้เรื่องนี้อยู่ในหลังบ้าน ลองใหม่ภายหลัง')
    if (e instanceof APIError && e.status < 500) throw new ApiFail(e.status === 403 ? 403 : 400, 'rejected', e.message)
    throw e
  }
}

export async function createDraft(ctx: ApiCtx, b: Body) {
  only(b, ['title', 'summary', 'type', 'category', 'markdown', 'sources'])
  if (!hasRole(ctx.user, 'contributor', 'reviewer', 'km-team')) throw new ApiFail(403, 'forbidden', 'บัญชีนี้ไม่มีสิทธิ์เขียนความรู้')
  const title = str(b, 'title', 200, 5)
  const summary = str(b, 'summary', 300, 5)
  const md = str(b, 'markdown', MAX_MD, 20)
  const list = sources(b.sources)
  const type = str(b, 'type', 40)
  if (!TYPES.some((t) => t.value === type)) throw bad(`type ต้องเป็นหนึ่งใน: ${TYPES.map((t) => `${t.value} (${t.label})`).join(', ')}`)
  const cats = (await ctx.payload.find({ collection: 'categories', pagination: false, depth: 0 })).docs
  const cat = cats.find((c) => c.slug === b.category || c.name === b.category)
  if (!cat) throw bad(`category ต้องเป็นหนึ่งใน: ${cats.map((c) => `${c.slug} (${c.name})`).join(', ')}`)
  clean(title, summary, md, ...list.map((x) => x.label))
  const body = { root: { type: 'root', version: 1, direction: 'ltr', format: '', indent: 0, children: [...fromMarkdown(md), ...sourceLine(list)] } }
  const id = await transact(ctx, list, async (req) => {
    const k = await ctx.payload.create({
      collection: 'knowledge', req, user: ctx.user, overrideAccess: false, draft: true,
      data: { title, summary, type, category: cat.id, accessLevel: 'center', aiAssisted: true, body } as never,
    })
    return { kid: k.id, value: k.id }
  })
  return view(ctx, await ctx.payload.findByID({ collection: 'knowledge', id, draft: true, depth: 0 }))
}

export async function appendDraft(ctx: ApiCtx, id: string, b: Body) {
  only(b, ['version', 'markdown', 'sources'])
  const list = sources(b.sources)
  const md = b.markdown == null ? '' : str(b, 'markdown', MAX_MD, 20)
  clean(md, ...list.map((x) => x.label))
  const k = await one(ctx, id)
  if (b.version !== version(k)) throw new ApiFail(409, 'changed', 'เรื่องนี้ถูกแก้หลังจากที่อ่าน อ่านใหม่ด้วย km_get_draft ก่อน')
  const stage = k.stage ?? 'draft'
  if (md && (stage === 'in_review' || stage === 'approved')) throw new ApiFail(409, 'in_review', 'เรื่องนี้อยู่ระหว่างตรวจ เพิ่มเนื้อหาไม่ได้ ให้ผู้ตรวจส่งกลับเป็นร่างก่อน')
  if (stage === 'archived') throw new ApiFail(409, 'archived', 'เรื่องนี้เลิกใช้แล้ว')
  if (md && stage !== 'draft' && !FLOW[stage]?.draft?.(contextOf(ctx.user, k))) throw gone()
  const now = await transact(ctx, list, async (req) => {
    if (md) {
      const raw = await ctx.payload.findByID({ collection: 'knowledge', id: k.id, draft: true, depth: 0, req })
      const root = (raw.body as { root?: { children?: unknown[] } } | null)?.root
      const body = { root: { type: 'root', version: 1, direction: 'ltr', format: '', indent: 0, ...root, children: [...(root?.children ?? []), ...fromMarkdown(md), ...sourceLine(list)] } }
      await ctx.payload.update({ collection: 'knowledge', id: k.id, req, user: ctx.user, overrideAccess: false, overrideLock: false, draft: true, data: { body, aiAssisted: true, ...(stage !== 'draft' && { stage: 'draft' }) } as never })
    }
    return { kid: k.id, value: k.id }
  })
  return view(ctx, await ctx.payload.findByID({ collection: 'knowledge', id: now, draft: true, depth: 0 }))
}

type Slot = { get: () => string; set: (v: string) => void; code: boolean }
/** ข้อความที่แทนได้ในเนื้อหา: ตัวอักษรปกติและบล็อกโค้ด ไม่รวมลิงก์ รูป และไฟล์แนบ */
function slots(n: unknown, out: Slot[] = []): Slot[] {
  if (Array.isArray(n)) n.forEach((x) => slots(x, out))
  else if (n && typeof n === 'object') {
    const o = n as Record<string, unknown>
    if (o.type === 'text' && typeof o.text === 'string') out.push({ get: () => o.text as string, set: (v) => { o.text = v }, code: false })
    else if (o.blockType === 'code' && typeof o.code === 'string') out.push({ get: () => o.code as string, set: (v) => { o.code = v }, code: true })
    else Object.values(o).forEach((x) => slots(x, out))
  }
  return out
}
const pairs = (v: unknown) => {
  if (!Array.isArray(v) || !v.length || v.length > 20) throw bad('replacements ต้องมี 1-20 รายการ')
  return v.map((x) => {
    const { find, replace, ...rest } = (x ?? {}) as Record<string, unknown>
    if (typeof find !== 'string' || typeof replace !== 'string' || Object.keys(rest).length) throw bad('replacements แต่ละรายการต้องมี find และ replace เท่านั้น')
    if (find.trim().length < 2 || find.length > 1000 || replace.length > 2000 || find === replace) throw bad('find ต้องยาว 2-1000 ตัวอักษร replace ไม่เกิน 2000 และต้องต่างกัน')
    return { find: find.replace(/\r\n/g, '\n'), replace: replace.replace(/\r\n/g, '\n') }
  })
}

/** แทนคำในชื่อ สรุป และเนื้อหา ทุกคำต้องพบ ไม่เช่นนั้นไม่มีอะไรถูกบันทึก ถ้าเผยแพร่แล้วเปิดร่างใหม่ ฉบับเผยแพร่คงเดิม */
export async function replaceDraft(ctx: ApiCtx, id: string, b: Body) {
  only(b, ['version', 'replacements'])
  const list = pairs(b.replacements)
  clean(...list.map((x) => x.replace))
  const k = await one(ctx, id)
  if (b.version !== version(k)) throw new ApiFail(409, 'changed', 'เรื่องนี้ถูกแก้หลังจากที่อ่าน อ่านใหม่ด้วย km_get_draft ก่อน')
  const stage = k.stage ?? 'draft'
  if (stage === 'in_review' || stage === 'approved') throw new ApiFail(409, 'in_review', 'เรื่องนี้อยู่ระหว่างตรวจ แก้ไม่ได้ ให้ผู้ตรวจส่งกลับเป็นร่างก่อน')
  if (stage === 'archived') throw new ApiFail(409, 'archived', 'เรื่องนี้เลิกใช้แล้ว')
  if (stage !== 'draft' && !FLOW[stage]?.draft?.(contextOf(ctx.user, k))) throw gone()
  const counts = await transact(ctx, [], async (req) => {
    const raw = await ctx.payload.findByID({ collection: 'knowledge', id: k.id, draft: true, depth: 0, req })
    const doc = { title: raw.title, summary: raw.summary ?? '', body: structuredClone(raw.body) }
    const all: Slot[] = [
      { get: () => doc.title, set: (v) => { doc.title = v }, code: false },
      { get: () => doc.summary, set: (v) => { doc.summary = v }, code: false },
      ...slots(doc.body),
    ]
    const text = () => all.map((x) => x.get()).join('\n')
    const before = findSecrets(text())
    const n = list.map(({ find, replace }) => {
      let c = 0
      for (const s of all) {
        const bits = s.get().split(find)
        if (bits.length === 1) continue
        if (!s.code && /[\n\t]/.test(replace)) throw bad('นอกบล็อกโค้ดแทนด้วยข้อความหลายบรรทัดไม่ได้')
        c += bits.length - 1
        s.set(bits.join(replace))
      }
      if (!c) throw new ApiFail(400, 'no_match', `ไม่พบ "${find.slice(0, 60)}" ในชื่อ สรุป หรือเนื้อหา (คำที่คร่อมตัวหนาหรือลิงก์ต้องแยกแทน) ไม่มีอะไรถูกบันทึก`)
      return c
    })
    if (doc.title.trim().length < 5 || doc.title.length > 200 || doc.summary.length > 300) throw bad('ชื่อต้องยาว 5-200 และสรุปไม่เกิน 300 ตัวอักษรหลังแทนคำ')
    if (all.some((s) => s.code && s.get().length > 20_000)) throw bad('บล็อกโค้ดยาวเกิน 20,000 ตัวอักษรหลังแทนคำ')
    const found = findSecrets(text()).filter((x) => !before.includes(x))
    if (found.length) throw new ApiFail(400, 'sensitive', `หลังแทนคำพบ${found.join(' ')} ให้แทนด้วยคำเช่น <IP>`)
    await ctx.payload.update({ collection: 'knowledge', id: k.id, req, user: ctx.user, overrideAccess: false, overrideLock: false, draft: true, data: { ...doc, aiAssisted: true, ...(stage !== 'draft' && { stage: 'draft' }) } as never })
    return { kid: k.id, value: n }
  })
  return { ...(await view(ctx, await ctx.payload.findByID({ collection: 'knowledge', id: k.id, draft: true, depth: 0 }))), counts }
}
