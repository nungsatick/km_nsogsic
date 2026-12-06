import { createServerFeature } from '@payloadcms/richtext-lexical'

/** ให้ตัวแก้ไขรับแม่แบบจากปุ่ม "ใช้แม่แบบ" */
export const TemplateFeature = createServerFeature({
  feature: { ClientFeature: '/components/admin/TemplatePlugin#TemplateClientFeature' },
  key: 'kmTemplate',
})
