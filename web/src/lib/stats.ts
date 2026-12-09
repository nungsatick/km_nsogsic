import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload, Where } from 'payload'
import type { Rating } from '../payload-types'
import { idOf } from '../access'

/** คะแนน 5 ดาวและสถิติการอ่าน ตามพิมพ์เขียวส่วน "คะแนน 5 ดาวและสถิติการอ่าน"
 *  นับด้วย SQL ตรงเพราะต้องเพิ่มค่าแบบ atomic และรวมยอดหลายเรื่องในคำสั่งเดียว */

type Row = Record<string, unknown>
type Db = { drizzle: { execute: (q: ReturnType<typeof sql>) => Promise<{ rows: Row[] }> } }
const run = async (payload: Payload, q: ReturnType<typeof sql>) => (await (payload.db as unknown as Db).drizzle.execute(q)).rows

export const CHANNELS = ['web', 'embed', 'mcp'] as const
export type Channel = (typeof CHANNELS)[number]
export const SAME_VIEW_MINUTES = 30
export const KEEP_EVENTS_DAYS = 90
export const MIN_RATINGS_SHOWN = 3

type K = { id: number; owner?: unknown; authors?: unknown; collaborators?: unknown; approvedBy?: unknown; edition?: number | null }
const ids = (v: unknown) => (Array.isArray(v) ? v.map(idOf) : [])

/** เจ้าของ ผู้ร่วมเขียน ผู้เขียนรอบนี้ และผู้ตรวจที่รับรอง ถือเป็นคนในของเรื่องนั้น */
export const isInsider = (userId: number | undefined, k: K) =>
  userId != null && [idOf(k.owner), idOf(k.approvedBy), ...ids(k.authors), ...ids(k.collaborators)].includes(userId)

export const editionOf = (k: Pick<K, 'edition'>) => Math.max(1, Number(k.edition) || 1)

type ViewDb = Pick<PostgresAdapter['drizzle'], 'execute'>

