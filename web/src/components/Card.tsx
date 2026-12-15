import Link from 'next/link'
import React from 'react'
import { levelLabel, thaiDate, typeLabel, unitOf } from '@/lib/knowledge-display'
import { snippet } from '@/lib/search'
import type { Brief } from '@/lib/stats'
import type { Knowledge } from '@/payload-types'

export { levelLabel, thaiDate, typeLabel, unitOf } from '@/lib/knowledge-display'

/** ข้อความ "★ 4.6 (23) · อ่าน 1,240" สำหรับการ์ดในรายการ */
export const briefText = (b?: Brief): (string | false)[] =>
  !b ? [] : [b.avg != null && `★ ${b.avg.toFixed(1)} (${b.ratings.toLocaleString('th-TH')})`, b.views > 0 && `อ่าน ${b.views.toLocaleString('th-TH')}`]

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
        <p className="small muted">{[unitOf(k), `ปรับปรุง ${thaiDate(k.updatedAt)}`, ...briefText(brief)].filter(Boolean).join(' · ')}</p>
      </div>
    </article>
  )
}
