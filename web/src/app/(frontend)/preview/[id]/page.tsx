import { notFound, redirect } from 'next/navigation'
import type { Where } from 'payload'
import React from 'react'
import { ArticleView } from '@/components/ArticleView'
import { Icon } from '@/components/Icon'
import { blueprintLink } from '@/lib/blueprint-reference'
import { getContext } from '@/lib/data'
import { KNOWLEDGE_SHORT_ID, STATUSES } from '@/lib/options'

export const metadata = { title: 'ตัวอย่าง', robots: { index: false, follow: false } }

/** ตัวอย่างฉบับที่บันทึกล่าสุด เห็นเฉพาะผู้ที่อ่านร่างนั้นได้ */
export default async function Preview({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ by?: string }>
}) {
  const { id } = await params
  const byShortId = (await searchParams).by === 'shortId'
  if (byShortId ? !KNOWLEDGE_SHORT_ID.test(id) : !/^\d{1,9}$/.test(id)) notFound()
  const { payload, user } = await getContext()
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(`/preview/${id}${byShortId ? '?by=shortId' : ''}`)}`)
  const where: Where = byShortId ? { shortId: { equals: id } } : { id: { equals: Number(id) } }
  const r = await payload.find({ collection: 'knowledge', draft: true, user, overrideAccess: false, limit: 1, depth: 2, where })
  const k = r.docs[0]
  if (!k) notFound()
  return (
    <ArticleView
      k={k}
      referenceUrl={await blueprintLink(payload, user, k)}
      banner={
        <p className="note" role="status">
          <Icon name="warning" />
          <span>ตัวอย่างฉบับที่บันทึกล่าสุด สถานะ {STATUSES.find((s) => s.value === k.stage)?.label} <a href={`/admin/collections/knowledge/${k.id}`}>กลับไปแก้ไข</a></span>
        </p>
      }
    />
  )
}
