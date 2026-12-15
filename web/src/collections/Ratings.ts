import type { CollectionConfig } from 'payload'
import { hasRole, kmTeam, never } from '../access'

export const RATING_REASONS = [
  { label: 'ล้าสมัย', value: 'outdated' },
  { label: 'ข้อมูลผิด', value: 'wrong' },
  { label: 'ไม่ครบ', value: 'incomplete' },
  { label: 'หาไม่เจอส่วนที่ต้องการ', value: 'not_found' },
  { label: 'อื่น ๆ', value: 'other' },
]

/** คะแนน 5 ดาว หนึ่งคนหนึ่งคะแนนต่อฉบับเผยแพร่ (edition) บันทึกผ่านหน้าความรู้เท่านั้น */
export const Ratings: CollectionConfig = {
  slug: 'ratings',
  labels: { singular: 'คะแนน', plural: 'คะแนน 5 ดาว' },
  admin: {
    group: 'เนื้อหา',
    defaultColumns: ['knowledge', 'stars', 'reason', 'reused', 'updatedAt'],
    hidden: ({ user }) => !hasRole(user, 'km-team'),
  },
  defaultSort: '-updatedAt',
  access: { read: kmTeam, create: never, update: never, delete: never },
  lockDocuments: false,
  indexes: [{ fields: ['knowledge', 'user', 'edition'], unique: true }],
  fields: [
    { name: 'knowledge', label: 'ความรู้', type: 'relationship', relationTo: 'knowledge', required: true, index: true },
    { name: 'user', label: 'ผู้ให้คะแนน', type: 'relationship', relationTo: 'users', required: true },
    { name: 'edition', label: 'ฉบับที่', type: 'number', required: true, min: 1 },
    { name: 'stars', label: 'ดาว', type: 'number', required: true, min: 1, max: 5 },
    { name: 'reason', label: 'เหตุผล (1–2 ดาว)', type: 'select', options: RATING_REASONS },
    { name: 'note', label: 'ข้อความ', type: 'textarea', maxLength: 300 },
    {
      name: 'reused', label: 'การนำความรู้ไปใช้', type: 'checkbox', defaultValue: false,
      admin: { components: { Cell: '/components/admin/Stage#ReuseStatusCell' } },
    },
    { name: 'reuseContext', label: 'ใช้กับงานอะไร', type: 'text', maxLength: 200 },
    { name: 'timeSavedHours', label: 'ประหยัดเวลา (ชั่วโมง)', type: 'number', min: 0, max: 1000 },
  ],
}
