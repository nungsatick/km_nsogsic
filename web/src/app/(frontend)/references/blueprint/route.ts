import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { redirect } from 'next/navigation'
import { BLUEPRINT_URL, blueprintKnowledgeId } from '@/lib/blueprint-reference'
import { getContext } from '@/lib/data'

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
}
const missing = () => new Response('ไม่พบเอกสารอ้างอิง', { status: 404, headers })

export async function GET() {
  const { payload, user } = await getContext()
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(BLUEPRINT_URL)}`)
  const id = await blueprintKnowledgeId(payload)
  if (!id) return missing()

  const visible = async (draft: boolean) => (await payload.find({
    collection: 'knowledge', user, overrideAccess: false, draft, depth: 0, limit: 1,
    where: { and: [
      { id: { equals: id } }, { accessLevel: { equals: 'center' } }, { deletedAt: { exists: false } },
      ...(draft ? [] : [{ _status: { equals: 'published' } }]),
    ] },
    select: { accessLevel: true },
  })).totalDocs > 0
  if (!await visible(true) && !await visible(false)) return missing()

  const html = await readFile(resolve(process.cwd(), '..', 'km-platform-blueprint.html'), 'utf8')
  return new Response(html, {
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  })
}
