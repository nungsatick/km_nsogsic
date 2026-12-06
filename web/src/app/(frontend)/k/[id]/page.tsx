import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'
import { ArticleView } from '@/components/ArticleView'
import { KnowledgeCard } from '@/components/Card'
import { findKnowledge, getContext } from '@/lib/data'

type Props = { params: Promise<{ id: string }> }

const load = cache(async (id: string) => {
  const { payload, user } = await getContext()
  const r = await payload.find({
    collection: 'knowledge',
    user,
    overrideAccess: false,
    limit: 1,
    depth: 2,
    where: { and: [{ shortId: { equals: id } }, { _status: { equals: 'published' } }] },
  })
  return r.docs[0]
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const k = await load((await params).id)
  return k ? { title: k.title, description: k.summary } : { title: 'ไม่พบความรู้' }
}

export default async function Page({ params }: Props) {
  const k = await load((await params).id)
  if (!k) notFound()
  const cat = k.category && typeof k.category === 'object' ? k.category.id : null
  const related = cat ? await findKnowledge([{ category: { equals: cat } }, { id: { not_equals: k.id } }], 3) : null
  return (
    <ArticleView k={k}>
      <p className="small muted">ลิงก์ถาวร <code>{process.env.APP_URL}/k/{k.shortId}</code></p>
      {!!related?.docs.length && (
        <section>
          <h2>ความรู้ในหมวดเดียวกัน</h2>
          <div className="list">{related.docs.map((x) => <KnowledgeCard key={x.id} k={x} />)}</div>
        </section>
      )}
    </ArticleView>
  )
}
