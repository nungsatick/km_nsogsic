import type { Payload, TypedUser, Where } from 'payload'
import { combineWhereConstraints } from 'payload/shared'
import { hasRole, isAdmin, unitIds } from '../access'
import { STATUSES } from './options'

export type Queue = { key: string; label: string; hint: string; count: number; href: string; tone: 'todo' | 'wait' }
const LIST = '/admin/collections/knowledge'
type U = { id: number; role?: string; collection?: string }

/** เงื่อนไขเดียวกันทั้งตอนนับและตอนเปิดรายการ ตัวเลขจึงตรงกับที่เห็น */
const toQuery = (conds: [field: string, op: string, value: string | number | (string | number)[]][]) =>
  `${LIST}?${conds
    .map(([f, op, v], i) => `where[or][0][and][${i}][${f}][${op}]=${encodeURIComponent(Array.isArray(v) ? v.join(',') : String(v))}`)
    .join('&')}`

export async function getQueues(payload: Payload, user: unknown): Promise<Queue[]> {
  const u = user as U | null
  if (!u) return []
  const units = unitIds(u)
  const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  type Cond = Parameters<typeof toQuery>[0]
  const defs: [string, string, string, Queue['tone'], Cond][] = []
  const all = isAdmin(u)
  if (all) defs.push(['review', 'รอตรวจทุกกลุ่ม', 'รับรองหรือส่งกลับแทนผู้ตรวจได้', 'todo', [['stage', 'equals', 'in_review']]])
  else if (hasRole(u, 'reviewer') && units.length)
    defs.push(['review', 'รอฉันตรวจ', 'ตรวจความถูกต้องแล้วรับรองหรือส่งกลับ', 'todo', [['stage', 'equals', 'in_review'], ['ownerUnit', 'in', units]]])
  if (hasRole(u, 'km-team')) defs.push(['publish', 'รอเผยแพร่', 'ผ่านการตรวจแล้ว รอทีม KM', 'todo', [['stage', 'equals', 'approved']]])
  if (!all && hasRole(u, 'reviewer') && units.length)
    defs.push(['due', 'ใกล้ถึงรอบทบทวน', 'ภายใน 30 วัน หรือเลยกำหนด', 'todo', [['reviewDue', 'less_than_equal', soon], ['ownerUnit', 'in', units], ['stage', 'in', ['published', 'review_due']]]])
  if (hasRole(u, 'km-team'))
    defs.push(['due', 'ใกล้ถึงรอบทบทวน', 'ภายใน 30 วัน หรือเลยกำหนด', 'todo', [['reviewDue', 'less_than_equal', soon], ['stage', 'in', ['published', 'review_due']]]])
  if (hasRole(u, 'contributor', 'reviewer', 'km-team')) {
    defs.push(['drafts', 'ร่างของฉัน', 'เขียนต่อ หรือส่งให้ผู้ตรวจ', 'todo', [['stage', 'equals', 'draft'], ['owner', 'equals', u.id]]])
    defs.push(['sent', 'ส่งแล้ว รอผล', 'อยู่ที่ผู้ตรวจหรือทีม KM', 'wait', [['stage', 'in', ['in_review', 'approved']], ['owner', 'equals', u.id]]])
  }
  return Promise.all(
    defs.map(async ([key, label, hint, tone, conds]) => {
      const where: Where = { and: conds.map(([f, op, v]) => ({ [f]: { [op]: v } })) }
      const r = await payload.find({ collection: 'knowledge', draft: true, where, user: user as never, overrideAccess: false, limit: 1, depth: 0, select: { stage: true } })
      return { key, label, hint, tone, count: r.totalDocs, href: toQuery(conds) }
    }),
  )
}

export const canWrite = (user: unknown) => hasRole(user, 'contributor', 'reviewer', 'km-team')
export const stageHref = (stage?: string) => (stage ? toQuery([['stage', 'equals', stage]]) : LIST)

export function getKnowledgeStageCounts(payload: Payload, user?: TypedUser | null, where?: Where) {
  return Promise.all(STATUSES.map(async (stage) => {
    const { totalDocs } = await payload.find({
      collection: 'knowledge', draft: true, user, overrideAccess: false, limit: 1, depth: 0,
      where: combineWhereConstraints([where, { stage: { equals: stage.value } }]),
      select: { stage: true },
    })
    return { ...stage, n: totalDocs }
  }))
}
