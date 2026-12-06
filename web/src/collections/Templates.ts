import type { CollectionConfig } from 'payload'
import { hasRole, kmTeam, loggedIn, never } from '../access'
import { bodyEditor } from '../lib/editor'
import { TYPES } from '../lib/options'

/** แม่แบบเริ่มต้นของแต่ละประเภท แก้แล้วมีผลกับเรื่องใหม่ ไม่เปลี่ยนเรื่องที่เขียนไปแล้ว */
export const Templates: CollectionConfig = {
  slug: 'templates',
  labels: { singular: 'แม่แบบ', plural: 'แม่แบบ' },
  admin: {
    components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'templates' } }] },
    group: 'โครงสร้างความรู้',
    description: 'โครงที่ผู้เขียนเห็นเมื่อกด "ใช้แม่แบบ" แก้แล้วมีผลกับเรื่องที่เขียนใหม่เท่านั้น',
    hidden: ({ user }) => !hasRole(user, 'km-team', 'km-admin'),
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'active', 'updatedAt'],
  },
  access: { read: loggedIn, create: kmTeam, update: kmTeam, delete: never, readVersions: kmTeam },
  versions: { maxPerDoc: 20 },
  defaultSort: 'id',
  fields: [
    { name: 'name', label: 'ชื่อ', type: 'text', required: true, maxLength: 120 },
    { name: 'type', label: 'ประเภทความรู้', type: 'select', required: true, unique: true, options: TYPES.map(({ label, value }) => ({ label, value })), access: { update: () => false }, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'active', label: 'ใช้งาน (ยกเลิกเพื่อซ่อนปุ่มแม่แบบของประเภทนี้)', type: 'checkbox', defaultValue: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'reset', type: 'ui', admin: { components: { Field: '/components/admin/TemplatePicker#TemplateReset' }, disableListColumn: true } },
    { name: 'body', label: 'โครงเนื้อหา', type: 'richText', required: true, editor: bodyEditor },
  ],
}
