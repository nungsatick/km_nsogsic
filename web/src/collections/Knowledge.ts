import { randomBytes } from 'crypto'
import { APIError, type CollectionConfig, type Field, type FieldAccess, type Where } from 'payload'
import { canTrashOwnDraft, deleteArchived, hasRole, idOf, inUnit, isAdmin, isUnpublishedDraft, kmTeamField, readKnowledge, readKnowledgeVersions, updateKnowledge, writers } from '../access'
import { bodyEditor } from '../lib/editor'
import { parseEmbed } from '../lib/embeds'
import { audit } from './AuditLogs'
import { contextOf, FLOW, STEPS } from '../lib/flow'
import { lockNewMediaReferences } from '../lib/mediaReferences'
import { ACCESS_LEVELS, LIVE, STATUSES, TYPES } from '../lib/options'
import { dropKnowledge, syncKnowledge } from '../lib/search'
import { lockTrashRow, trashChanged } from '../lib/trash'

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // ไม่มี 0 O 1 I ที่อ่านสับสน
const newShortId = () => [...randomBytes(6)].map((b) => ALPHABET[b % 32]).join('')
const deny = (m: string) => new APIError(m, 403, null, true)
/** สิ่งที่ผู้ตรวจรับรองแล้ว เปลี่ยนพร้อมกับการเผยแพร่ไม่ได้ ต้องเปิดเป็นร่างและตรวจใหม่ */
const APPROVED_FIELDS = ['title', 'summary', 'body', 'type', 'category', 'accessLevel', 'attachments', 'datasets']
const plain = (v: unknown): string =>
  JSON.stringify(v ?? null, (k, x) => (k === '' || !x || typeof x !== 'object' || Array.isArray(x) || !('createdAt' in x) ? x : x.id))
const flat = (v: unknown) => (v && typeof v === 'object' && 'createdAt' in v ? plain((v as unknown as { id: unknown }).id) : plain(v))
const empty = (s: string) => (s === '[]' ? 'null' : s)
type Node = { type?: string; fields?: Record<string, unknown>; children?: Node[]; root?: Node }
const blocksOf = (n?: Node | null): Record<string, unknown>[] =>
  !n ? [] : [...(n.type === 'block' && n.fields ? [n.fields] : []), ...blocksOf(n.root), ...(n.children ?? []).flatMap(blocksOf)]
/** Payload ไม่ตรวจข้อมูลของร่าง จึงตรวจเองก่อนส่งให้ผู้ตรวจ */
const missing = (d: Record<string, unknown>) => {
  const out: string[] = []
  if (!String(d.title ?? '').trim()) out.push('ชื่อเรื่อง')
  if (!String(d.summary ?? '').trim()) out.push('สรุปย่อ')
  if (String(d.summary ?? '').length > 300) out.push('สรุปย่อไม่เกิน 300 ตัวอักษร')
  if (!d.type) out.push('ประเภท')
  if (!d.category) out.push('หมวดหลัก')
  for (const b of blocksOf(d.body as Node | null)) {
    if (b.blockType === 'embed' && (!parseEmbed(b.url) || !b.title)) out.push('ลิงก์ฝัง (ต้องเป็น https และมีชื่อเรื่อง)')
    if (b.blockType === 'code' && !b.code) out.push('code block ที่ยังว่าง')
    if (b.blockType === 'callout' && !b.text) out.push('กล่องข้อความที่ยังว่าง')
  }
  return [...new Set(out)]
}
const changed = (data: Record<string, unknown>, doc: Record<string, unknown>) =>
  APPROVED_FIELDS.filter((f) => data[f] !== undefined && empty(flat(data[f])) !== empty(flat(doc[f])))
const locked = { create: () => false, update: () => false }
/** เรื่องที่เผยแพร่อยู่หรือเลิกใช้ ช่องในหน้าแก้ไขเป็นแบบอ่านอย่างเดียวจนกว่าจะเปิดร่าง
 *  คำขอที่เปลี่ยนเป็นร่างพร้อมแก้เนื้อหาในครั้งเดียว (เช่น km_append_draft) ยังทำได้ */
const whileDraft: FieldAccess = ({ doc, data }) =>
  !LIVE.includes(String(doc?.stage ?? 'draft')) || (typeof data?.stage === 'string' && !LIVE.includes(data.stage))
