import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'
import { ArticleView } from '@/components/ArticleView'
import { KnowledgeCard } from '@/components/Card'
import { Rating, ViewBeacon } from '@/components/Rating'
import { blueprintLink } from '@/lib/blueprint-reference'
import { findKnowledge, getContext } from '@/lib/data'
import { briefs, isInsider, myRating, summary } from '@/lib/stats'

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
  const { payload, user } = await getContext()
  const uid = user ? Number(user.id) : undefined
  const [related, sum, mine, referenceUrl] = await Promise.all([
    cat ? findKnowledge([{ category: { equals: cat } }, { id: { not_equals: k.id } }], 3) : null,
    summary(payload, k),
    uid != null ? myRating(payload, k, uid) : null,
    blueprintLink(payload, user, k),
  ])
  const cards = related?.docs.length ? await briefs(payload, related.docs.map((x) => x.id)) : null
  const mode = !user ? 'guest' : k.stage === 'archived' ? 'archived' : isInsider(uid, k) ? 'insider' : 'ok'
  return (
    <ArticleView k={k} views={{ views: sum.views, readers: sum.readers90 }} rating={sum} referenceUrl={referenceUrl}>
      <ViewBeacon id={k.shortId!} />
      <Rating id={k.shortId!} sum={sum} mode={mode} mine={mine && { stars: mine.stars, reason: mine.reason, note: mine.note, reused: mine.reused, reuseContext: mine.reuseContext, timeSavedHours: mine.timeSavedHours }} />
      <p className="small muted">ลิงก์ถาวร <code>{process.env.APP_URL}/k/{k.shortId}</code></p>
      {!!related?.docs.length && (
        <section>
          <h2>ความรู้ในหมวดเดียวกัน</h2>
          <div className="list">{related.docs.map((x) => <KnowledgeCard key={x.id} k={x} brief={cards?.get(x.id)} />)}</div>
        </section>
      )}
    </ArticleView>
  )
}
