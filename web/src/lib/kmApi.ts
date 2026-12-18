import config from '@payload-config'
import { createHash } from 'crypto'
import { getPayload, type Payload, type Where } from 'payload'
import type { Knowledge } from '../payload-types'
import { type Scope, verifyToken } from './apiTokens'
import { LIVE_WHERE, searchKnowledge } from './data'
import { toBlocks, toParts } from './markdown'
import { ACCESS_LEVELS, TYPES } from './options'
import { logSearch } from './searchLog'
import { recordView } from './stats'

/** KM API สำหรับ km-gsic-mcp: อ่านอย่างเดียว สิทธิ์ตัดสินที่ Payload แล้วจำกัดชั้นข้อมูลของช่องทางอีกชั้น */
export class ApiFail extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
export const bad = (m: string) => new ApiFail(400, 'bad_request', m)
const DAY = 86400_000
const GRACE = 90 * DAY

/** เพดานชั้นข้อมูลของช่องทาง ไม่ตั้งค่า = สาธารณะเท่านั้น */
export const levels = () => {
  const l = (process.env.KM_MCP_LEVELS ?? 'public').split(',').map((x) => x.trim())
  return ACCESS_LEVELS.map((x) => x.value).filter((v) => l.includes(v))
}
/** ตั้งค่าผิด = ไม่ส่งอะไรเลย */
export const readable = (): Where => (levels().length ? { accessLevel: { in: levels() } } : { id: { equals: 0 } })
const channelWhere = (): Where[] => [
  readable(),
  { or: [{ reviewDue: { exists: false } }, { reviewDue: { greater_than: new Date(Date.now() - GRACE).toISOString() } }] },
]
const status = (k: Knowledge) => (k.stage === 'review_due' || (k.reviewDue && new Date(k.reviewDue) <= new Date()) ? 'review_due' : 'current')
export const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)
export const pack = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')
export const unpack = (s: string): Record<string, unknown> => {
  try {
    const v = JSON.parse(Buffer.from(s, 'base64url').toString())
    if (v && typeof v === 'object') return v
  } catch {}
  throw bad('cursor ใช้ไม่ได้ เริ่มใหม่โดยไม่ใส่ cursor')
}
const rel = <T extends object>(v: unknown) => (v && typeof v === 'object' ? (v as T) : null)
const meta = (k: Knowledge) => {
  const c = rel<{ slug: string; name: string }>(k.category)
  const u = rel<{ code: string; name: string }>(k.ownerUnit)
  return {
    id: k.shortId!,
    title: k.title,
    type: k.type,
    type_label: TYPES.find((t) => t.value === k.type)?.label ?? k.type,
    category: c && { slug: c.slug, name: c.name },
    unit: u && { code: u.code, name: u.name },
    summary: k.summary,
    updated_at: k.updatedAt,
    review_status: status(k),
    url: `${process.env.APP_URL}/k/${k.shortId}`,
  }
}
export type ApiCtx = Parameters<typeof searchKnowledge>[0]
type Ctx = Parameters<typeof searchKnowledge>[0]