const lockLive = (fields: Field[]): Field[] =>
  fields.map((f): Field => {
    if (f.type === 'tabs') return { ...f, tabs: f.tabs.map((t) => ({ ...t, fields: lockLive(t.fields) })) }
    if (!('name' in f) || f.type === 'ui' || f.name === 'stage') return f
    const prev = f.access?.update
    return { ...f, access: { ...f.access, update: prev ? async (a) => Boolean(await prev(a)) && Boolean(whileDraft(a)) : whileDraft } } as Field
  })
const side = { position: 'sidebar' as const }

export const Knowledge: CollectionConfig = {
  slug: 'knowledge',
  labels: { singular: 'ความรู้', plural: 'ความรู้' },
  admin: {
    useAsTitle: 'title',
    group: 'เนื้อหา',
    defaultColumns: ['title', 'stage', 'type', 'category', 'ownerUnit', 'updatedAt'],
    listSearchableFields: ['title', 'summary', 'shortId'],
    components: {
      beforeListTable: ['/components/admin/KnowledgeListFilters#KnowledgeListFilters'],
      // การเผยแพร่ทำผ่านขั้นตอนในช่องสถานะเท่านั้น
      edit: { beforeDocumentControls: ['/components/admin/Creator#Creator', '/components/admin/UnsavedPreview#UnsavedPreview'], PublishButton: '/components/admin/Workflow#NoButton', UnpublishButton: '/components/admin/Workflow#NoButton', Status: '/components/admin/Workflow#NoButton' },
    },
  },
  access: { read: readKnowledge, readVersions: readKnowledgeVersions, create: writers, update: updateKnowledge, delete: deleteArchived },
  disableDuplicate: true, // เริ่มเรื่องใหม่จากแม่แบบแทน
  trash: true,
  versions: { drafts: true, maxPerDoc: 0 },
  hooks: {
    beforeOperation: [
      async ({ args, operation, req }) => {
        // บันทึกเป็นร่างแยก เพื่อไม่ถอดฉบับที่เผยแพร่อยู่
        const a = args as { data?: { stage?: string; deletedAt?: string | null }; draft?: boolean; id?: unknown; trash?: boolean; where?: Where; req?: { user?: unknown } }
        if (operation === 'delete' && a.req?.user && a.id == null) {
          if (!a.trash) throw deny('ลบได้ทีละเรื่องเท่านั้น')
          a.where = { and: [a.where ?? {}, { deletedAt: { exists: true } }] }
        }
        if (operation === 'delete' && a.trash) req.context.permanentFromTrash = true
        if (operation === 'create') a.draft = true
        if (operation === 'update') {
          if (typeof a.id === 'number' || typeof a.id === 'string') await lockTrashRow(req, 'knowledge', a.id)
          const restoring = Boolean(a.trash && a.data?.deletedAt === null)
          req.context.restoreKnowledgeFromTrash = restoring
          if (restoring && a.where) a.where = { and: [a.where, { deletedAt: { exists: true } }] }
          a.draft = !a.data?.deletedAt && !restoring && !(a.data?.stage && LIVE.includes(a.data.stage))
        }
        return args
      },
    ],
    afterChange: [
      ({ doc, req }) => syncKnowledge(req.payload, doc, req),
      async ({ doc, previousDoc, operation, req }) => {
        if (!req.user || req.context.mcpDraftAudit) return
        if (operation === 'update' && Boolean(doc.deletedAt) !== Boolean(previousDoc?.deletedAt)) {
          await audit(req, doc.deletedAt ? 'knowledge.trash' : 'knowledge.restore', doc.shortId ?? String(doc.id))
          return
        }
        if (operation === 'create') await audit(req, 'knowledge.create', doc.shortId ?? String(doc.id))
        if (operation === 'update' && previousDoc && changed(doc, previousDoc).length) {
          await audit(req, 'knowledge.edit', doc.shortId ?? String(doc.id))
        }
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        // ดูฉบับล่าสุดด้วย เรื่องที่เลิกใช้แล้วแต่เปิดร่างใหม่อยู่ถือว่ายังไม่เลิกใช้
        const trashed = await lockTrashRow(req, 'knowledge', id)
        if (req.context.permanentFromTrash && !trashed) throw trashChanged()
        if (!req.user) return
        const now = (await req.payload.find({ collection: 'knowledge', draft: true, trash: true, depth: 0, limit: 1, where: { id: { equals: id } }, req })).docs[0]
        const unused = isUnpublishedDraft(now)
        if (now?.stage !== 'archived' && !unused) throw deny('ลบได้เฉพาะเรื่องที่เลิกใช้แล้ว หรือร่างที่ไม่เคยเผยแพร่')
      },
      ({ id, req }) => req.payload.delete({ collection: 'source_refs', where: { knowledge: { equals: id } }, req, context: { withKnowledge: true } }),
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await dropKnowledge(req.payload, doc.id)
        if (req.user) await audit(req, 'knowledge.delete', `${doc.shortId} (${doc.stage})`)
      },
    ],
    beforeChange: [
      async ({ data, originalDoc, operation, req }) => {
        if (operation === 'create') {
          delete data.deletedAt
          if (data.stage && data.stage !== 'draft') throw deny('ความรู้ใหม่ต้องเริ่มจากร่าง')
          data.shortId = newShortId()
          data.owner = req.user?.id
          data.authors = req.user ? [req.user.id] : []
          data.reviewNote = null
          data.reviewNoteBy = null
          data.stage = 'draft'
          data._status = 'draft'
          // กลุ่มเจ้าของมาจากหมวด ร่างของคนต่างกลุ่มจึงเข้าคิวผู้ตรวจที่ถูกกลุ่ม
          const cat = idOf(data.category)
          data.ownerUnit = cat
            ? idOf((await req.payload.findByID({ collection: 'categories', id: cat, depth: 0, req })).ownerUnit)
            : idOf((req.user as { unit?: unknown } | null)?.unit)
          return data
        }

        const trashed = await lockTrashRow(req, 'knowledge', originalDoc.id)
        if (trashed !== Boolean(originalDoc.deletedAt)) throw trashChanged()
        if (data.deletedAt || trashed) {
          if (!isAdmin(req.user) && !canTrashOwnDraft(req.user, originalDoc)) throw deny('จัดการถังขยะได้เฉพาะร่างของตนเองที่ไม่เคยเผยแพร่')
          if (originalDoc?.deletedAt && data.deletedAt !== null) throw deny('ต้องกู้คืนความรู้ก่อนแก้ไข')
          const unused = isUnpublishedDraft(originalDoc)
          if (!originalDoc?.deletedAt && originalDoc?.stage !== 'archived' && !unused) throw deny('ย้ายลงถังขยะได้เฉพาะเรื่องที่เลิกใช้แล้ว หรือร่างที่ไม่เคยเผยแพร่')
          // ข้อมูลล่าสุดของร่างอาจยังอยู่เฉพาะในตารางเวอร์ชัน
          return { ...originalDoc, deletedAt: data.deletedAt ? new Date().toISOString() : null }
        }

        const from: string = originalDoc?.stage ?? 'draft'
        let to: string = data.stage ?? from
        const c = contextOf(req.user, originalDoc)
        const note = typeof data.reviewNote === 'string' ? data.reviewNote.trim() : ''
        data.reviewNote = originalDoc?.reviewNote ?? null
        data.reviewNoteBy = idOf(originalDoc?.reviewNoteBy) ?? null
        // ผู้ที่แก้เนื้อหาระหว่างเป็นร่างถือเป็นผู้เขียน บันทึกเองโดยระบบ แก้จากภายนอกไม่ได้
        const authors = ((originalDoc?.authors ?? []) as unknown[]).map(idOf)
        data.authors = authors
        if (req.user && from === 'draft' && changed(data, originalDoc ?? {}).length && !authors.includes(req.user.id as number))
          data.authors = [...authors, req.user.id]
        if (from !== to) {
          if (from === 'in_review' && to === 'approved' && c.isAuthor && !isAdmin(req.user)) throw deny('รับรองเรื่องที่ตัวเองเขียนไม่ได้ ต้องให้ผู้ตรวจคนอื่น')
          if (!FLOW[from]?.[to]?.(c)) throw deny(`เปลี่ยนสถานะจาก ${from} เป็น ${to} ไม่ได้`)
          if (LIVE.includes(to)) {
            const diff = changed(data, originalDoc ?? {})
            if (diff.length) throw deny(`แก้ ${diff.join(', ')} พร้อมเปลี่ยนสถานะนี้ไม่ได้ ต้องเปิดเป็นร่างและตรวจใหม่`)
          }
          if (to === 'in_review') {
            const gaps = missing({ ...originalDoc, ...data })
            if (gaps.length) throw deny(`ยังส่งตรวจไม่ได้ ต้องแก้: ${gaps.join(', ')}`)
          }
          if (STEPS[from]?.[to]?.reason) {
            if (note.length < 5) throw deny('ระบุเหตุผลที่ส่งกลับอย่างน้อย 5 ตัวอักษร')
            data.reviewNote = note.slice(0, 1000)
            data.reviewNoteBy = req.user?.id
          }
          if (to === 'approved') {
            data.approvedBy = req.user?.id
            data.reviewNote = null
            data.reviewNoteBy = null
          }
          if (LIVE.includes(from) && to === 'draft') data.authors = req.user ? [req.user.id] : [] // เริ่มรอบแก้ไขใหม่
          if (to === 'draft' || to === 'in_review') data.approvedBy = null
        } else if (LIVE.includes(from)) {
          throw deny('ความรู้ที่เผยแพร่แล้วต้องเปิดเป็นร่างก่อนแก้ไข')
        } else if (from === 'approved') {
          to = 'draft' // แก้หลังผ่านการตรวจ ต้องตรวจใหม่
          data.approvedBy = null
        }
        // เปลี่ยนหมวดของร่างที่ยังไม่เคยเผยแพร่ ให้กลุ่มเจ้าของตามหมวดใหม่
        const cat = idOf(data.category)
        if (cat && cat !== idOf(originalDoc?.category) && !originalDoc?.publishedAt)
          data.ownerUnit = idOf((await req.payload.findByID({ collection: 'categories', id: cat, depth: 0, req })).ownerUnit)

        if (from !== to && req.user) await audit(req, `knowledge.${to}`, `${originalDoc?.shortId} จาก ${from}${c.isAuthor && to === 'approved' ? ' (รับรองเรื่องของตัวเอง)' : ''}`)
        data.stage = to
        data._status = LIVE.includes(to) ? 'published' : 'draft'
        if (to === 'published' && from !== to) {
          data.publishedAt = originalDoc?.publishedAt ?? new Date().toISOString()
          // ฉบับใหม่เมื่อเนื้อหาผ่านการตรวจรอบใหม่ (ไม่นับการยืนยันตอนถึงรอบทบทวน) คะแนน 5 ดาวผูกกับฉบับ
          if (from === 'approved') data.edition = (Number(originalDoc?.edition) || 0) + 1
          const months = TYPES.find((t) => t.value === data.type)?.months
          const due = new Date()
          if (months) due.setMonth(due.getMonth() + months)
          data.reviewDue = months ? due.toISOString() : null
        }
        return data
      },
      async ({ data, originalDoc, req }) => {
        await lockNewMediaReferences(req, data, originalDoc)
        return data
      },
    ],
  },
  fields: lockLive([
    {
      type: 'tabs',
      tabs: [
        {
          label: 'เนื้อหา',
          fields: [
            { name: 'title', label: 'ชื่อเรื่อง', type: 'text', required: true, admin: { description: 'เขียนให้รู้ว่าทำอะไรได้ เช่น ขั้นตอนนำเข้าชุดข้อมูลสู่ gdcatalog' } },
            { name: 'summary', label: 'สรุปย่อ', type: 'textarea', required: true, maxLength: 300, admin: { description: 'ไม่เกิน 300 ตัวอักษร แสดงในผลค้นหาและหัวเรื่อง' } },
            { name: 'template', type: 'ui', admin: { components: { Field: '/components/admin/TemplatePicker#TemplatePicker' }, disableListColumn: true } },
            { name: 'body', label: 'เนื้อหา', type: 'richText', editor: bodyEditor, admin: { description: 'พิมพ์ / เพื่อแทรกตาราง code block กล่องข้อความ ลิงก์ฝัง หรือภาพ' } },
          ],
        },
        {
          label: 'ไฟล์และชุดข้อมูล',
          fields: [
            { name: 'attachments', label: 'ไฟล์แนบ', type: 'upload', relationTo: 'media', hasMany: true },
            {
              name: 'datasets', label: 'ชุดข้อมูลที่เกี่ยวข้อง', type: 'array',
              fields: [
                { name: 'title', label: 'ชื่อ', type: 'text', required: true },
                { name: 'ref', label: 'CKAN id หรือ SDMX dataflow', type: 'text', required: true },
              ],
            },
          ],
        },
        {
          label: 'แท็กและระดับ',
          fields: [
            { name: 'tags', label: 'แท็ก', type: 'text', hasMany: true, admin: { description: 'พิมพ์แล้วกด Enter' } },
            { name: 'level', label: 'ระดับ', type: 'select', options: [{ label: 'พื้นฐาน', value: 'basic' }, { label: 'กลาง', value: 'intermediate' }, { label: 'เชี่ยวชาญ', value: 'expert' }] },
          ],
        },
      ],
    },
    { name: 'stage', label: 'สถานะ', type: 'select', required: true, options: STATUSES, defaultValue: 'draft', index: true, admin: { ...side, components: { Field: '/components/admin/Workflow#Workflow', Cell: '/components/admin/Stage#StageCell' } } },
    { name: 'type', label: 'ประเภท', type: 'select', required: true, options: TYPES.map(({ label, value }) => ({ label, value })), admin: { ...side, components: { Cell: '/components/admin/Stage#TagCell', Description: { path: '/components/admin/FieldHint#FieldHint', clientProps: { list: 'type' } } } } },
    { name: 'category', label: 'หมวดหลัก', type: 'relationship', relationTo: 'categories', required: true, admin: { ...side, components: { Description: { path: '/components/admin/FieldHint#FieldHint', clientProps: { list: 'category' } } } } },
    { name: 'accessLevel', label: 'ชั้นการเข้าถึง', type: 'select', required: true, options: ACCESS_LEVELS, defaultValue: 'center', index: true, admin: { ...side, components: { Cell: '/components/admin/Stage#TagCell', Description: { path: '/components/admin/FieldHint#FieldHint', clientProps: { list: 'access' } } } } },
    { name: 'ownerUnit', label: 'กลุ่มงานเจ้าของ', type: 'relationship', relationTo: 'units', access: { create: () => false, update: kmTeamField }, admin: side },
    { name: 'owner', label: 'เจ้าของความรู้', type: 'relationship', relationTo: 'users', access: { create: () => false, update: kmTeamField }, admin: side },
    {
      name: 'collaborators', label: 'ผู้ร่วมแก้ไข', type: 'relationship', relationTo: 'users', hasMany: true, admin: side,
      access: {
        update: ({ req, doc }) =>
          hasRole(req.user, 'km-team') ||
          (hasRole(req.user, 'reviewer') && inUnit(req.user, doc?.ownerUnit)) ||
          idOf(doc?.owner) === req.user?.id,
      },
    },
    { name: 'aiAssisted', label: 'AI ช่วยร่าง', type: 'checkbox', defaultValue: false, admin: side },
    { name: 'embeddable', label: 'อนุญาตให้ฝัง (เฉพาะชั้นสาธารณะ)', type: 'checkbox', defaultValue: true, admin: side },
    { name: 'shortId', label: 'รหัสลิงก์ถาวร', type: 'text', unique: true, index: true, access: locked, admin: { ...side, readOnly: true } },
    { name: 'approvedBy', label: 'ผู้ตรวจความถูกต้อง', type: 'relationship', relationTo: 'users', access: locked, admin: { ...side, readOnly: true } },
    // แสดงในช่องขั้นตอน เขียนผ่านการส่งกลับเท่านั้น และล้างเมื่อรับรองแล้ว
    { name: 'reviewNote', label: 'เหตุผลที่ส่งกลับ', type: 'textarea', maxLength: 1000, access: { create: () => false, read: ({ req }) => Boolean(req.user) }, admin: { hidden: true } },
    { name: 'reviewNoteBy', label: 'ผู้ส่งกลับ', type: 'relationship', relationTo: 'users', access: { ...locked, read: ({ req }) => Boolean(req.user) }, admin: { hidden: true } },
    { name: 'authors', label: 'ผู้เขียนรอบนี้', type: 'relationship', relationTo: 'users', hasMany: true, access: { ...locked, read: ({ req }) => Boolean(req.user) }, admin: { hidden: true } },
    { name: 'edition', label: 'ฉบับที่', type: 'number', access: locked, admin: { ...side, readOnly: true } },
    { name: 'publishedAt', label: 'วันเผยแพร่', type: 'date', access: locked, admin: { ...side, readOnly: true, date: { displayFormat: 'd MMM yo' } } },
    { name: 'reviewDue', label: 'วันทบทวนถัดไป', type: 'date', index: true, access: locked, admin: { ...side, readOnly: true, date: { displayFormat: 'd MMM yo' } } },
  ]),
}
