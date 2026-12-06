import type { CollectionConfig } from 'payload'
import { never } from '../access'

/** โทเคนส่วนตัวสำหรับ km-gsic-mcp สร้างและแก้ผ่าน lib/apiTokens เท่านั้น */
export const ApiTokens: CollectionConfig = {
  slug: 'api_tokens',
  labels: { singular: 'โทเคน MCP', plural: 'โทเคน MCP' },
  admin: { hidden: true },
  access: { read: never, create: never, update: never, delete: never },
  lockDocuments: false,
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'name', type: 'text', required: true, maxLength: 60 },
    { name: 'scope', type: 'select', required: true, defaultValue: 'read', options: ['read', 'draft'] }, // draft = อ่าน และสร้างหรือต่อเติมร่าง,
    { name: 'tokenHash', type: 'text', required: true, unique: true, index: true, hidden: true, access: { read: () => false } },
    // ปิดบัญชี รีเซ็ต 2FA ตั้งรหัสใหม่ หรือออกจากระบบทุกอุปกรณ์ ทำให้โทเคนเดิมใช้ไม่ได้ด้วย
    { name: 'sessionVersion', type: 'number', required: true },
    { name: 'expiresAt', type: 'date', required: true },
    { name: 'lastUsedAt', type: 'date' },
    { name: 'revokedAt', type: 'date' },
  ],
}
