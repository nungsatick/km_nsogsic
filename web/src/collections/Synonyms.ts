import { APIError, type CollectionConfig } from 'payload'
import { deleteOnly, hasRole, kmTeam, loggedIn } from '../access'
import { cleanTerms, forgetSynonyms } from '../lib/synonyms'

/** กลุ่มคำพ้อง ค้นคำใดก็เจอทั้งกลุ่ม มีผลกับการค้นหาภายใน 1 นาที */
export const Synonyms: CollectionConfig = {
  slug: 'synonyms',
  labels: { singular: 'คำพ้อง', plural: 'คำพ้อง' },
  admin: {
    components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'synonyms' } }] },
    group: 'โครงสร้างความรู้',
    description: 'ค้นคำใดในกลุ่มก็เจอทั้งกลุ่ม มีผลกับการค้นหาภายใน 1 นาที ไม่ต้องสร้างดัชนีใหม่',
    hidden: ({ user }) => !hasRole(user, 'km-team', 'km-admin'),
    useAsTitle: 'label',
    defaultColumns: ['label', 'active', 'updatedAt'],
  },
  access: { read: loggedIn, create: kmTeam, update: kmTeam, delete: deleteOnly },
  hooks: {
    beforeValidate: [
      async ({ data, originalDoc, req }) => {
        if (!data?.terms) return data
        const terms = cleanTerms(data.terms)
        if (terms.length < 2) throw new APIError('ใส่อย่างน้อย 2 คำที่ไม่ซ้ำกัน', 400, null, true)
        const bad = terms.find((t) => t.length < 3 || t.length > 60)
        if (bad) throw new APIError(`“${bad}” ต้องยาว 3 ถึง 60 ตัวอักษร`, 400, null, true)
        const all = await req.payload.find({ collection: 'synonyms', depth: 0, pagination: false, req })
        for (const g of all.docs) {
          if (g.id === originalDoc?.id) continue
          const dup = terms.find((t) => g.terms?.includes(t))
          if (dup) throw new APIError(`“${dup}” อยู่ในกลุ่ม “${g.label}” แล้ว`, 400, null, true)
        }
        return { ...data, terms, label: terms.join(', ').slice(0, 200) }
      },
    ],
    afterChange: [() => forgetSynonyms()],
    afterDelete: [() => forgetSynonyms()],
  },
  fields: [
    { name: 'terms', label: 'คำในกลุ่ม', type: 'text', hasMany: true, required: true, minRows: 2, maxRows: 20, admin: { description: 'พิมพ์แล้วกด Enter เช่น บัญชีข้อมูล, data catalog, ckan ระบบปรับเป็นตัวพิมพ์เล็กให้' } },
    { name: 'note', label: 'หมายเหตุ', type: 'text', maxLength: 300 },
    { name: 'active', label: 'ใช้งาน', type: 'checkbox', defaultValue: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'label', label: 'กลุ่มคำ', type: 'text', access: { create: () => false, update: () => false }, admin: { hidden: true } },
  ],
}