export async function apiSearch(ctx: Ctx, p: URLSearchParams) {
  for (const k of p.keys()) if (!['query', 'type', 'category', 'unit', 'year', 'limit', 'cursor'].includes(k)) throw bad(`ไม่รู้จักพารามิเตอร์ ${k.slice(0, 30)}`)
  const s = (k: string) => (p.get(k) ?? '').trim()
  const q = s('query')
  if (!q || q.length > 200) throw bad('query ต้องยาว 1-200 ตัวอักษร')
  const limit = s('limit') ? Number(s('limit')) : 5
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw bad('limit ต้องเป็น 1-20')
  const where = channelWhere()
  if (s('type')) {
    if (!TYPES.some((t) => t.value === s('type'))) throw bad(`type ต้องเป็นหนึ่งใน: ${TYPES.map((t) => `${t.value} (${t.label})`).join(', ')}`)
    where.push({ type: { equals: s('type') } })
  }
  if (s('category')) {
    const all = (await ctx.payload.find({ collection: 'categories', pagination: false, depth: 0 })).docs
    const c = all.find((x) => x.slug === s('category') || x.name === s('category'))
    if (!c) throw bad(`category ต้องเป็นหนึ่งใน: ${all.map((x) => `${x.slug} (${x.name})`).join(', ')}`)
    where.push({ category: { equals: c.id } })
  }
  if (s('unit')) {
    const all = (await ctx.payload.find({ collection: 'units', pagination: false, depth: 0 })).docs
    const u = all.find((x) => [x.code, x.abbr, x.name].includes(s('unit')))
    if (!u) throw bad(`unit ต้องเป็นหนึ่งใน: ${all.map((x) => `${x.code} (${x.name})`).join(', ')}`)
    where.push({ ownerUnit: { equals: u.id } })
  }
  if (s('year')) {
    const y = Number(s('year'))
    const ce = y >= 2400 ? y - 543 : y
    if (!Number.isInteger(ce) || ce < 2000 || ce > 2100) throw bad('year ใส่เป็น พ.ศ. หรือ ค.ศ. เช่น 2569')
    const from = (n: number) => new Date(`${n}-01-01T00:00:00+07:00`).toISOString()
    where.push({ publishedAt: { greater_than_equal: from(ce) } }, { publishedAt: { less_than: from(ce + 1) } })
  }
  // cursor ใช้ได้กับคำค้นและตัวกรองชุดเดิมเท่านั้น
  const key = sha(JSON.stringify([q, s('type'), s('category'), s('unit'), s('year'), limit]))
  let page = 1
  if (s('cursor')) {
    const c = unpack(s('cursor'))
    if (c.k !== key || !Number.isInteger(c.p) || (c.p as number) < 1 || (c.p as number) > 1000) throw bad('cursor ไม่ตรงกับคำค้นหรือตัวกรอง เริ่มใหม่โดยไม่ใส่ cursor')
    page = c.p as number
  }
  const r = await searchKnowledge(ctx, q, where, page, limit)
  if (page === 1) await logSearch(ctx.payload, q, r.total, 'mcp')
  return { items: r.docs.map(meta), total: r.total, match: r.mode, next_cursor: page < r.pages ? pack({ p: page + 1, k: key }) : null }
}

export async function apiRead(ctx: Ctx, id: string, cursor: string | null) {
  const gone = new ApiFail(404, 'not_found', 'ไม่พบความรู้นี้')
  if (!/^[2-9A-HJ-NP-Z]{4,12}$/.test(id)) throw gone
  const k = (
    await ctx.payload.find({
      collection: 'knowledge', user: ctx.user, overrideAccess: false, depth: 2, limit: 1,
      where: { and: [LIVE_WHERE, { shortId: { equals: id } }, ...channelWhere()] },
    })
  ).docs[0]
  if (!k) throw gone
  const version = sha(`${k.id}:${k.updatedAt}`)
  const parts = toParts(toBlocks(k.body, { levels: levels(), base: process.env.APP_URL ?? '' }))
  let n = 0
  if (cursor) {
    const c = unpack(cursor)
    if (c.i !== k.shortId || !Number.isInteger(c.n) || (c.n as number) < 1) throw bad('cursor ไม่ใช่ของความรู้นี้')
    if (c.v !== version || (c.n as number) >= parts.length) throw new ApiFail(409, 'changed', 'ความรู้นี้ถูกปรับปรุงระหว่างอ่าน เริ่มอ่านใหม่โดยไม่ใส่ cursor')
    n = c.n as number
  } else if (ctx.user) await recordView(ctx.payload, k, Number(ctx.user.id), 'mcp').catch(() => false) // นับเมื่อเริ่มอ่าน ไม่นับตอนถัดไป
  return {
    ...meta(k),
    version,
    published_at: k.publishedAt ?? null,
    review_due: k.reviewDue ?? null,
    datasets: (k.datasets ?? []).map((d) => ({ title: d.title, ref: d.ref })),
    part: n + 1,
    parts: parts.length,
    markdown: parts[n],
    next_cursor: n + 1 < parts.length ? pack({ i: k.shortId, n: n + 1, v: version }) : null,
  }
}

