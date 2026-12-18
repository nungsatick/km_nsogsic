import { sql } from '@payloadcms/db-postgres'
type SQL = ReturnType<typeof sql>
import type { Payload } from 'payload'
import { hasRole, unitIds } from '../access'
import { KEEP_EVENTS_DAYS, MIN_RATINGS_SHOWN } from './stats'

/** ตัวเลขของหน้า "สถิติ" ในหลังบ้าน ทุกคำสั่งกรองตามขอบเขตของผู้ดู
 *  ทีม KM / ผู้ดูแลระบบ = ทั้งศูนย์ · ผู้ตรวจ = กลุ่มงานตัวเอง · ผู้เขียน = เรื่องที่ตัวเองเป็นเจ้าของ */

type Row = Record<string, unknown>
type Db = { drizzle: { execute: (q: SQL) => Promise<{ rows: Row[] }> } }
const run = async (payload: Payload, q: SQL) => (await (payload.db as unknown as Db).drizzle.execute(q)).rows
const num = (v: unknown) => Number(v ?? 0) || 0

export const RANGES = [
  { value: '7', label: '7 วัน' },
  { value: '30', label: '30 วัน' },
  { value: '90', label: '90 วัน' },
  { value: 'fy', label: 'ปีงบประมาณนี้' },
] as const
export type RangeKey = (typeof RANGES)[number]['value']

export type Scope =
  | { kind: 'all'; unit?: number; category?: number }
  | { kind: 'units'; units: number[]; unit?: number; category?: number }
  | { kind: 'own'; user: number; category?: number }

/** ขอบเขตที่ผู้ใช้เห็น คืน null ถ้าไม่มีสิทธิ์ดูสถิติ (ผู้อ่าน) */
export function scopeFor(user: unknown, unit?: number, category?: number): Scope | null {
  const u = user as { id?: number } | null
  if (!u?.id) return null
  if (hasRole(user, 'km-team')) return { kind: 'all', unit, category }
  if (hasRole(user, 'reviewer')) {
    const units = unitIds(user)
    return units.length ? { kind: 'units', units, unit: unit && units.includes(unit) ? unit : undefined, category } : null
  }
  if (hasRole(user, 'contributor')) return { kind: 'own', user: u.id, category }
  return null
}

type Cols = { unit: string; owner: string; category: string }
const K: Cols = { unit: 'k.owner_unit_id', owner: 'k.owner_id', category: 'k.category_id' }
const V: Cols = { unit: 'v.version_owner_unit_id', owner: 'v.version_owner_id', category: 'v.version_category_id' }
const list = (xs: number[]) => sql.join(xs.map((x) => sql`${x}`), sql`, `)

/** เงื่อนไข SQL ของขอบเขต (ชื่อคอลัมน์มาจากค่าคงที่ข้างบนเท่านั้น) */
function inScope(s: Scope, c: Cols = K): SQL {
  const parts: SQL[] = [sql`TRUE`]
  if (s.kind === 'units') parts.push(sql`${sql.raw(c.unit)} IN (${list(s.units)})`)
  if (s.kind === 'own') parts.push(sql`${sql.raw(c.owner)} = ${s.user}`)
  if (s.kind !== 'own' && s.unit) parts.push(sql`${sql.raw(c.unit)} = ${s.unit}`)
  if (s.category) parts.push(sql`${sql.raw(c.category)} = ${s.category}`)
  return sql.join(parts, sql` AND `)
}
const LIVE = sql`k.stage IN ('published', 'review_due')`

