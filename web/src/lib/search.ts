import type { Payload, PayloadRequest } from 'payload'
import type { Knowledge } from '../payload-types'
import { searchable } from './fileText'
import { currentSynonyms, tidy } from './synonyms'

/**
 * OpenSearch ใช้หาและจัดอันดับเท่านั้น สิทธิ์อ่านตัดสินที่ Payload เสมอ
 * แต่ละข้อความมีสองดัชนี: ตัดคำไทย และชุดอักษร 3 ตัว (.tri) เพราะตัวตัดคำให้ผลต่างกันตามคำข้างเคียง
 */
type Json = Record<string, unknown>
const alias = () => process.env.OPENSEARCH_INDEX || 'km-knowledge'
const MAX_HITS = 1000

export class SearchError extends Error {}

async function call(method: string, path: string, body?: unknown, ndjson = false, timeout = 3000): Promise<Json> {
  const { OPENSEARCH_URL = 'http://localhost:9200', OPENSEARCH_USERNAME: u, OPENSEARCH_PASSWORD: p } = process.env
  let res: Response
  try {
    res = await fetch(OPENSEARCH_URL + path, {
      method,
      headers: {
        'content-type': ndjson ? 'application/x-ndjson' : 'application/json',
        ...(u ? { authorization: `Basic ${Buffer.from(`${u}:${p ?? ''}`).toString('base64')}` } : {}),
      },
      body: body === undefined ? undefined : ndjson ? String(body) : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new SearchError('ติดต่อ OpenSearch ไม่ได้')
  }
  if (!res.ok) throw new SearchError(`OpenSearch ตอบ ${res.status} ${method} ${path.split('?')[0]}`)
  return (await res.json()) as Json
}

const text = { type: 'text', analyzer: 'km_thai', fields: { tri: { type: 'text', analyzer: 'km_tri' } } }
const INDEX = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    analysis: {
      char_filter: { tidy: { type: 'mapping', mappings: ['ํา=>ำ', 'เเ=>แ', '​=>', '‌=>', '‍=>', '﻿=>'] } },
      tokenizer: { tri: { type: 'ngram', min_gram: 3, max_gram: 3 } },
      filter: { th_stop: { type: 'stop', stopwords: '_thai_' } },
      analyzer: {
        km_thai: { type: 'custom', char_filter: ['tidy'], tokenizer: 'thai', filter: ['lowercase', 'decimal_digit', 'th_stop'] },
        km_tri: { type: 'custom', char_filter: ['tidy'], tokenizer: 'tri', filter: ['lowercase', 'decimal_digit'] },
      },
    },
  },
  mappings: { dynamic: false, properties: { title: text, summary: text, tags: text, datasets: text, body: text, files: text } },
}
const FIELDS = ['title^4', 'tags^3', 'summary^2', 'datasets^2', 'body', 'files^0.5']
const TRI = FIELDS.map((f) => f.replace(/\^|$/, (m) => (m ? '.tri^' : '.tri')))

/** ข้อความล้วนจากเนื้อหา Lexical รวม code block */
export function plainText(node: unknown): string {
  if (Array.isArray(node)) return node.map(plainText).filter(Boolean).join('\n')
  if (!node || typeof node !== 'object') return ''
  const n = node as Json
  if (n.type === 'linebreak') return ' '
  if (typeof n.text === 'string') return n.text
  // บล็อก code กล่องข้อความ และลิงก์ฝัง
  const f = n.type === 'block' && n.fields && typeof n.fields === 'object' ? (n.fields as Json) : {}
  const own = ['title', 'filename', 'text', 'code', 'description'].map((x) => f[x]).filter((x) => typeof x === 'string' && x).join('\n')
  const kids = Array.isArray(n.children) ? n.children : n.root ? [n.root] : []
  const inline = kids.some((k) => k && typeof k === 'object' && ('text' in k || (k as Json).type === 'linebreak'))
  return [own, kids.map(plainText).filter(Boolean).join(inline ? '' : '\n')].filter(Boolean).join('\n')
}

