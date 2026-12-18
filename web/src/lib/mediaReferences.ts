import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type PayloadRequest, type Where } from 'payload'
import { idOf, isAdmin } from '../access'

type Database = Pick<PostgresAdapter['drizzle'], 'execute'>
type Row = { id: number }

async function mediaDatabase(req: PayloadRequest, requireTransaction = false): Promise<Database> {
  const db = req.payload.db as unknown as PostgresAdapter
  const id = await req.transactionID
  const transaction = id == null ? undefined : db.sessions[id]?.db
  if (!transaction && requireTransaction) throw new Error('Media reference changes require a database transaction')
  return transaction ?? db.drizzle
}

/** ตรวจทั้งข้อมูลหลักและประวัติทุกเวอร์ชันโดยอ่านเลขไฟล์จากฐานข้อมูลโดยตรง */
const referencedMedia = sql`
  SELECT media_id::text AS id FROM knowledge_rels WHERE media_id IS NOT NULL
  UNION
  SELECT media_id::text AS id FROM _knowledge_v_rels WHERE media_id IS NOT NULL
  UNION
  SELECT COALESCE(node ->> 'id', node #>> '{}') FROM knowledge
  CROSS JOIN LATERAL jsonb_path_query(body, '$.** ? (@.type == "upload").value') AS node
  UNION
  SELECT COALESCE(node ->> 'id', node #>> '{}') FROM _knowledge_v
  CROSS JOIN LATERAL jsonb_path_query(version_body, '$.** ? (@.type == "upload").value') AS node
`

export async function unreferencedMediaIds(req: PayloadRequest) {
  const db = await mediaDatabase(req)
  const result = await db.execute<Row>(sql`
    SELECT m.id FROM media m
    WHERE m.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM (${referencedMedia}) AS used WHERE used.id = m.id::text)
    ORDER BY m.id
  `)
  return result.rows.map(({ id }) => id)
}

export async function assertMediaUnused(req: PayloadRequest, id: number | string) {
  const db = await mediaDatabase(req, true)
  // ล็อกไฟล์ก่อนตรวจซ้ำ งานบันทึกความรู้จะล็อกไฟล์ที่เพิ่มด้วย FOR KEY SHARE
  const locked = await db.execute<Row>(sql`SELECT id FROM media WHERE id = ${id} FOR UPDATE`)
  if (!locked.rows.length) throw new APIError('ไม่พบไฟล์นี้', 404, null, true)
  const used = await db.execute(sql`SELECT 1 FROM (${referencedMedia}) AS used WHERE used.id = ${String(id)} LIMIT 1`)
  if (used.rows.length) throw new APIError('ไฟล์นี้ยังใช้อยู่ในความรู้หรือประวัติเวอร์ชัน', 409, null, true)
}

function mediaIds(doc: { attachments?: unknown; body?: unknown }) {
  const ids = new Set<number>()
  const add = (value: unknown) => {
    const id = Number(idOf(value))
    if (Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647) ids.add(id)
  }
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return
    const node = value as Record<string, unknown>
    if (node.type === 'upload') add(node.value)
    Object.values(node).forEach(visit)
  }
  if (Array.isArray(doc.attachments)) doc.attachments.forEach(add)
  visit(doc.body)
  return ids
}

export async function lockNewMediaReferences(req: PayloadRequest, data: { attachments?: unknown; body?: unknown }, original?: { attachments?: unknown; body?: unknown }) {
  const existing = original ? mediaIds(original) : new Set<number>()
  const ids = [...mediaIds(data)].filter((id) => !existing.has(id))
  if (!ids.length) return
  const db = await mediaDatabase(req, true)
  const found = await db.execute<Row>(sql`
    SELECT id FROM media WHERE deleted_at IS NULL AND id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
    ORDER BY id FOR KEY SHARE
  `)
  if (found.rows.length !== ids.length) throw new APIError('ไฟล์ที่เพิ่มในความรู้ถูกลบแล้ว กรุณาเลือกไฟล์ใหม่', 409, null, true)
}

export async function replaceUnreferencedFilter(req: PayloadRequest, where: Where): Promise<Where> {
  let ids: Promise<number[]> | undefined
  const visit = async (condition: Where): Promise<Where> => {
    const { unreferenced, and, or, ...rest } = condition
    const other = {
      ...rest,
      ...(and && { and: await Promise.all(and.map(visit)) }),
      ...(or && { or: await Promise.all(or.map(visit)) }),
    }
    if (unreferenced === undefined) return other
    if (!isAdmin(req.user)) throw new APIError('เฉพาะผู้ดูแลระบบที่ใช้ตัวกรองการอ้างอิงได้', 403, null, true)
    if (!unreferenced || typeof unreferenced !== 'object' || !('equals' in unreferenced) ||
      (unreferenced.equals !== true && unreferenced.equals !== 'true')) {
      throw new APIError('ตัวกรองไฟล์ที่ไม่มีเรื่องอ้างอิงไม่ถูกต้อง', 400)
    }
    const matches = await (ids ??= unreferencedMediaIds(req))
    const filter: Where = matches.length ? { id: { in: matches } } : { id: { equals: 0 } }
    return Object.keys(other).length ? { and: [other, filter] } : filter
  }
  return visit(where)
}
