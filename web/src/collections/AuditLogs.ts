import type { CollectionConfig, PayloadRequest } from 'payload'
import { adminOnly, hasRole, never } from '../access'

export const AuditLogs: CollectionConfig = {
  slug: 'audit_logs',
  labels: { singular: 'ประวัติการใช้งาน', plural: 'ประวัติการใช้งาน' },
  admin: {
    components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'audit_logs' } }] },
    group: 'ระบบ', useAsTitle: 'action', listSearchableFields: ['action', 'target', 'tokenName'],
    defaultColumns: ['createdAt', 'actor', 'channel', 'action', 'target', 'tokenId', 'statusCode'],
    hidden: ({ user }) => !hasRole(user, 'km-admin'),
  },
  forceSelect: { tokenName: true, action: true, statusCode: true },
  defaultSort: '-createdAt',
  access: { read: adminOnly, create: never, update: never, delete: never },
  fields: [
    { name: 'actor', label: 'ผู้ทำ', type: 'relationship', relationTo: 'users' },
    { name: 'channel', label: 'ช่องทาง', type: 'text', required: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'action', label: 'การกระทำ', type: 'text', required: true, index: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'target', label: 'เป้าหมาย', type: 'text', admin: { components: { Cell: '/components/admin/Stage#AuditTargetCell' } } },
    { name: 'tokenId', label: 'โทเคน MCP', type: 'number', admin: { components: { Cell: '/components/admin/Stage#AuditTokenCell' } } },
    { name: 'tokenName', label: 'ชื่อโทเคน', type: 'text' },
    { name: 'statusCode', label: 'ผลลัพธ์', type: 'number', admin: { components: { Cell: '/components/admin/Stage#AuditStatusCell' } } },
  ],
}

export const audit = (req: PayloadRequest, action: string, target: string, channel = 'admin') =>
  req.payload.create({ collection: 'audit_logs', data: { actor: req.user?.id, channel, action, target }, req })
