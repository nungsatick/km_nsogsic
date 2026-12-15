import Link from 'next/link'
import React from 'react'
import { levelLabel, thaiDate, typeLabel, unitOf } from '@/lib/knowledge-display'
import { snippet } from '@/lib/search'
import type { Brief } from '@/lib/stats'
import type { Knowledge } from '@/payload-types'
import { RatingPreview } from './RatingStars'

export { levelLabel, thaiDate, typeLabel, unitOf } from '@/lib/knowledge-display'

export function KnowledgeMeta({ k, brief }: { k: Knowledge; brief?: Brief }) {
  const meta = [unitOf(k), `ปรับปรุง ${thaiDate(k.updatedAt)}`, brief && brief.views > 0 && `อ่าน ${brief.views.toLocaleString('th-TH')}`]
  return (
    <span className="knowledge-meta">
      <RatingPreview rating={brief} />
      <small>{meta.filter(Boolean).join(' · ')}</small>
    </span>
  )
}

export function KnowledgeCard({ k, q = '', brief }: { k: Knowledge; q?: string; brief?: Brief }) {
  return (
    <article className="item">
      <picture>
        <source media="(max-width: 720px)" srcSet={`/images/covers/square/cover-${k.type}.webp`} />
        <img src={`/images/covers/cover-${k.type}.webp`} alt="" width={160} height={120} loading="lazy" />
      </picture>
      <div>
        <p className="pills">
          <span className="pill type">{typeLabel(k.type)}</span>
          <span className="pill">{levelLabel(k.accessLevel)}</span>
          {k.stage === 'review_due' && <span className="pill warn">ถึงรอบทบทวน</span>}
        </p>
        <h3><Link href={`/k/${k.shortId}`}>{k.title}</Link></h3>
        <p className="muted">{q ? snippet(k, q).map(([t, hit], i) => (hit ? <mark key={i}>{t}</mark> : t)) : k.summary}</p>
        <KnowledgeMeta k={k} brief={brief} />
      </div>
    </article>
  )
}
