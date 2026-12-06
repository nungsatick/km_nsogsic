import type { CollectionConfig } from 'payload'
import { kmTeam, never } from '../access'

/** คำค้นสำหรับหาช่องว่างความรู้ ไม่เก็บว่าใครค้น เก็บ 180 วันแล้วลบ (lib/searchLog.ts)
 *  แดชบอร์ดแสดงเฉพาะคำที่ถูกค้นตั้งแต่ 2 ครั้ง เพื่อไม่ให้คำค้นครั้งเดียวที่อาจเป็นชื่อคนโผล่ */
export const SearchLogs: CollectionConfig = {
  slug: 'search_logs',
  labels: { singular: 'คำค้น', plural: 'คำค้น' },
  admin: { group: 'ระบบ', hidden: true },
  access: { read: kmTeam, create: never, update: never, delete: never },
  lockDocuments: false,
  indexes: [{ fields: ['query', 'createdAt'] }],
  fields: [
    { name: 'query', type: 'text', required: true },
    { name: 'channel', type: 'text', required: true },
    { name: 'results', type: 'number', required: true },
  ],
}
