import { notFound, redirect } from 'next/navigation'
import React from 'react'
import { ArticleView } from '@/components/ArticleView'
import { Icon } from '@/components/Icon'
import { getContext } from '@/lib/data'
import { STATUSES } from '@/lib/options'

export const metadata = { title: 'ตัวอย่าง', robots: { index: false, follow: false } }

/** ตัวอย่างฉบับที่บันทึกล่าสุด เห็นเฉพาะผู้ที่อ่านร่างนั้นได้ */
export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{1,9}$/.test(id)) notFound()
  const { payload, user } = await getContext()
  if (!user) redirect(`/auth/login?next=/preview/${id}`)
  const r = await payload.find({ collection: 'knowledge', draft: true, user, overrideAccess: false, limit: 1, depth: 2, where: { id: { equals: Number(id) } } })
  const k = r.docs[0]
  if (!k) notFound()
  return (
    <ArticleView
      k={k}
      banner={
        <p className="note" role="status">
          <Icon name="warning" />
          <span>ตัวอย่างฉบับที่บันทึกล่าสุด สถานะ {STATUSES.find((s) => s.value === k.stage)?.label} <a href={`/admin/collections/knowledge/${k.id}`}>กลับไปแก้ไข</a></span>
        </p>
      }
    />
  )
}
