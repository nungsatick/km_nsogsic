import { APIError, type CollectionConfig } from 'payload'
import { deleteOnly, hasRole, idOf, readMedia, writers } from '../access'
import { extractText } from '../lib/fileText'
import { syncKnowledge } from '../lib/search'
import { ACCESS_LEVELS } from '../lib/options'
import { audit } from './AuditLogs'

type Node = { type?: string; value?: unknown; children?: Node[]; root?: Node }
const hasUpload = (n: unknown, id: unknown): boolean => {
  const x = n as Node | null | undefined
  return Boolean(x && ((x.type === 'upload' && idOf(x.value) === id) || hasUpload(x.root, id) || x.children?.some((c) => hasUpload(c, id))))
}
const locked = { create: () => false, update: () => false }

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'ไฟล์', plural: 'ไฟล์' },
  admin: { components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'media' } }] }, group: 'เนื้อหา', description: 'ภาพ เอกสาร และวิดีโอ ใช้ชั้นการเข้าถึงของตัวไฟล์เอง', defaultColumns: ['filename', 'alt', 'accessLevel', 'ownerUnit', 'updatedAt'] },
  access: {
    read: readMedia,
    create: writers,
    update: ({ req }) => hasRole(req.user, 'km-team') || (req.user ? { createdBy: { equals: req.user.id } } : false),
    delete: deleteOnly,
  },
  upload: {
    mimeTypes: [
      'image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/csv', 'video/mp4',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    // แปลงภาพเป็น WebP ซึ่งตัดข้อมูล EXIF (ตำแหน่งที่ถ่าย) ออกด้วย
    formatOptions: { format: 'webp', options: { quality: 82 } },
  },
  hooks: {
    beforeOperation: [
      ({ args, operation }) => {
        const a = args as { id?: unknown; req?: { user?: unknown } }
        if (operation === 'delete' && a.req?.user && a.id == null) throw new APIError('ลบได้ทีละไฟล์เท่านั้น', 403, null, true)
        return args
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        // ดูทั้งร่างล่าสุดและฉบับที่เผยแพร่ ทั้งช่องไฟล์แนบและภาพในเนื้อหา
        for (const draft of [true, false]) {
          const all = await req.payload.find({ collection: 'knowledge', draft, depth: 0, pagination: false, select: { shortId: true, attachments: true, body: true }, req })
          const used = all.docs.find((k) => k.attachments?.some((a) => idOf(a) === id) || hasUpload(k.body, id))
          if (used) throw new APIError(`ไฟล์นี้ใช้อยู่ในเรื่อง ${used.shortId} เอาออกก่อนจึงลบได้`, 400, null, true)
        }
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        if (req.user) await audit(req, 'media.delete', `${doc.id} ${doc.filename}`)
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (operation !== 'update' || (doc.accessLevel === previousDoc?.accessLevel && doc.filename === previousDoc?.filename && doc.filesize === previousDoc?.filesize)) return
        // เปลี่ยนชั้นหรือเปลี่ยนไฟล์แล้ว ข้อความในไฟล์อาจต้องออกจากดัชนีค้นหา
        const ks = await req.payload.find({ collection: 'knowledge', depth: 0, pagination: false, where: { and: [{ attachments: { contains: doc.id } }, { _status: { equals: 'published' } }] }, req })
        for (const k of ks.docs) await syncKnowledge(req.payload, k, req)
      },
    ],
    beforeChange: [
      async ({ data, req }) => {
        if (!req.file) return data
        try {
          data.text = await extractText(req.file.data, req.file.mimetype)
        } catch (e) {
          data.text = null
          req.payload.logger.warn(`อ่านข้อความในไฟล์ ${req.file.name} ไม่ได้: ${(e as Error).message}`)
        }
        return data
      },
      ({ data, operation, req }) => {
        if (operation === 'create' && req.user) {
          data.createdBy = req.user.id
          const draftUnit = req.context.mcpDraftMediaOwnerUnit
          data.ownerUnit = typeof draftUnit === 'number' || draftUnit === null ? draftUnit : idOf((req.user as { unit?: unknown }).unit)
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'alt', label: 'คำอธิบายสำหรับผู้พิการทางสายตา', type: 'text', required: true },
    { name: 'caption', label: 'คำบรรยาย', type: 'text' },
    { name: 'accessLevel', label: 'ชั้นการเข้าถึง', type: 'select', options: ACCESS_LEVELS, defaultValue: 'center', required: true, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'ownerUnit', label: 'กลุ่มงานเจ้าของ', type: 'relationship', relationTo: 'units', access: locked, admin: { readOnly: true } },
    { name: 'text', type: 'textarea', access: { ...locked, read: () => false }, admin: { hidden: true } },
    { name: 'createdBy', label: 'ผู้อัปโหลด', type: 'relationship', relationTo: 'users', access: locked, admin: { readOnly: true } },
  ],
}
