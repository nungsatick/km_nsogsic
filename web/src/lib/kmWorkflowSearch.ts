import type { Where } from 'payload'
import { canDraft } from './apiTokens'
import { ApiFail, bad, pack, readable, sha, unpack, type ApiCtx } from './kmApi'
import { ACCESS_LEVELS, STATUSES } from './options'

const stages = new Map(STATUSES.map(({ value, label }) => [value, label]))
const levels = new Map(ACCESS_LEVELS.map(({ value, label }) => [value, label]))

export async function searchWorkflow({ payload, user }: ApiCtx, params: URLSearchParams) {
  if (!canDraft(user)) throw new ApiFail(403, 'scope', 'บัญชีนี้ไม่มีสิทธิ์ค้นความรู้ในขั้นตอนจัดทำ')
  for (const key of params.keys()) {
    if (!['query', 'stage', 'limit', 'cursor'].includes(key)) throw bad(`ไม่รู้จักพารามิเตอร์ ${key.slice(0, 30)}`)
  }

  const query = (params.get('query') ?? '').trim()
  if (query.length > 200) throw bad('query ยาวไม่เกิน 200 ตัวอักษร')
  const selected = [...new Set(params.getAll('stage'))].sort()
  if (selected.some((stage) => !stages.has(stage))) throw bad(`stage ต้องเป็นหนึ่งใน ${[...stages.keys()].join(', ')}`)
  const limit = Number(params.get('limit') ?? 10)
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw bad('limit ต้องเป็น 1-20')

  const key = sha(JSON.stringify(['workflow', query, selected, limit]))
  const cursor = params.get('cursor')
  let page = 1
  if (cursor) {
    const next = unpack(cursor)
    if (next.k !== key || typeof next.p !== 'number' || !Number.isInteger(next.p) || next.p < 1 || next.p > 1000)
      throw bad('cursor ไม่ตรงกับคำค้นหรือตัวกรอง เริ่มใหม่โดยไม่ใส่ cursor')
    page = next.p
  }

  const where: Where[] = [
    readable(),
    { deletedAt: { exists: false } },
    { stage: { in: selected.length ? selected : [...stages.keys()] } },
  ]
  if (query) where.push({ or: ['title', 'summary', 'shortId'].map((field) => ({ [field]: { contains: query } })) })

  // อ่านฉบับล่าสุดตามสิทธิ์เดียวกับรายการความรู้หลังบ้าน
  const result = await payload.find({
    collection: 'knowledge', user, overrideAccess: false, draft: true, depth: 0, limit, page,
    sort: ['-updatedAt', '-id'], where: { and: where },
    select: { shortId: true, title: true, summary: true, stage: true, accessLevel: true, updatedAt: true },
  })
  return {
    items: result.docs.map((doc) => ({
      id: doc.shortId ?? null,
      title: doc.title,
      summary: doc.summary ?? '',
      stage: doc.stage,
      stage_label: stages.get(doc.stage ?? '') ?? doc.stage,
      access_level: doc.accessLevel,
      access_label: levels.get(doc.accessLevel) ?? doc.accessLevel,
      updated_at: doc.updatedAt,
      url: `${process.env.APP_URL}/admin/collections/knowledge/${doc.id}`,
    })),
    total: result.totalDocs,
    next_cursor: result.hasNextPage && page < 1000 ? pack({ k: key, p: page + 1 }) : null,
  }
}
