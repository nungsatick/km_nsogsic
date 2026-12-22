import type { CollectionConfig, RelationshipFieldSingleValidation } from 'payload'
import { hasRole, idOf, kmTeam, never } from '../access'

const twoLevels: RelationshipFieldSingleValidation = async (value, { req, id }) => {
  const parent = idOf(value)
  if (parent == null) return true
  if (parent === id) return 'หมวดแม่ต้องไม่ใช่ตัวเอง'
  const p = await req.payload.findByID({ collection: 'categories', id: parent, depth: 0, req })
  if (p.parent) return 'หมวดซ้อนได้ไม่เกิน 2 ระดับ'
  if (id) {
    const kids = await req.payload.count({ collection: 'categories', where: { parent: { equals: id } }, req })
    if (kids.totalDocs) return 'หมวดนี้มีหมวดย่อยแล้ว ย้ายไปอยู่ใต้หมวดอื่นไม่ได้'
  }
  return true
}

export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'หมวดความรู้', plural: 'หมวดความรู้' },
  admin: { components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'categories' } }] }, group: 'โครงสร้างความรู้', description: 'กลุ่มงานเจ้าของหมวดดูแลหมวด และรับผิดชอบร่างที่ผู้สร้างไม่มีกลุ่มงานหลัก', hidden: ({ user }) => !hasRole(user, 'km-team', 'km-admin'), useAsTitle: 'name', defaultColumns: ['name', 'ownerUnit', 'parent'] },
  defaultSort: 'order',
  access: { read: () => true, create: kmTeam, update: kmTeam, delete: never },
  fields: [
    { name: 'slug', label: 'รหัส', type: 'text', required: true, unique: true, index: true },
    { name: 'name', label: 'ชื่อหมวด', type: 'text', required: true },
    { name: 'description', label: 'คำอธิบาย', type: 'text' },
    { name: 'parent', label: 'หมวดแม่', type: 'relationship', relationTo: 'categories', validate: twoLevels },
    { name: 'ownerUnit', label: 'กลุ่มงานเจ้าของ', type: 'relationship', relationTo: 'units', required: true },
    { name: 'supportUnits', label: 'กลุ่มงานร่วมดูแล', type: 'relationship', relationTo: 'units', hasMany: true },
    { name: 'order', label: 'ลำดับ', type: 'number', defaultValue: 0 },
  ],
}
