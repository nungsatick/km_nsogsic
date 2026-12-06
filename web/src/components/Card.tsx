import Link from 'next/link'
import React from 'react'
import { ACCESS_LEVELS, TYPES } from '@/lib/options'
import { snippet } from '@/lib/search'
import type { Knowledge } from '@/payload-types'

const label = (list: { label: string; value: string }[], v?: string | null) => list.find((x) => x.value === v)?.label ?? ''
export const typeLabel = (v?: string | null) => label(TYPES, v)
export const levelLabel = (v?: string | null) => label(ACCESS_LEVELS, v)
export const thaiDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }) : '')
export const unitOf = (k: Knowledge) => (k.ownerUnit && typeof k.ownerUnit === 'object' ? k.ownerUnit.abbr : '')

export function KnowledgeCard({ k, q = '' }: { k: Knowledge; q?: string }) {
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
        <p className="small muted">{[unitOf(k), `ปรับปรุง ${thaiDate(k.updatedAt)}`].filter(Boolean).join(' · ')}</p>
      </div>
    </article>
  )
}