type Doc = Pick<Knowledge, 'id' | 'title' | 'summary' | 'body' | 'tags' | 'datasets' | 'attachments' | 'accessLevel' | 'stage' | '_status' | 'deletedAt'>
type Files = Map<number, { accessLevel: string; text?: string | null }>
const fileIds = (k: Doc) => (k.attachments ?? []).map((a) => (typeof a === 'object' ? a.id : a))
async function loadFiles(payload: Payload, docs: Doc[], req?: PayloadRequest): Promise<Files> {
  const ids = [...new Set(docs.flatMap(fileIds))]
  if (!ids.length) return new Map()
  const r = await payload.find({ collection: 'media', depth: 0, pagination: false, where: { id: { in: ids } }, req })
  return new Map(r.docs.map((m) => [m.id, m]))
}
const toIndex = (k: Doc, files: Files) => ({
  title: k.title,
  summary: k.summary,
  tags: k.tags ?? [],
  datasets: (k.datasets ?? []).map((d) => `${d.title} ${d.ref}`),
  body: plainText(k.body),
  files: fileIds(k).map((id) => files.get(id)).filter((m) => m && searchable(m.accessLevel, k.accessLevel)).map((m) => m!.text ?? '').filter(Boolean),
})

/** ปรับดัชนีหลังบันทึก ร่างไม่มีผล เพราะฉบับที่เผยแพร่อยู่ยังเป็นฉบับเดิม */
export async function syncKnowledge(payload: Payload, k: Doc, req?: PayloadRequest) {
  if (k.deletedAt) return dropKnowledge(payload, k.id)
  if (k._status !== 'published') return
  try {
    if (k.stage === 'archived') await removeKnowledge(k.id)
    else await call('PUT', `/${alias()}/_doc/${k.id}?require_alias=true`, toIndex(k, await loadFiles(payload, [k], req)))
  } catch (e) {
    payload.logger.error(`ดัชนีค้นหาของความรู้ ${k.id} ไม่ได้ปรับ: ${(e as Error).message} (แก้ด้วยคำสั่ง reindex)`)
  }
}
const removeKnowledge = (id: number | string) => call('POST', `/${alias()}/_delete_by_query?conflicts=proceed&refresh=true`, { query: { ids: { values: [String(id)] } } })

export async function dropKnowledge(payload: Payload, id: number | string) {
  try {
    await removeKnowledge(id)
  } catch (e) {
    payload.logger.error(`ดัชนีค้นหาของความรู้ ${id} ที่ลบแล้วยังไม่ถูกเอาออก: ${(e as Error).message} (แก้ด้วยคำสั่ง reindex)`)
  }
}

/** สร้างดัชนีใหม่ทั้งหมดจาก PostgreSQL แล้วสลับ alias ระหว่างทำยังค้นได้ตามเดิม */
export async function reindex(payload: Payload) {
  const name = `${alias()}-${Date.now()}`
  await call('PUT', `/${name}`, INDEX, false, 30_000)
  const load = async (target: string, since?: string) => {
    let n = 0
    for (let page = 1, more = true; more; page++) {
      const r = await payload.find({
        collection: 'knowledge', depth: 0, limit: 200, page, sort: 'id',
        where: { and: [{ _status: { equals: 'published' } }, ...(since ? [{ updatedAt: { greater_than_equal: since } }] : [])] },
      })
      const files = await loadFiles(payload, r.docs)
      const lines = r.docs.flatMap((k) =>
        k.stage === 'archived'
          ? [JSON.stringify({ delete: { _index: target, _id: String(k.id) } })]
          : [JSON.stringify({ index: { _index: target, _id: String(k.id) } }), JSON.stringify(toIndex(k, files))],
      )
      if (lines.length) {
        const b = await call('POST', '/_bulk?refresh=true', lines.join('\n') + '\n', true, 60_000)
        const bad = (b.items as { index?: { error?: unknown } }[]).filter((i) => i.index?.error)
        if (bad.length) throw new SearchError(`ใส่ดัชนีไม่สำเร็จ ${bad.length} รายการ`)
      }
      n += r.docs.filter((k) => k.stage !== 'archived').length
      more = r.hasNextPage
    }
    return n
  }
  const start = new Date().toISOString()
  try {
    const n = await load(name)
    const olds = Object.keys(await call('GET', `/${alias()}-*/_alias`)).filter((i) => i !== name && new RegExp(`^${alias()}-\\d+$`).test(i))
    await call('POST', '/_aliases', {
      actions: [...olds.map((i) => ({ remove_index: { index: i } })), { add: { index: name, alias: alias(), is_write_index: true } }],
    }, false, 30_000)
    await load(name, start) // ความรู้ที่บันทึกระหว่างสร้างดัชนี
    return n
  } catch (e) {
    const live = await call('GET', `/${name}/_alias/${alias()}`).then(() => true, () => false)
    if (!live) await call('DELETE', `/${name}`).catch(() => {})
    throw e
  }
}

