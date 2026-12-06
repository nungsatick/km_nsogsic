import type { CollectionConfig } from 'payload'
import { hasRole, kmTeam, never } from '../access'

export const Units: CollectionConfig = {
  slug: 'units',
  labels: { singular: 'กลุ่มงาน', plural: 'กลุ่มงาน' },
  admin: { components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'units' } }] }, group: 'โครงสร้างความรู้', description: 'ยุบกลุ่มโดยปิดใช้งาน ความรู้เดิมยังอ้างถึงได้', hidden: ({ user }) => !hasRole(user, 'km-team', 'km-admin'), useAsTitle: 'abbr', defaultColumns: ['abbr', 'name', 'active'] },
  defaultSort: 'order',
  // ยุบกลุ่มด้วยการปิดใช้งาน ไม่ลบ เพื่อให้ความรู้เดิมยังอ้างถึงได้
  access: { read: () => true, create: kmTeam, update: kmTeam, delete: never, readVersions: kmTeam },
  versions: { maxPerDoc: 0 }, // เก็บประวัติการเปลี่ยนชื่อทุกครั้ง
  fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, unique: true, index: true },
    { name: 'name', label: 'ชื่อกลุ่มงาน', type: 'text', required: true },
    { name: 'abbr', label: 'ตัวย่อ', type: 'text', required: true },
    { name: 'order', label: 'ลำดับ', type: 'number', defaultValue: 0 },
    { name: 'active', label: 'ใช้งาน', type: 'checkbox', defaultValue: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
  ],
}
