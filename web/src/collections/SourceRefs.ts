import type { CollectionConfig } from 'payload'
import { deleteOnly, hasRole, never, writers } from '../access'
import { audit } from './AuditLogs'

/** เลขเคสหรือลายนิ้วมือไฟล์ (sha256) ที่นำเข้าแล้ว 1 รายการอยู่ได้ความรู้เดียว สร้างผ่าน KM API เท่านั้น */
export const SourceRefs: CollectionConfig = {
  slug: 'source_refs',
  labels: { singular: 'แหล่งที่มา', plural: 'แหล่งที่มา' },
  admin: {
    components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'source_refs' } }] },
    group: 'เนื้อหา',
    description: 'เคสและเอกสารที่บันทึกเป็นความรู้แล้ว รายการในนี้จะไม่ถูกนำเข้าซ้ำ',
    useAsTitle: 'label',
    defaultColumns: ['label', 'knowledge', 'createdBy', 'createdAt'],
    hidden: ({ user }) => !hasRole(user, 'contributor', 'reviewer', 'km-team'),
  },
  access: { read: writers, create: never, update: never, delete: deleteOnly },
  lockDocuments: false,
  hooks: { afterDelete: [({ doc, req, context }) => (req.user && !context.withKnowledge ? audit(req, 'source.delete', doc.label) : undefined)] },
  fields: [
    { name: 'label', label: 'เคสหรือเอกสาร', type: 'text', required: true },
    { name: 'ref', label: 'รหัสอ้างอิง', type: 'text', required: true, unique: true, index: true },
    { name: 'knowledge', label: 'ความรู้', type: 'relationship', relationTo: 'knowledge', required: true, index: true },
    { name: 'createdBy', label: 'ผู้นำเข้า', type: 'relationship', relationTo: 'users' },
  ],
}
