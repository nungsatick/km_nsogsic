import type { CollectionConfig, PayloadRequest } from 'payload'
import { adminOnly, hasRole, never } from '../access'

export const AuditLogs: CollectionConfig = {
  slug: 'audit_logs',
  labels: { singular: 'บันทึกการใช้งาน', plural: 'บันทึกการใช้งาน' },
  admin: { components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'audit_logs' } }] }, group: 'ระบบ', useAsTitle: 'action', defaultColumns: ['createdAt', 'actor', 'action', 'target'], hidden: ({ user }) => !hasRole(user, 'km-admin') },
  defaultSort: '-createdAt',
  access: { read: adminOnly, create: never, update: never, delete: never },
  fields: [
    { name: 'actor', label: 'ผู้ทำ', type: 'relationship', relationTo: 'users' },
    { name: 'channel', label: 'ช่องทาง', type: 'text', required: true },
    { name: 'action', label: 'การกระทำ', type: 'text', required: true, index: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'target', label: 'เป้าหมาย', type: 'text' },
  ],
}

export const audit = (req: PayloadRequest, action: string, target: string, channel = 'admin') =>
  req.payload.create({ collection: 'audit_logs', data: { actor: req.user?.id, channel, action, target }, req })