const isLatin = (s: string) => /^[\x20-\x7e]+$/.test(s)
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const finder = (t: string) => new RegExp(isLatin(t) ? `(?<![a-z0-9])${escape(t)}(?![a-z0-9])` : escape(t), 'i')

/** แยกคำค้นเป็นส่วน ๆ ทุกส่วนต้องพบ แต่ละส่วนมีคำที่ใช้แทนกันได้ คำที่พิมพ์มาอยู่ตัวแรก */
export function parseQuery(q: string): string[][] {
  let rest = tidy(q).trim()
  const parts: string[][] = []
  for (const group of currentSynonyms()) {
    const hit = [...group].sort((a, b) => b.length - a.length).find((t) => finder(t).test(rest))
    if (!hit) continue
    rest = rest.replace(finder(hit), ' ')
    parts.push([hit, ...group.filter((t) => t !== hit)])
  }
  for (const w of rest.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(w)) parts.push([w])
  return parts.slice(0, 8)
}

const term = (t: string, boost: number): Json[] => [
  { multi_match: { query: t, type: 'phrase', fields: TRI, boost: 3 * boost } },
  { multi_match: { query: t, type: 'cross_fields', fields: FIELDS, minimum_should_match: '3<75%', boost } },
]

/** คืน id เรียงตามความเกี่ยวข้อง near = หาเรื่องที่สะกดใกล้เคียง */
export async function searchIds(q: string, near = false): Promise<number[]> {
  const parts = parseQuery(q)
  if (!parts.length) return []
  const must = near
    ? parts.map(([t]) => ({ multi_match: { query: t, fields: ['title.tri^2', 'tags.tri', 'summary.tri'], minimum_should_match: '50%' } }))
    : parts.map((alts) => ({ dis_max: { queries: alts.flatMap((t, i) => (i ? term(t, 0.5).slice(0, 1) : term(t, 1))) } }))
  const r = await call('POST', `/${alias()}/_search`, { query: { bool: { must } }, size: MAX_HITS, _source: false })
  return (r.hits as { hits: { _id: string }[] }).hits.map((h) => Number(h._id))
}

/** ตัดช่วงข้อความรอบคำที่พบ คืนเป็นชิ้น [ข้อความ, เน้นหรือไม่] */
export function snippet(k: Pick<Knowledge, 'summary' | 'body'>, q: string, around = 70): [string, boolean][] {
  const terms = parseQuery(q).flat()
  if (!terms.length) return [[k.summary, false]]
  const any = new RegExp(terms.map((t) => finder(t).source).join('|'), 'i')
  const body = plainText(k.body).replace(/\s+/g, ' ')
  const src = any.test(k.summary) || !any.test(body) ? k.summary : body
  let s = src
  if (src === body) {
    const at = any.exec(body)!
    const from = Math.max(0, at.index - around)
    const to = Math.min(body.length, at.index + at[0].length + around * 2)
    // ไม่เริ่มหรือจบกลางตัวอักษรไทยที่มีสระหรือวรรณยุกต์
    const clean = (x: string) => x.replace(/^[ัิ-ฺ็-๎]+/, '')
    s = (from ? '…' : '') + clean(body.slice(from, to)) + (to < body.length ? '…' : '')
  }
  const out: [string, boolean][] = []
  let last = 0
  for (const m of s.matchAll(new RegExp(any.source, 'gi'))) {
    if (m.index > last) out.push([s.slice(last, m.index), false])
    out.push([m[0], true])
    last = m.index + m[0].length
  }
  if (last < s.length) out.push([s.slice(last), false])
  return out
}