const bkk = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' })
/** วันเริ่มของช่วง และช่วงก่อนหน้าที่ยาวเท่ากัน สำหรับเทียบ (วันที่แบบ YYYY-MM-DD เวลาไทย) */
export function rangeDays(r: RangeKey, now = new Date()) {
  const today = new Date(`${bkk(now)}T00:00:00+07:00`)
  let since: Date
  if (r === 'fy') {
    const y = Number(bkk(now).slice(0, 4)) - (Number(bkk(now).slice(5, 7)) >= 10 ? 0 : 1)
    since = new Date(`${y}-10-01T00:00:00+07:00`)
  } else since = new Date(today.getTime() - (Number(r) - 1) * 864e5)
  const days = Math.round((today.getTime() - since.getTime()) / 864e5) + 1
  const prev = new Date(since.getTime() - days * 864e5)
  return { since: bkk(since), prev: bkk(prev), days, sinceAt: since }
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>

export async function loadDashboard(payload: Payload, scope: Scope, range: RangeKey, withSearch: boolean) {
  const { since, prev, days, sinceAt } = rangeDays(range)
  const w = sql`k.deleted_at IS NULL AND ${inScope(scope)}`
  const wv = inScope(scope, V)
  const eventsSince = new Date(Math.max(sinceAt.getTime(), Date.now() - KEEP_EVENTS_DAYS * 864e5))

  const [
    [counts], [views], [readers], [stars], [newPub], daily, top, byCategory, heat,
    dist, improve, noRead, [noReadCount], hours, pipeline, monthly, versions, authors, approvers, [sources],
  ] = await Promise.all([
    run(payload, sql`SELECT count(*) FILTER (WHERE ${LIVE})::int AS live, count(*) FILTER (WHERE k.stage = 'review_due')::int AS due FROM knowledge k WHERE ${w}`),
    run(payload, sql`SELECT coalesce(sum(s.views) FILTER (WHERE s.day >= ${since}), 0)::int AS cur,
        coalesce(sum(s.views) FILTER (WHERE s.day >= ${prev} AND s.day < ${since}), 0)::int AS prev
      FROM view_stats s JOIN knowledge k ON k.id = s.knowledge_id WHERE ${w} AND s.day >= ${prev}`),
    run(payload, sql`SELECT count(DISTINCT e.user_id)::int AS n FROM view_events e JOIN knowledge k ON k.id = e.knowledge_id
      WHERE ${w} AND e.at >= ${eventsSince.toISOString()}`),
    run(payload, sql`SELECT count(*)::int AS n, avg(r.stars)::float AS avg, count(*) FILTER (WHERE r.updated_at >= ${sinceAt.toISOString()})::int AS recent,
        count(*) FILTER (WHERE r.reused AND r.updated_at >= ${sinceAt.toISOString()})::int AS reused,
        coalesce(sum(r.time_saved_hours) FILTER (WHERE r.reused AND r.updated_at >= ${sinceAt.toISOString()}), 0)::float AS hours
      FROM ratings r JOIN knowledge k ON k.id = r.knowledge_id WHERE ${w}`),
    run(payload, sql`SELECT count(*)::int AS n FROM (SELECT v.parent_id, min(v.created_at) AS first FROM _knowledge_v v
        WHERE v.version_stage = 'published' AND ${wv} GROUP BY 1) x WHERE x.first >= ${sinceAt.toISOString()}`),
    run(payload, sql`SELECT s.day, s.channel, sum(s.views)::int AS n FROM view_stats s JOIN knowledge k ON k.id = s.knowledge_id
      WHERE ${w} AND s.day >= ${since} GROUP BY 1, 2`),
    run(payload, sql`SELECT k.id, k.short_id, k.title, sum(s.views)::int AS n,
        (SELECT CASE WHEN count(*) >= ${MIN_RATINGS_SHOWN} THEN avg(stars)::float END FROM ratings r WHERE r.knowledge_id = k.id) AS avg
      FROM view_stats s JOIN knowledge k ON k.id = s.knowledge_id WHERE ${w} AND s.day >= ${since}
      GROUP BY k.id ORDER BY n DESC, k.title LIMIT 10`),
    run(payload, sql`SELECT c.name, sum(s.views)::int AS n FROM view_stats s JOIN knowledge k ON k.id = s.knowledge_id
      JOIN categories c ON c.id = k.category_id WHERE ${w} AND s.day >= ${since} GROUP BY c.name ORDER BY n DESC`),
    run(payload, sql`SELECT extract(isodow FROM e.at AT TIME ZONE 'Asia/Bangkok')::int AS dow, extract(hour FROM e.at AT TIME ZONE 'Asia/Bangkok')::int AS h, count(*)::int AS n
      FROM view_events e JOIN knowledge k ON k.id = e.knowledge_id WHERE ${w} AND e.at >= ${eventsSince.toISOString()} GROUP BY 1, 2`),
    run(payload, sql`SELECT r.stars::int AS s, count(*)::int AS n FROM ratings r JOIN knowledge k ON k.id = r.knowledge_id WHERE ${w} GROUP BY 1`),
    run(payload, sql`SELECT k.id, k.short_id, k.title, count(*)::int AS n, avg(r.stars)::float AS avg,
        mode() WITHIN GROUP (ORDER BY r.reason) FILTER (WHERE r.reason IS NOT NULL) AS reason
      FROM ratings r JOIN knowledge k ON k.id = r.knowledge_id WHERE ${w} AND ${LIVE}
      GROUP BY k.id HAVING count(*) >= ${MIN_RATINGS_SHOWN} AND avg(r.stars) < 3 ORDER BY avg(r.stars), n DESC LIMIT 20`),
    run(payload, sql`SELECT k.id, k.short_id, k.title, k.published_at FROM knowledge k WHERE ${w} AND ${LIVE}
      AND NOT EXISTS (SELECT 1 FROM view_events e WHERE e.knowledge_id = k.id AND e.at > now() - make_interval(days => ${KEEP_EVENTS_DAYS}))
      ORDER BY k.published_at NULLS FIRST LIMIT 20`),
    run(payload, sql`SELECT count(*)::int AS n FROM knowledge k WHERE ${w} AND ${LIVE}
      AND NOT EXISTS (SELECT 1 FROM view_events e WHERE e.knowledge_id = k.id AND e.at > now() - make_interval(days => ${KEEP_EVENTS_DAYS}))`),
    run(payload, sql`SELECT k.id, k.short_id, k.title, sum(r.time_saved_hours)::float AS h, count(*)::int AS n
      FROM ratings r JOIN knowledge k ON k.id = r.knowledge_id WHERE ${w} AND r.reused
      GROUP BY k.id HAVING sum(r.time_saved_hours) > 0 ORDER BY h DESC LIMIT 10`),
    run(payload, sql`SELECT u.abbr AS unit, v.version_stage AS stage, count(*)::int AS n FROM _knowledge_v v
      JOIN units u ON u.id = v.version_owner_unit_id WHERE v.latest AND ${wv} GROUP BY 1, 2`),
    run(payload, sql`SELECT to_char(x.first AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM') AS m, (x.ed > 1) AS revised, count(*)::int AS n
      FROM (SELECT v.parent_id, coalesce(v.version_edition, 1) AS ed, min(v.created_at) AS first FROM _knowledge_v v
        WHERE v.version_stage = 'published' AND ${wv} GROUP BY 1, 2) x
      WHERE x.first >= date_trunc('month', now() AT TIME ZONE 'Asia/Bangkok') - interval '11 months' GROUP BY 1, 2`),
    run(payload, sql`SELECT v.parent_id AS id, v.version_stage AS stage, v.created_at AS at, v.version_title AS title, v.version_short_id AS short_id
      FROM _knowledge_v v WHERE ${wv} ORDER BY v.parent_id, v.created_at, v.id`),
    run(payload, sql`SELECT u.abbr AS unit, count(DISTINCT r.users_id)::int AS n FROM _knowledge_v_rels r
      JOIN _knowledge_v v ON v.id = r.parent_id JOIN units u ON u.id = v.version_owner_unit_id
      WHERE r.path = 'authors' AND v.created_at >= ${sinceAt.toISOString()} AND ${wv} GROUP BY 1`),
    run(payload, sql`SELECT u.abbr AS unit, count(DISTINCT v.version_approved_by_id)::int AS n FROM _knowledge_v v
      JOIN units u ON u.id = v.version_owner_unit_id
      WHERE v.version_stage = 'approved' AND v.created_at >= ${sinceAt.toISOString()} AND ${wv} GROUP BY 1`),
    run(payload, sql`SELECT count(*) FILTER (WHERE EXISTS (SELECT 1 FROM source_refs s WHERE s.knowledge_id = k.id))::int AS imported, count(*)::int AS total
      FROM knowledge k WHERE ${w} AND ${LIVE}`),
  ])

  // ยอดอ่านรายวันแยกช่องทาง เติมวันที่ไม่มีคนอ่านเป็น 0
  const series = Array.from({ length: days }, (_, i) => ({ day: bkk(new Date(sinceAt.getTime() + i * 864e5 + 6 * 36e5)), web: 0, mcp: 0 }))
  const at = new Map(series.map((d) => [d.day, d]))
  for (const r of daily) {
    const d = at.get(String(r.day))
    if (d && (r.channel === 'web' || r.channel === 'mcp')) d[r.channel] += num(r.n)
  }

  // เวลารอตรวจ: นับจากเข้าสถานะรอตรวจจนออกจากสถานะนั้น
  const waits: number[] = []
  const stuck: { id: number; shortId: string; title: string; days: number }[] = []
  let cur: number | null = null
  let start: Date | null = null
  let last: Row | null = null
  const close = () => {
    if (last && start && last.stage === 'in_review') stuck.push({ id: num(last.id), shortId: String(last.short_id ?? ''), title: String(last.title ?? ''), days: (Date.now() - start.getTime()) / 864e5 })
  }
  for (const v of versions) {
    if (num(v.id) !== cur) {
      close()
      cur = num(v.id)
      start = null
      last = null
    }
    const t = new Date(String(v.at))
    if (v.stage === 'in_review' && last?.stage !== 'in_review') start = t
    if (v.stage !== 'in_review' && last?.stage === 'in_review' && start) {
      if (t >= sinceAt) waits.push((t.getTime() - start.getTime()) / 864e5)
      start = null
    }
    last = v
  }
  close()
  stuck.sort((a, b) => b.days - a.days)

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - 11 + i)
    return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 7)
  })
  const byMonth = months.map((m) => ({
    month: m,
    created: monthly.filter((r) => r.m === m && !r.revised).reduce((a, r) => a + num(r.n), 0),
    revised: monthly.filter((r) => r.m === m && r.revised).reduce((a, r) => a + num(r.n), 0),
  }))

  const units = [...new Set([...pipeline, ...authors, ...approvers].map((r) => String(r.unit)))].sort()
  const people = units.map((u) => ({
    unit: u,
    authors: num(authors.find((r) => r.unit === u)?.n),
    reviewers: num(approvers.find((r) => r.unit === u)?.n),
  }))

  const d = [0, 0, 0, 0, 0]
  for (const r of dist) if (num(r.s) >= 1 && num(r.s) <= 5) d[num(r.s) - 1] = num(r.n)
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const r of heat) grid[num(r.dow) - 1][num(r.h)] = num(r.n)

  const item = (r: Row) => ({ id: num(r.id), shortId: String(r.short_id ?? ''), title: String(r.title ?? '') })
  return {
    range: { since, days },
    kpi: {
      live: num(counts?.live),
      reviewDue: num(counts?.due),
      newPublished: num(newPub?.n),
      views: num(views?.cur),
      viewsPrev: num(views?.prev),
      readers: num(readers?.n),
      readersDays: Math.min(days, KEEP_EVENTS_DAYS),
      ratings: num(stars?.n),
      ratingsRecent: num(stars?.recent),
      avg: num(stars?.n) >= MIN_RATINGS_SHOWN ? num(stars?.avg) : null,
      reused: num(stars?.reused),
      hours: num(stars?.hours),
    },
    usage: {
      daily: series,
      top: top.map((r) => ({ ...item(r), views: num(r.n), avg: r.avg == null ? null : num(r.avg) })),
      byCategory: byCategory.map((r) => ({ name: String(r.name), views: num(r.n) })),
      heat: grid,
    },
    quality: {
      dist: d,
      improve: improve.map((r) => ({ ...item(r), ratings: num(r.n), avg: num(r.avg), reason: r.reason ? String(r.reason) : null })),
      noReaders: noRead.map((r) => ({ ...item(r), publishedAt: r.published_at ? String(r.published_at) : null })),
      noReadersTotal: num(noReadCount?.n),
      hoursTop: hours.map((r) => ({ ...item(r), hours: num(r.h), people: num(r.n) })),
    },
    production: {
      pipeline: units.map((u) => ({ unit: u, stages: Object.fromEntries(pipeline.filter((r) => r.unit === u).map((r) => [String(r.stage), num(r.n)])) as Record<string, number> })),
      monthly: byMonth,
      waitAvg: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null,
      waitCount: waits.length,
      stuck: stuck.filter((s) => s.days >= 7),
      people,
    },
    gaps: {
      sources: { imported: num(sources?.imported), total: num(sources?.total) },
      search: withSearch ? await searchGaps(payload, sinceAt) : null,
    },
  }
}

