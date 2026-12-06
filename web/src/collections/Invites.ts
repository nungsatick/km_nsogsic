import type { CollectionConfig } from 'payload'
import { adminOnly, never } from '../access'
import { hasRole } from '../access'

// ประวัติการออกลิงก์ สร้างและแก้ผ่านโค้ดเท่านั้น
export const Invites: CollectionConfig = {
  slug: 'invites',
  labels: { singular: 'ลิงก์ activate', plural: 'ประวัติลิงก์ activate' },
  admin: { components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'invites' } }] }, group: 'ระบบ', useAsTitle: 'purpose', defaultColumns: ['user', 'purpose', 'expiresAt', 'usedAt', 'outcome', 'createdBy'], hidden: ({ user }) => !hasRole(user, 'km-admin') },
  access: { read: adminOnly, create: never, update: never, delete: never },
  fields: [
    { name: 'user', label: 'ผู้ใช้', type: 'relationship', relationTo: 'users', required: true },
    { name: 'purpose', label: 'ใช้เพื่อ', type: 'select', required: true, options: [{ label: 'เปิดใช้บัญชี', value: 'activate' }, { label: 'ตั้งรหัสผ่านใหม่', value: 'reset' }], admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'tokenHash', type: 'text', required: true, unique: true, index: true, hidden: true, access: { read: () => false } },
    { name: 'expiresAt', label: 'หมดอายุ', type: 'date', required: true, admin: { date: { displayFormat: 'd MMM yo HH:mm' } } },
    { name: 'usedAt', label: 'ใช้หรือยกเลิกเมื่อ', type: 'date', admin: { date: { displayFormat: 'd MMM yo HH:mm' } } },
    { name: 'outcome', label: 'ผล', type: 'select', options: [{ label: 'ใช้แล้ว', value: 'used' }, { label: 'ถูกแทนด้วยลิงก์ใหม่', value: 'replaced' }], admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'attempts', label: 'จำนวนครั้งที่ลอง', type: 'number', required: true, defaultValue: 0 },
    { name: 'createdBy', label: 'ผู้ออกลิงก์', type: 'relationship', relationTo: 'users' },
  ],
}
