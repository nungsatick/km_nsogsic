import config from '@payload-config'
import { headers } from 'next/headers'
import { getPayload, type Payload, type Where } from 'payload'
import { cache } from 'react'
import { loadSynonyms } from './synonyms'
import { parseQuery, SearchError, searchIds } from './search'
import type { Knowledge } from '../payload-types'

export const getContext = cache(async () => {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  return { payload, user }
})

export const LIVE_WHERE: Where = { and: [{ _status: { equals: 'published' } }, { stage: { not_equals: 'archived' } }] }

/** ความรู้ฉบับเผยแพร่ที่ผู้ใช้อ่านได้ ตามลิงก์ถาวร */
export async function liveByShortId(payload: Payload, user: unknown, shortId: string, depth = 0) {
  if (!/^[2-9A-HJ-NP-Z]{4,12}$/.test(shortId)) return undefined
  const r = await payload.find({ collection: 'knowledge', user: user as never, overrideAccess: false, limit: 1, depth, where: { and: [{ shortId: { equals: shortId } }, { _status: { equals: 'published' } }] } })
  return r.docs[0]
}

/** ค้นเฉพาะสิ่งที่ผู้ใช้มีสิทธิ์อ่าน */
export async function findKnowledge(where: Where[] = [], limit = 6, page = 1) {
  const { payload, user } = await getContext()
  return payload.find({ collection: 'knowledge', user, overrideAccess: false, where: { and: [LIVE_WHERE, ...where] }, sort: '-updatedAt', limit, page, depth: 1 })
}

export type SearchResult = { docs: Knowledge[]; total: number; page: number; pages: number; mode: 'full' | 'near' | 'basic' }
type Ctx = { payload: Payload; user: Awaited<ReturnType<typeof getContext>>['user'] }

/** OpenSearch จัดอันดับ แล้ว Payload คัดตามสิทธิ์และตัวกรอง ถ้า OpenSearch ล่มจะค้นจากฐานข้อมูลแทน */
export async function searchKnowledge({ payload, user }: Ctx, q: string, where: Where[] = [], page = 1, limit = 10): Promise<SearchResult> {
  const base = { collection: 'knowledge' as const, user, overrideAccess: false }
  const visible = (extra: Where[]): Where => ({ and: [LIVE_WHERE, ...where, ...extra] })
  const basic = async (extra: Where[], mode: 'full' | 'basic') => {
    const r = await payload.find({ ...base, where: visible(extra), sort: '-updatedAt', limit, page, depth: 1 })
    return { docs: r.docs, total: r.totalDocs, page, pages: r.totalPages, mode }
  }
  if (!q) return basic([], 'full')
  await loadSynonyms(payload)
  // คัดสิทธิ์ก่อนตัดสินว่า "ไม่พบ" ไม่เช่นนั้นจะเดาได้ว่ามีเรื่องที่อ่านไม่ได้ตรงกับคำค้น
  const ranked = async (near: boolean) => {
    const hits = await searchIds(q, near)
    if (!hits.length) return hits
    const ok = await payload.find({ ...base, where: visible([{ id: { in: hits } }]), depth: 0, pagination: false, select: { type: true } })
    const allowed = new Set(ok.docs.map((d) => d.id))
    return hits.filter((id) => allowed.has(id))
  }
  let all: number[]
  let near = false
  try {
    all = await ranked(false)
    if (!all.length) {
      all = await ranked(true)
      near = all.length > 0
    }
  } catch (e) {
    if (!(e instanceof SearchError)) throw e
    payload.logger.error(`ค้นหา: ${e.message} ใช้การค้นจากฐานข้อมูลแทน`)
    const words = parseQuery(q).map(([w]): Where => ({ or: [{ title: { contains: w } }, { summary: { contains: w } }] }))
    return words.length ? basic(words, 'basic') : { docs: [], total: 0, page: 1, pages: 0, mode: 'basic' }
  }
  const ids = all.slice((page - 1) * limit, page * limit)
  const docs = ids.length ? (await payload.find({ ...base, where: visible([{ id: { in: ids } }]), depth: 1, pagination: false })).docs : []
  return {
    docs: docs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
    total: all.length,
    page,
    pages: Math.ceil(all.length / limit),
    mode: near ? 'near' : 'full',
  }
}
