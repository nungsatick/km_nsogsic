import type { CollectionConfig } from 'payload'
import { hasRole, kmTeam, never } from '../access'

const shared = {
  access: { read: kmTeam, create: never, update: never, delete: never },
  lockDocuments: false as const,
}

/** การเปิดอ่านรายครั้ง ใช้นับผู้อ่านไม่ซ้ำและกันนับซ้ำใน 30 นาที เก็บ 90 วันแล้วลบ (lib/stats.ts) */
export const ViewEvents: CollectionConfig = {
  slug: 'view_events',
  labels: { singular: 'การเปิดอ่าน', plural: 'การเปิดอ่าน' },
  admin: { group: 'ระบบ', hidden: true },
  ...shared,
  indexes: [{ fields: ['knowledge', 'user', 'at'] }],
  fields: [
    { name: 'knowledge', type: 'relationship', relationTo: 'knowledge', required: true },
    { name: 'user', type: 'relationship', relationTo: 'users' },
    { name: 'channel', type: 'text', required: true },
    { name: 'at', type: 'date', required: true, index: true },
  ],
}

/** ยอดอ่านรายวันต่อช่องทาง (เว็บ / ฝัง / MCP) เก็บถาวร */
export const ViewStats: CollectionConfig = {
  slug: 'view_stats',
  labels: { singular: 'สถิติการอ่าน', plural: 'สถิติการอ่าน' },
  admin: {
    group: 'เนื้อหา',
    defaultColumns: ['knowledge', 'day', 'channel', 'views', 'readers'],
    hidden: ({ user }) => !hasRole(user, 'km-team'),
  },
  defaultSort: '-day',
  ...shared,
  indexes: [{ fields: ['knowledge', 'day', 'channel'], unique: true }],
  fields: [
    { name: 'knowledge', label: 'ความรู้', type: 'relationship', relationTo: 'knowledge', required: true },
    { name: 'day', label: 'วันที่', type: 'text', required: true, index: true },
    { name: 'channel', label: 'ช่องทาง', type: 'text', required: true },
    { name: 'views', label: 'อ่าน (ครั้ง)', type: 'number', required: true, defaultValue: 0 },
    { name: 'readers', label: 'ผู้อ่านใหม่ของวัน (คน)', type: 'number', required: true, defaultValue: 0 },
  ],
}
