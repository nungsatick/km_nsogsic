import { createHash, randomBytes } from 'crypto'
import type { Payload, Where } from 'payload'
import { hasRole } from '../access'
import type { User } from '../payload-types'

const hash = (t: string) => createHash('sha256').update(t).digest('hex')
const SHAPE = /^kmgsic_[\w-]{43}$/
export const DAYS = [30, 60, 90]
export const CONTINUOUS = 'continuous'
export const MAX_TOKENS = 5
export type Scope = 'read' | 'draft'
/** ขอบเขตเขียนร่างออกได้เฉพาะผู้ที่เขียนความรู้ได้ */
export const canDraft = (u: unknown) => hasRole(u, 'contributor', 'reviewer', 'km-team')

const auditTokenName = (label: string) => label.replace(/kmgsic_[\w-]{43}/g, '[ปกปิดโทเคน]')
const note = (payload: Payload, actor: number, action: string, target: string, token: { id: number; name: string }) =>
  payload.create({ collection: 'audit_logs', data: { actor, channel: 'web', action, target, tokenId: token.id, tokenName: auditTokenName(token.name), statusCode: 200 } })

const liveWhere = (u: User): Where => ({
  and: [
    { user: { equals: u.id } },
    { revokedAt: { exists: false } },
    { or: [{ expiresAt: { exists: false } }, { expiresAt: { greater_than: new Date().toISOString() } }] },
    { sessionVersion: { equals: u.sessionVersion ?? 0 } },
  ],
})
export const listTokens = async (payload: Payload, u: User) =>
  (await payload.find({ collection: 'api_tokens', where: liveWhere(u), sort: '-createdAt', depth: 0, pagination: false })).docs

/** ออกโทเคน คืนค่าจริงครั้งเดียว เก็บเฉพาะ hash */
export async function issueToken(payload: Payload, u: User, name: string, days: number | typeof CONTINUOUS, scope: Scope = 'read') {
  const label = name.trim().slice(0, 60)
  if (!label) return { ok: false as const, error: 'ใส่ชื่อโทเคน เช่น Claude เครื่องที่ทำงาน' }
  if (scope !== 'read' && (scope !== 'draft' || !canDraft(u))) return { ok: false as const, error: 'บัญชีนี้ออกโทเคนแบบเขียนร่างไม่ได้' }
  if (days !== CONTINUOUS && !DAYS.includes(days)) return { ok: false as const, error: 'เลือกอายุโทเคน' }
  if ((await payload.count({ collection: 'api_tokens', where: liveWhere(u) })).totalDocs >= MAX_TOKENS)
    return { ok: false as const, error: `มีโทเคนที่ใช้งานอยู่ครบ ${MAX_TOKENS} ตัวแล้ว เพิกถอนตัวที่ไม่ใช้ก่อน` }
  const token = `kmgsic_${randomBytes(32).toString('base64url')}`
  const expiresAt = days === CONTINUOUS ? null : new Date(Date.now() + days * 86400_000).toISOString()
  const t = await payload.create({
    collection: 'api_tokens',
    data: { user: u.id, name: label, scope, tokenHash: hash(token), sessionVersion: u.sessionVersion ?? 0, expiresAt },
  })
  await note(payload, u.id, 'token.create', `#${t.id} ${scope} ${days === CONTINUOUS ? 'ใช้งานต่อเนื่อง' : `${days} วัน`}`, t)
  return { ok: true as const, token }
}

/** เพิกถอนได้เฉพาะโทเคนของตัวเอง */
export async function revokeToken(payload: Payload, u: User, id: number) {
  const r = await payload.update({ collection: 'api_tokens', where: { and: [{ id: { equals: id } }, liveWhere(u)] }, data: { revokedAt: new Date().toISOString() } })
  if (r.docs[0]) await note(payload, u.id, 'token.revoke', `#${id}`, r.docs[0])
  return r.docs.length > 0
}

/** ตรวจโทเคนจาก header พร้อมสถานะปัจจุบันของผู้ใช้ทุกคำขอ */
export async function verifyToken(payload: Payload, authorization: string | null) {
  const token = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1]
  if (!token || !SHAPE.test(token)) return null
  const t = (await payload.find({ collection: 'api_tokens', where: { tokenHash: { equals: hash(token) } }, depth: 0, limit: 1 })).docs[0]
  if (!t || t.revokedAt || (t.expiresAt && new Date(t.expiresAt) <= new Date())) return null
  const user = await payload.findByID({ collection: 'users', id: t.user as number, depth: 0, disableErrors: true })
  if (!user?.active || (user.sessionVersion ?? 0) !== t.sessionVersion) return null
  if (!t.lastUsedAt || Date.now() - new Date(t.lastUsedAt).getTime() > 60_000)
    await payload.update({ collection: 'api_tokens', id: t.id, data: { lastUsedAt: new Date().toISOString() } })
  return { id: t.id, name: auditTokenName(t.name), scope: t.scope as Scope, user: { ...user, collection: 'users' as const } }
}
