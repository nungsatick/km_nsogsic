import { createHash } from 'node:crypto'
import { APIError, createLocalReq, type Endpoint, type PayloadRequest } from 'payload'
import { canDelete } from '../access'
import { unreferencedMediaIds } from './mediaReferences'

const path = '/unreferenced/cleanup'
const signature = (ids: number[]) => createHash('sha256').update(ids.join(',')).digest('hex')
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const forbidden = () => reply({ error: 'บัญชีนี้ไม่มีสิทธิ์ลบไฟล์' }, 403)

export async function previewMediaCleanup(req: PayloadRequest) {
  if (!canDelete(req.user)) return forbidden()
  const ids = await unreferencedMediaIds(req)
  return reply({ count: ids.length, snapshot: signature(ids) })
}

export async function deleteUnreferencedMedia(req: PayloadRequest) {
  if (!canDelete(req.user)) return forbidden()
  if (req.headers.get('origin') !== process.env.APP_URL || !/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) return forbidden()
  const body = await req.json?.().catch(() => null)
  if (typeof body?.snapshot !== 'string' || !/^[0-9a-f]{64}$/.test(body.snapshot)) return reply({ error: 'ต้องตรวจรายการไฟล์ก่อนยืนยันลบ' }, 400)
  const ids = await unreferencedMediaIds(req)
  if (body.snapshot !== signature(ids)) return reply({ error: 'รายการไฟล์เปลี่ยนแล้ว กรุณาเปิดรายการเพื่อตรวจและยืนยันอีกครั้ง' }, 409)

  let deleted = 0
  let skipped = 0
  let failed = 0
  for (const id of ids) {
    // แต่ละไฟล์มีธุรกรรมของตัวเอง และใช้ access กับ beforeDelete ชุดเดียวกับหน้าหลังบ้าน
    const fileReq = await createLocalReq({ user: req.user ?? undefined, req: { headers: req.headers } }, req.payload)
    try {
      await req.payload.update({
        collection: 'media', id, data: { deletedAt: new Date().toISOString() },
        req: fileReq, overrideAccess: false, overrideLock: false, depth: 0,
      })
      deleted++
    } catch (error) {
      if (error instanceof APIError && [404, 409, 423].includes(error.status)) skipped++
      else {
        failed++
        req.payload.logger.error({ err: error, msg: `Media cleanup failed for file ${id}` })
      }
    }
  }
  return reply({ deleted, skipped, failed })
}

export const mediaCleanupEndpoints: Endpoint[] = [
  { path, method: 'get', handler: previewMediaCleanup },
  { path, method: 'post', handler: deleteUnreferencedMedia },
]
