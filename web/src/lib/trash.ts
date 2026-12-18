import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type PayloadRequest } from 'payload'

/** ล็อกแถวหลักให้การย้าย กู้คืน และลบตรวจสถานะเดียวกับการบันทึก */
export async function lockTrashRow(req: PayloadRequest, collection: 'knowledge' | 'media', id: number | string) {
  const db = req.payload.db as unknown as PostgresAdapter
  const transaction = await req.transactionID
  const tx = transaction == null ? undefined : db.sessions[transaction]?.db
  if (!tx) throw new Error('Trash changes require a database transaction')
  const { rows } = await tx.execute<{ deleted_at: string | Date | null }>(
    sql`SELECT deleted_at FROM ${sql.identifier(collection)} WHERE id = ${id} FOR UPDATE`,
  )
  if (!rows.length) throw new APIError('ไม่พบรายการนี้', 404, null, true)
  return Boolean(rows[0].deleted_at)
}

export const trashChanged = () => new APIError('สถานะถังขยะเปลี่ยนแล้ว กรุณาโหลดรายการใหม่', 409, null, true)
