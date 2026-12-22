import { hasRole } from '@/access'
import { getContext } from '@/lib/data'
import { loadUnsavedArticle } from '../load'

const MAX_BYTES = 1024 * 1024

const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  if (req.headers.get('origin') !== process.env.APP_URL) return reply({ error: 'คำขอไม่ถูกต้อง' }, 403)
  const { payload, user } = await getContext()
  if (!user || !hasRole(user, 'contributor', 'reviewer', 'km-team')) return reply({ error: 'ไม่มีสิทธิ์ดูตัวอย่าง' }, 403)
  if (!req.body || !/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? ''))
    return reply({ error: 'รูปแบบคำขอไม่ถูกต้อง' }, 415)

  let snapshot: unknown
  try {
    const reader = req.body.getReader()
    const decoder = new TextDecoder()
    let bytes = 0
    let json = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_BYTES) {
        await reader.cancel()
        return reply({ error: 'เนื้อหายาวเกินกว่าจะแสดงตัวอย่าง' }, 413)
      }
      json += decoder.decode(value, { stream: true })
    }
    snapshot = JSON.parse(json + decoder.decode())
  } catch {
    return reply({ error: 'ข้อมูลตัวอย่างไม่ถูกต้อง' }, 400)
  }
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot))
    return reply({ error: 'ข้อมูลตัวอย่างไม่ถูกต้อง' }, 400)

  return reply(await loadUnsavedArticle({ payload, user }, snapshot))
}