// นับในหน่วยความจำของเครื่องเดียว ถ้าขยายเป็นหลายเครื่องต้องย้ายไป Redis
const hits = new Map<number, number[]>()
export const PER_MINUTE = 60
export function limited(tokenId: number, now = Date.now()) {
  const recent = (hits.get(tokenId) ?? []).filter((t) => now - t < 60_000)
  if (recent.length < PER_MINUTE) recent.push(now)
  else return true
  hits.set(tokenId, recent)
  return false
}

/** ตรวจโทเคน จำกัดความถี่ เรียกงาน แล้วบันทึก audit โดยไม่เก็บคำค้นหรือเนื้อหา */
export async function handle(req: Request, action: string, run: (ctx: Ctx) => Promise<{ body: object; target: string }>, scope: Scope = 'read') {
  const reply = (body: object, st = 200, extra: Record<string, string> = {}) => Response.json(body, { status: st, headers: { 'Cache-Control': 'no-store', ...extra } })
  const fail = (e: ApiFail, extra = {}) => reply({ error: { code: e.code, message: e.message } }, e.status, extra)
  let payload: Payload | undefined
  let auth: Awaited<ReturnType<typeof verifyToken>> = null
  const log = async (statusCode: number, target?: string) => {
    if (!payload || !auth) return
    try {
      await payload.create({
        collection: 'audit_logs',
        data: { actor: auth.user.id, channel: 'mcp', action, target, tokenId: auth.id, tokenName: auth.name, statusCode },
      })
    } catch {
      payload.logger.error(`KM API: unable to record audit for ${action} (${statusCode})`)
    }
  }
  try {
    payload = await getPayload({ config })
    auth = await verifyToken(payload, req.headers.get('authorization'))
    if (!auth) return fail(new ApiFail(401, 'unauthorized', 'โทเคนใช้ไม่ได้หรือหมดอายุ'), { 'WWW-Authenticate': 'Bearer' })
    if (scope === 'draft' && auth.scope !== 'draft') throw new ApiFail(403, 'scope', 'โทเคนนี้อ่านได้อย่างเดียว ออกโทเคนแบบเขียนร่างก่อน')
    if (limited(auth.id)) return fail(new ApiFail(429, 'rate_limited', 'เรียกถี่เกินไป รอสักครู่แล้วลองใหม่'), { 'Retry-After': '60' })
    const r = await run({ payload, user: auth.user as unknown as Ctx['user'] })
    await log(200, r.target)
    return reply(r.body)
  } catch (e) {
    if (e instanceof ApiFail) {
      await log(e.status)
      return fail(e)
    }
    payload?.logger.error(`KM API: ${(e as Error).message}`)
    await log(500)
    return fail(new ApiFail(500, 'server_error', 'ระบบขัดข้อง ลองใหม่ภายหลัง'))
  }
}

/** อ่าน JSON ที่ส่งมา จำกัดขนาดก่อนแปลง */
export async function jsonBody(req: Request, maxBytes = 100_000): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) throw bad('ต้องส่งเป็น application/json')
  const tooLarge = new ApiFail(413, 'too_large', 'ข้อมูลใหญ่เกินไป')
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge
  const reader = req.body?.getReader()
  if (!reader) throw bad('JSON ไม่ถูกต้อง')
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > (maxBytes === 100_000 ? maxBytes * 4 : maxBytes)) {
        await reader.cancel().catch(() => {})
        throw tooLarge
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const text = Buffer.concat(chunks, size).toString('utf8')
  if (text.length > maxBytes) throw tooLarge
  try {
    const v = JSON.parse(text)
    if (v && typeof v === 'object' && !Array.isArray(v)) return v
  } catch {}
  throw bad('JSON ไม่ถูกต้อง')
}
