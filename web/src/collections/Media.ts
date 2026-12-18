import { APIError, type CollectionConfig, type Where } from 'payload'
import { deleteMedia, hasRole, idOf, isAdmin, readMedia, writers } from '../access'
import { extractText } from '../lib/fileText'
import { mediaCleanupEndpoints } from '../lib/mediaCleanup'
import { assertMediaUnused, replaceUnreferencedFilter } from '../lib/mediaReferences'
import { syncKnowledge } from '../lib/search'
import { ACCESS_LEVELS } from '../lib/options'
import { lockTrashRow, trashChanged } from '../lib/trash'
import { audit } from './AuditLogs'

const locked = { create: () => false, update: () => false }

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'ไฟล์', plural: 'ไฟล์' },
  admin: { components: { beforeListTable: ['/components/admin/MediaListFilters#MediaListFilters'] }, group: 'เนื้อหา', description: 'ภาพ เอกสาร และวิดีโอ ใช้ชั้นการเข้าถึงของตัวไฟล์เอง', defaultColumns: ['filename', 'alt', 'filesize', 'createdAt', 'accessLevel', 'ownerUnit', 'updatedAt'] },
  endpoints: mediaCleanupEndpoints,
  trash: true,
  access: {
    read: readMedia,
    create: writers,
    update: ({ req }): boolean | Where => {
      if (isAdmin(req.user)) return true
      if (!req.user) return false
      return { deletedAt: { exists: false }, ...(!hasRole(req.user, 'km-team') && { createdBy: { equals: req.user.id } }) }
    },
    delete: deleteMedia,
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
      async ({ args, operation, req }) => {
        const a = args as { id?: unknown; trash?: boolean; where?: Where; req?: { user?: unknown } }
        if (operation === 'delete' && a.req?.user && a.id == null) {
          if (!a.trash) throw new APIError('ลบได้ทีละไฟล์เท่านั้น', 403, null, true)
          a.where = { and: [a.where ?? {}, { deletedAt: { exists: true } }] }
        }
        if (operation === 'delete' && a.trash) req.context.permanentFromTrash = true
        if (operation === 'update' && (typeof a.id === 'string' || typeof a.id === 'number')) await lockTrashRow(req, 'media', a.id)
        // ปุ่มลบเหนือรายการใช้ bulk PATCH เพื่อย้ายไฟล์ลงถังขยะ
        if ((operation === 'read' || operation === 'count' || operation === 'update') && 'where' in args && args.where) {
          return { ...args, where: await replaceUnreferencedFilter(req, args.where) }
        }
        return args
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const trashed = await lockTrashRow(req, 'media', id)
        if (req.context.permanentFromTrash && !trashed) throw trashChanged()
        await assertMediaUnused(req, id)
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        if (req.user) await audit(req, 'media.delete', `${doc.id} ${doc.filename}`)
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (req.user && operation === 'update' && Boolean(doc.deletedAt) !== Boolean(previousDoc?.deletedAt)) {
          await audit(req, doc.deletedAt ? 'media.trash' : 'media.restore', `${doc.id} ${doc.filename}`)
        }
        if (operation !== 'update' || (doc.accessLevel === previousDoc?.accessLevel && doc.filename === previousDoc?.filename && doc.filesize === previousDoc?.filesize)) return
        // เปลี่ยนชั้นหรือเปลี่ยนไฟล์แล้ว ข้อความในไฟล์อาจต้องออกจากดัชนีค้นหา
        const ks = await req.payload.find({ collection: 'knowledge', depth: 0, pagination: false, where: { and: [{ attachments: { contains: doc.id } }, { _status: { equals: 'published' } }] }, req })
        for (const k of ks.docs) await syncKnowledge(req.payload, k, req)
      },
    ],
    beforeChange: [
      async ({ data, originalDoc, operation, req }) => {
        if (operation === 'create') delete data.deletedAt
        else if (data.deletedAt || originalDoc?.deletedAt) {
          const trashed = await lockTrashRow(req, 'media', originalDoc.id)
          if (trashed !== Boolean(originalDoc.deletedAt)) throw trashChanged()
          if (!isAdmin(req.user)) throw new APIError('เฉพาะผู้ดูแลระบบที่จัดการถังขยะได้', 403, null, true)
          if (req.file) throw new APIError('ย้ายหรือกู้คืนไฟล์แยกจากการอัปโหลด', 400, null, true)
          if (originalDoc?.deletedAt && data.deletedAt !== null) throw new APIError('ต้องกู้คืนไฟล์ก่อนแก้ไข', 409, null, true)
          if (data.deletedAt) await assertMediaUnused(req, originalDoc.id)
          return { deletedAt: data.deletedAt ? new Date().toISOString() : null }
        }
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