/** บันทึกการเปิดอ่าน 1 ครั้ง คืน false ถ้าไม่นับ (คนในของเรื่อง หรือเปิดซ้ำภายใน 30 นาที) */
export async function recordView(payload: Payload, k: K, userId: number | null, channel: Channel): Promise<boolean> {
  if (userId != null && isInsider(userId, k)) return false
  const db = (payload.db as unknown as Pick<PostgresAdapter, 'drizzle'>).drizzle

  const write = async (connection: ViewDb) => {
    const allow = userId == null ? sql`TRUE` : sql`NOT EXISTS (
      SELECT 1 FROM view_events e WHERE e.knowledge_id = ${k.id} AND e.user_id = ${userId}
        AND e.at > statement_timestamp() - make_interval(mins => ${SAME_VIEW_MINUTES})
    )`
    const newReader = userId == null ? sql`0` : sql`CASE WHEN EXISTS (
      SELECT 1 FROM view_events e WHERE e.knowledge_id = ${k.id} AND e.user_id = ${userId}
        AND e.channel = ${channel} AND e.at >= date_trunc('day', event.at, 'Asia/Bangkok')
        AND e.at <= event.at
    ) THEN 0 ELSE 1 END`
    const { rows } = await connection.execute(sql`
      WITH event AS (
        INSERT INTO view_events (knowledge_id, user_id, channel, at)
        SELECT ${k.id}, ${userId}, ${channel}, statement_timestamp() WHERE ${allow}
        RETURNING at
      )
      INSERT INTO view_stats (knowledge_id, day, channel, views, readers)
      SELECT ${k.id}, to_char(event.at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'), ${channel}, 1, ${newReader} FROM event
      ON CONFLICT (knowledge_id, day, channel) DO UPDATE
        SET views = view_stats.views + 1, readers = view_stats.readers + EXCLUDED.readers, updated_at = now()
      RETURNING 1`)
    return rows.length > 0
  }

  const counted = userId == null ? await write(db) : await db.transaction(async (tx) => {
    // ล็อกคู่เรื่องและผู้อ่านข้ามทุกช่องทาง ใช้คำสั่งถัดไปเพื่ออ่าน snapshot หลังได้ล็อกแล้ว
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${k.id}::integer, ${userId}::integer)`)
    return write(tx)
  }, { isolationLevel: 'read committed' })
  if (counted && Math.random() < 0.02) await pruneViews(payload)
  return counted
}

/** ลบการเปิดอ่านรายคนที่เก่ากว่า 90 วัน ยอดรวมรายวันยังอยู่ */
export const pruneViews = (payload: Payload) =>
  run(payload, sql`DELETE FROM view_events WHERE at < now() - make_interval(days => ${KEEP_EVENTS_DAYS})`)

export type Brief = { views: number; avg: number | null; ratings: number }

/** ยอดอ่านและดาวเฉลี่ยของหลายเรื่อง สำหรับการ์ดในรายการ (ดาวแสดงเมื่อมีผู้ให้คะแนนตั้งแต่ 3 คน) */
export async function briefs(payload: Payload, knowledgeIds: number[]): Promise<Map<number, Brief>> {
  const out = new Map<number, Brief>()
  if (!knowledgeIds.length) return out
  const list = sql.join(knowledgeIds.map((i) => sql`${i}`), sql`, `)
  const [views, stars] = await Promise.all([
    run(payload, sql`SELECT knowledge_id AS id, sum(views)::int AS n FROM view_stats WHERE knowledge_id IN (${list}) GROUP BY 1`),
    run(payload, sql`SELECT knowledge_id AS id, count(*)::int AS n, avg(stars)::float AS avg FROM ratings WHERE knowledge_id IN (${list}) GROUP BY 1`),
  ])
  for (const i of knowledgeIds) out.set(i, { views: 0, avg: null, ratings: 0 })
  for (const r of views) out.get(Number(r.id))!.views = Number(r.n)
  for (const r of stars) {
    const b = out.get(Number(r.id))!
    b.ratings = Number(r.n)
    b.avg = b.ratings >= MIN_RATINGS_SHOWN ? Number(r.avg) : null
  }
  return out
}

export type Summary = {
  views: number
  readers90: number
  ratings: number
  avg: number | null
  dist: number[] // จำนวน 1..5 ดาว
  edition: number
  current: { ratings: number; avg: number | null }
  reused: number
  hoursSaved: number
}

export async function summary(payload: Payload, k: K): Promise<Summary> {
  const edition = editionOf(k)
  const [[v], [r], dist, [c]] = await Promise.all([
    run(payload, sql`
      SELECT (SELECT coalesce(sum(views), 0)::int FROM view_stats WHERE knowledge_id = ${k.id}) AS views,
             (SELECT count(DISTINCT user_id)::int FROM view_events WHERE knowledge_id = ${k.id} AND user_id IS NOT NULL
                AND at > now() - make_interval(days => ${KEEP_EVENTS_DAYS})) AS readers`),
    run(payload, sql`SELECT count(*)::int AS n, avg(stars)::float AS avg, count(*) FILTER (WHERE reused)::int AS reused,
      coalesce(sum(time_saved_hours) FILTER (WHERE reused), 0)::float AS hours FROM ratings WHERE knowledge_id = ${k.id}`),
    run(payload, sql`SELECT stars::int AS s, count(*)::int AS n FROM ratings WHERE knowledge_id = ${k.id} GROUP BY 1`),
    run(payload, sql`SELECT count(*)::int AS n, avg(stars)::float AS avg FROM ratings WHERE knowledge_id = ${k.id} AND edition = ${edition}`),
  ])
  const n = Number(r?.n ?? 0)
  const cn = Number(c?.n ?? 0)
  const d = [0, 0, 0, 0, 0]
  for (const x of dist) d[Number(x.s) - 1] = Number(x.n)
  return {
    views: Number(v?.views ?? 0),
    readers90: Number(v?.readers ?? 0),
    ratings: n,
    avg: n >= MIN_RATINGS_SHOWN ? Number(r.avg) : null,
    dist: d,
    edition,
    current: { ratings: cn, avg: cn >= MIN_RATINGS_SHOWN ? Number(c.avg) : null },
    reused: Number(r?.reused ?? 0),
    hoursSaved: Number(r?.hours ?? 0),
  }
}

export type RatingInput = { stars: number; reason?: string | null; note?: string | null; reused?: boolean; reuseContext?: string | null; timeSavedHours?: number | null }
const REASONS = ['outdated', 'wrong', 'incomplete', 'not_found', 'other'] as const
type Reason = NonNullable<Rating['reason']>
type Clean = Omit<Required<RatingInput>, 'reason'> & { reason: Reason | null }
const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '') || null

/** ตรวจค่าที่ส่งมา คืนข้อความผิดพลาดหรือค่าที่ใช้บันทึก */
export function cleanRating(x: RatingInput): { error: string } | { data: Clean } {
  const stars = Number(x.stars)
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'เลือกดาว 1–5 ดวง' }
  const low = stars <= 2
  const reason = low && REASONS.includes(x.reason as Reason) ? (x.reason as Reason) : null
  if (low && !reason) return { error: 'เลือกเหตุผลที่ให้ 1–2 ดาว' }
  const reused = !low && Boolean(x.reused)
  const hours = reused && x.timeSavedHours != null && String(x.timeSavedHours) !== '' ? Number(x.timeSavedHours) : null
  if (hours != null && (!Number.isFinite(hours) || hours < 0 || hours > 1000)) return { error: 'เวลาที่ประหยัดต้องอยู่ระหว่าง 0–1,000 ชั่วโมง' }
  return {
    data: {
      stars,
      reason,
      note: clip(x.note, 300),
      reused,
      reuseContext: reused ? clip(x.reuseContext, 200) : null,
      timeSavedHours: hours,
    },
  }
}

/** บันทึกหรือแก้คะแนนของผู้ใช้สำหรับฉบับปัจจุบัน */
export async function saveRating(payload: Payload, k: K, userId: number, input: RatingInput): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isInsider(userId, k)) return { ok: false, error: 'ให้คะแนนเรื่องที่ตัวเองเขียนหรือรับรองไม่ได้' }
  const c = cleanRating(input)
  if ('error' in c) return { ok: false, error: c.error }
  const edition = editionOf(k)
  const where: Where = { and: [{ knowledge: { equals: k.id } }, { user: { equals: userId } }, { edition: { equals: edition } }] }
  const old = (await payload.find({ collection: 'ratings', where, limit: 1, depth: 0, overrideAccess: true })).docs[0]
  if (old) await payload.update({ collection: 'ratings', id: old.id, data: c.data, overrideAccess: true })
  else await payload.create({ collection: 'ratings', data: { knowledge: k.id, user: userId, edition, ...c.data }, overrideAccess: true })
  return { ok: true }
}

export async function myRating(payload: Payload, k: K, userId: number) {
  const where: Where = { and: [{ knowledge: { equals: k.id } }, { user: { equals: userId } }, { edition: { equals: editionOf(k) } }] }
  return (await payload.find({ collection: 'ratings', where, limit: 1, depth: 0, overrideAccess: true })).docs[0] ?? null
}
