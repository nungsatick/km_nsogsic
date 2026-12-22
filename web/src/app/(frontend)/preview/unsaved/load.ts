import type { ArticleKnowledge } from '@/components/ArticleView'
import type { getContext } from '@/lib/data'
import { ACCESS_LEVELS, TYPES } from '@/lib/options'
import type { Knowledge } from '@/payload-types'
import type { SelectType } from 'payload'

type RecordValue = Record<string, unknown>
const obj = (v: unknown): RecordValue => v && typeof v === 'object' && !Array.isArray(v) ? v as RecordValue : {}
const text = (v: unknown) => typeof v === 'string' ? v : ''
const list = (v: unknown) => Array.isArray(v) ? v as unknown[] : []
const id = (v: unknown): number | undefined => {
  const raw = typeof v === 'object' ? obj(v).id : v
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !/^\d{1,9}$/.test(raw))) return undefined
  const n = Number(raw)
  return Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : undefined
}

type Context = Awaited<ReturnType<typeof getContext>>

export async function loadUnsavedArticle({ payload, user }: { payload: Context['payload']; user: NonNullable<Context['user']> }, snapshot: unknown): Promise<ArticleKnowledge> {
  const data = obj(snapshot)
  const root = obj(obj(data.body).root)
  const nodes: RecordValue[] = []
  const pending = [...list(root.children)]
  while (pending.length) {
    const node = obj(pending.pop())
    if (typeof node.type !== 'string') continue
    nodes.push(node)
    if (nodes.length > 10000) throw new Error('เนื้อหายาวเกินกว่าจะแสดงตัวอย่าง')
    for (const child of list(node.children)) pending.push(child)
  }

  const mediaIds = new Set(list(data.attachments).map(id).filter((value) => value !== undefined))
  const linkIds = new Set<number>()
  for (const node of nodes) {
    if (node.type === 'upload' && node.relationTo === 'media') {
      const mediaId = id(node.value)
      if (mediaId !== undefined) mediaIds.add(mediaId)
    }
    const doc = obj(obj(node.fields).doc)
    if ((node.type === 'link' || node.type === 'autolink') && doc.relationTo === 'knowledge') {
      const knowledgeId = id(doc.value)
      if (knowledgeId !== undefined) linkIds.add(knowledgeId)
    }
  }
  const read = { user, overrideAccess: false, depth: 0 } as const
  const relation = async <C extends 'categories' | 'units' | 'users'>(collection: C, value: unknown, select: SelectType) => {
    const n = id(value)
    return n === undefined ? undefined : (await payload.findByID({ ...read, collection, id: n, select, disableErrors: true })) ?? undefined
  }
  const [category, ownerUnit, owner, media, links] = await Promise.all([
    relation('categories', data.category, { name: true }),
    relation('units', data.ownerUnit ?? user.unit, { abbr: true }),
    data.owner == null ? user : relation('users', data.owner, { name: true }),
    mediaIds.size ? payload.find({ ...read, collection: 'media', where: { id: { in: [...mediaIds] } }, limit: mediaIds.size, select: { url: true, filename: true, mimeType: true, width: true, height: true, alt: true } }).then((r) => r.docs) : [],
    linkIds.size ? payload.find({ ...read, collection: 'knowledge', where: { and: [{ id: { in: [...linkIds] } }, { _status: { equals: 'published' } }] }, select: { shortId: true }, limit: linkIds.size }).then((r) => r.docs) : [],
  ])
  const mediaById = new Map(media.filter((m) => m.mimeType && m.url).map((m) => [m.id, m]))
  const linkById = new Map(links.map((link) => [link.id, link.shortId]))
  for (const node of nodes) {
    if (node.type === 'upload') node.value = node.relationTo === 'media' ? mediaById.get(id(node.value) ?? 0) ?? 0 : 0
    const doc = obj(obj(node.fields).doc)
    if ((node.type === 'link' || node.type === 'autolink') && doc.relationTo === 'knowledge') {
      const shortId = linkById.get(id(doc.value) ?? 0)
      doc.value = shortId ? { shortId } : 0
    }
  }
  const chosenType = TYPES.find((option) => option.value === data.type)?.value as Knowledge['type'] | undefined
  const accessLevel = (ACCESS_LEVELS.find((option) => option.value === data.accessLevel)?.value ?? 'center') as Knowledge['accessLevel']
  const reviewDue = text(data.reviewDue)
  const article: ArticleKnowledge = {
    title: text(data.title).trim() || 'ยังไม่ได้ตั้งชื่อเรื่อง',
    summary: text(data.summary),
    type: chosenType,
    category,
    accessLevel,
    updatedAt: new Date().toISOString(),
    reviewDue: Number.isFinite(Date.parse(reviewDue)) ? reviewDue : undefined,
    stage: 'draft',
    owner: owner ? { name: owner.name } : undefined,
    ownerUnit,
    body: Array.isArray(root.children) ? data.body as Knowledge['body'] : null,
    attachments: list(data.attachments).flatMap((value) => {
      const file = mediaById.get(id(value) ?? 0)
      return file ? [file] : []
    }),
    datasets: list(data.datasets).map((value, index) => {
      const row = obj(value)
      return { id: text(row.id) || String(index), title: text(row.title), ref: text(row.ref) }
    }).filter((row) => row.title || row.ref),
  }
  return article
}
