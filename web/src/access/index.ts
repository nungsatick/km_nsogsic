import type { Access, FieldAccess, Where } from 'payload'

type U = { id: number | string; role?: string; unit?: unknown; extraUnits?: unknown[] | null }

export const idOf = (v: unknown) =>
  (v && typeof v === 'object' ? (v as { id: number }).id : v) as number | undefined
const asUser = (u: unknown) => (u || null) as U | null
export const isAdmin = (u: unknown) => asUser(u)?.role === 'km-admin'
/** ผู้ดูแลระบบทำได้ทุกอย่างแทนทุกบทบาท (ตัดสินใจ 2 ธ.ค. 2569) */
export const hasRole = (u: unknown, ...roles: string[]) => roles.includes(asUser(u)?.role ?? '') || isAdmin(u)
/** ลบถาวรได้เพียงบัญชีเดียวตาม KM_DELETE_USERNAME (username เปลี่ยนไม่ได้) ไม่ตั้งค่า = ไม่มีใครลบได้ */
export const canDelete = (u: unknown) => {
  const x = u as { username?: string; active?: boolean; role?: string } | null
  const only = process.env.KM_DELETE_USERNAME?.trim().toLowerCase()
  return Boolean(only && x?.username === only && x.active && isAdmin(x))
}
export const deleteOnly: Access = ({ req }) => canDelete(req.user)
const deletable: Where[] = [{ stage: { equals: 'archived' } }, { and: [{ _status: { equals: 'draft' } }, { publishedAt: { exists: false } }] }]
const notTrashed: Where = { deletedAt: { exists: false } }
export const deleteMedia: Access = ({ req, data }) => data?.deletedAt ? isAdmin(req.user) : canDelete(req.user)
/** ลบได้เฉพาะเรื่องที่เลิกใช้แล้ว หรือร่างที่ไม่เคยเผยแพร่ */
export const deleteArchived: Access = ({ req, data, id }) => {
  if (data?.deletedAt != null) {
    return isAdmin(req.user) ? { or: deletable } : id != null && ownUnpublishedDrafts(req.user)
  }
  return canDelete(req.user) ? { or: deletable } : false
}
export const unitIds = (u: unknown): number[] =>
  [asUser(u)?.unit, ...(asUser(u)?.extraUnits ?? [])].map(idOf).filter((x): x is number => x != null)
export const inUnit = (u: unknown, unit: unknown) => isAdmin(u) || unitIds(u).includes(idOf(unit) as number)

export const loggedIn: Access = ({ req }) => Boolean(req.user)
export const never: Access = () => false
export const kmTeam: Access = ({ req }) => hasRole(req.user, 'km-team')
export const adminOnly: Access = ({ req }) => hasRole(req.user, 'km-admin')
export const canWrite = (user: unknown) => hasRole(user, 'contributor', 'reviewer', 'km-team')
export const writers: Access = ({ req }) => canWrite(req.user)
export const isUnpublishedDraft = (doc: { stage?: unknown; publishedAt?: unknown } | null | undefined) =>
  doc?.stage === 'draft' && !doc.publishedAt
export const canTrashOwnDraft = (user: unknown, doc: { owner?: unknown; stage?: unknown; publishedAt?: unknown } | null | undefined) =>
  canWrite(user) && asUser(user)?.id === idOf(doc?.owner) && isUnpublishedDraft(doc)
export const ownUnpublishedDrafts = (user: unknown): Where | false => {
  const u = asUser(user)
  if (!u || !canWrite(u)) return false
  return { and: [{ owner: { equals: u.id } }, { stage: { equals: 'draft' } }, { publishedAt: { exists: false } }] }
}
export const kmTeamField: FieldAccess = ({ req }) => hasRole(req.user, 'km-team')
export const adminField: FieldAccess = ({ req }) => hasRole(req.user, 'km-admin')

/** เงื่อนไขตามชั้นการเข้าถึง ผู้ใช้ที่ไม่มีกลุ่มงานใน ศย. เห็นถึงชั้น "ภายใน สสช." */
const levelWhere = (user: unknown): Where => {
  const u = asUser(user)
  if (!u) return { accessLevel: { equals: 'public' } }
  const units = unitIds(u)
  const center = units.length > 0 || hasRole(u, 'km-team', 'km-admin')
  const or: Where[] = [{ accessLevel: { in: center ? ['public', 'nso', 'center'] : ['public', 'nso'] } }]
  if (units.length) or.push({ ownerUnit: { in: units } })
  return { or }
}

export const readKnowledge: Access = ({ req }) => {
  const u = asUser(req.user)
  if (isAdmin(u)) return true
  const live: Where = { and: [notTrashed, { _status: { equals: 'published' } }, levelWhere(u)] }
  if (!u) return live
  const or: Where[] = [live, { owner: { equals: u.id } }, { collaborators: { contains: u.id } }]
  const units = unitIds(u)
  if (units.length && hasRole(u, 'reviewer')) or.push({ ownerUnit: { in: units } })
  // ทีม KM เห็นร่างทุกกลุ่ม ยกเว้นชั้นจำกัดเฉพาะกลุ่มที่ยังไม่ผ่านผู้ตรวจ
  if (hasRole(u, 'km-team')) or.push({ accessLevel: { not_equals: 'restricted' } }, { stage: { equals: 'approved' } })
  return { and: [notTrashed, { or }] }
}

export const updateKnowledge: Access = ({ req, data, id }) => {
  const u = asUser(req.user)
  if (isAdmin(u)) return true
  if (!u || !canWrite(u)) return false
  if (req.context.restoreKnowledgeFromTrash && data?.deletedAt === null) {
    const own = ownUnpublishedDrafts(u)
    return id != null && own && { and: [own, { deletedAt: { exists: true } }] }
  }
  const or: Where[] = [{ owner: { equals: u.id } }, { collaborators: { contains: u.id } }]
  const units = unitIds(u)
  if (hasRole(u, 'km-team')) or.push({ accessLevel: { not_equals: 'restricted' } }, { stage: { equals: 'approved' } })
  else if (units.length && hasRole(u, 'reviewer')) or.push({ ownerUnit: { in: units } })
  else if (units.length) or.push({ and: [{ ownerUnit: { in: units } }, { _status: { equals: 'published' } }] })
  return { and: [notTrashed, { or }] }
}

export const readMedia: Access = ({ req }) => {
  if (isAdmin(req.user)) return true
  const w = levelWhere(req.user)
  return { and: [notTrashed, req.user ? { or: [w, { createdBy: { equals: req.user.id } }] } : w] }
}

/** ประวัติเวอร์ชันมีร่างทุกฉบับ เปิดเฉพาะเจ้าของ ผู้ตรวจของกลุ่ม และทีม KM */
export const readKnowledgeVersions: Access = async ({ req }): Promise<boolean | Where> => {
  const u = asUser(req.user)
  if (!u) return false
  if (isAdmin(u)) return true
  const or: Where[] = [{ 'version.owner': { equals: u.id } }]
  const units = unitIds(u)
  if (units.length && hasRole(u, 'reviewer')) or.push({ 'version.ownerUnit': { in: units } })
  if (hasRole(u, 'km-team')) or.push({ 'version.accessLevel': { not_equals: 'restricted' } })
  const trashed = await req.payload.find({
    collection: 'knowledge', trash: true, overrideAccess: true, pagination: false, depth: 0, select: {},
    where: { deletedAt: { exists: true } }, req,
  })
  return trashed.docs.length ? { and: [{ or }, { parent: { not_in: trashed.docs.map((doc) => doc.id) } }] } : { or }
}