/** คำค้นทั้งศูนย์ (ไม่ผูกกลุ่มงาน) แสดงเฉพาะคำที่ถูกค้นตั้งแต่ 2 ครั้ง */
async function searchGaps(payload: Payload, sinceAt: Date) {
  const from = sinceAt.toISOString()
  const [[t], zero, top] = await Promise.all([
    run(payload, sql`SELECT count(*)::int AS n, count(*) FILTER (WHERE results = 0)::int AS zero FROM search_logs WHERE created_at >= ${from}`),
    run(payload, sql`SELECT query, count(*)::int AS n, max(created_at) AS last FROM search_logs
      WHERE created_at >= ${from} AND results = 0 GROUP BY 1 HAVING count(*) >= 2 ORDER BY n DESC, last DESC LIMIT 15`),
    run(payload, sql`SELECT query, count(*)::int AS n, round(avg(results))::int AS results FROM search_logs
      WHERE created_at >= ${from} GROUP BY 1 HAVING count(*) >= 2 ORDER BY n DESC LIMIT 10`),
  ])
  return {
    total: num(t?.n),
    zero: num(t?.zero),
    noResults: zero.map((r) => ({ query: String(r.query), count: num(r.n), last: String(r.last) })),
    top: top.map((r) => ({ query: String(r.query), count: num(r.n), results: num(r.results) })),
  }
}
