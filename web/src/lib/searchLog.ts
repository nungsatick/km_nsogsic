import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

export const KEEP_SEARCH_DAYS = 180
type Db = { drizzle: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> } }

/** ทำคำค้นให้เทียบกันได้: ตัดช่องว่างซ้ำ ตัวพิมพ์เล็ก ยาวไม่เกิน 100 ตัว */
export const normalizeQuery = (q: string) => q.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 100)

/** บันทึกคำค้นหน้าแรกของผลลัพธ์ ไม่ผูกกับผู้ใช้ ถ้าบันทึกไม่ได้ก็ไม่ทำให้การค้นล้ม */
export async function logSearch(payload: Payload, q: string, results: number, channel: 'web' | 'mcp') {
  const query = normalizeQuery(q)
  if (!query) return
  const db = (payload.db as unknown as Db).drizzle
  try {
    await db.execute(sql`INSERT INTO search_logs (query, channel, results, updated_at, created_at) VALUES (${query}, ${channel}, ${results}, now(), now())`)
    if (Math.random() < 0.02) await db.execute(sql`DELETE FROM search_logs WHERE created_at < now() - make_interval(days => ${KEEP_SEARCH_DAYS})`)
  } catch (e) {
    payload.logger.error(`บันทึกคำค้นไม่ได้: ${(e as Error).message}`)
  }
}
