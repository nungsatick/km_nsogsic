import { BlocksFeature, EXPERIMENTAL_TableFeature, FixedToolbarFeature, lexicalEditor, LinkFeature } from '@payloadcms/richtext-lexical'
import type { Block, Field } from 'payload'
import { LANGUAGES, TONES } from './blocks'
import { parseEmbed } from './embeds'
import { TemplateFeature } from './templateFeature'

const blockSnapshot: Field = {
  name: 'previewSnapshot',
  type: 'ui',
  admin: { components: { Field: '/components/admin/BlockSnapshot#BlockSnapshot' } },
}

const Code: Block = {
  slug: 'code',
  labels: { singular: 'Code block', plural: 'Code block' },
  fields: [
    blockSnapshot,
    { name: 'language', label: 'ภาษา', type: 'select', options: LANGUAGES, defaultValue: 'python', required: true },
    { name: 'filename', label: 'ชื่อไฟล์หรือคำอธิบาย', type: 'text', maxLength: 120 },
    { name: 'code', label: 'โค้ด', type: 'textarea', required: true, maxLength: 20000, admin: { rows: 10, className: 'km-code', description: 'ห้ามใส่รหัสผ่าน token หรือข้อมูลส่วนบุคคล' } },
  ],
}
const Callout: Block = {
  slug: 'callout',
  labels: { singular: 'กล่องข้อความ', plural: 'กล่องข้อความ' },
  fields: [
    blockSnapshot,
    { name: 'tone', label: 'ชนิด', type: 'select', options: TONES, defaultValue: 'info', required: true },
    { name: 'title', label: 'หัวข้อ', type: 'text', maxLength: 120 },
    { name: 'text', label: 'ข้อความ', type: 'textarea', required: true, maxLength: 2000 },
  ],
}
const Embed: Block = {
  slug: 'embed',
  labels: { singular: 'ลิงก์ฝัง', plural: 'ลิงก์ฝัง' },
  fields: [
    blockSnapshot,
    {
      name: 'url', label: 'ลิงก์ (https)', type: 'text', required: true, maxLength: 2000,
      validate: (v: unknown) => (parseEmbed(v) ? true : 'ใส่ลิงก์ที่ขึ้นต้นด้วย https://'),
      admin: { description: 'YouTube เว็บ nso.go.th gdcatalog.go.th และ Power BI แสดงเป็นกรอบ เว็บอื่นแสดงเป็นการ์ดลิงก์' },
    },
    { name: 'title', label: 'ชื่อเรื่อง', type: 'text', required: true, maxLength: 200 },
    { name: 'description', label: 'คำอธิบาย', type: 'textarea', maxLength: 500 },
  ],
}

export const bodyEditor = lexicalEditor({
  features: ({ defaultFeatures }) => [
    ...defaultFeatures.filter((f) => f.key !== 'relationship' && f.key !== 'link'),
    LinkFeature({ enabledCollections: ['knowledge'] }),
    FixedToolbarFeature(),
    EXPERIMENTAL_TableFeature(),
    TemplateFeature(),
    BlocksFeature({ blocks: [Code, Callout, Embed] }),
  ],
})
