import Link from 'next/link'
import React from 'react'
import type { Knowledge, Media, User } from '@/payload-types'
import { levelLabel, thaiDate, typeLabel, unitOf } from '@/lib/knowledge-display'
import type { Brief } from '@/lib/stats'
import { Icon } from './Icon'
import { RatingPreview } from './RatingStars'
import { RichBody } from './RichBody'

/** เนื้อหาความรู้ ใช้ร่วมกันระหว่างหน้าเผยแพร่และหน้าตัวอย่าง */
export type ArticleKnowledge = Pick<Knowledge, 'title' | 'summary' | 'accessLevel' | 'stage' | 'ownerUnit' | 'updatedAt' | 'reviewDue' | 'body' | 'datasets'>
  & Partial<Pick<Knowledge, 'type' | 'category'>>
  & { owner?: Pick<User, 'name'> | number | null; attachments?: (number | Pick<Media, 'id' | 'url' | 'alt' | 'filename'>)[] | null }

type Views = { views: number; readers: number }
const n = (x: number) => x.toLocaleString('th-TH')

export function ArticleView({ k, banner, views, rating, referenceUrl, children }: { k: ArticleKnowledge; banner?: React.ReactNode; views?: Views; rating?: Pick<Brief, 'avg' | 'ratings'>; referenceUrl?: string; children?: React.ReactNode }) {
  const cat = k.category && typeof k.category === 'object' ? k.category : null
  const owner = k.owner && typeof k.owner === 'object' ? k.owner.name : ''
  const meta = [
    unitOf(k),
    owner && `เจ้าของ ${owner}`,
    `ปรับปรุง ${thaiDate(k.updatedAt)}`,
    k.reviewDue && `ทบทวนครั้งถัดไป ${thaiDate(k.reviewDue)}`,
    views && `อ่าน ${n(views.views)} ครั้ง`,
    views && views.readers > 0 && `ผู้อ่าน ${n(views.readers)} คนใน 90 วัน`,
  ]
  return (
    <main className="article">
      {banner}
      <nav aria-label="เส้นทาง" className="small muted">
        <Link href="/">หน้าแรก</Link>
        {cat && <> › <Link href={`/search?category=${cat.id}`}>{cat.name}</Link></>}
      </nav>
      {k.type && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cover" src={`/images/covers/cover-${k.type}.webp`} alt="" width={1200} height={900} />
      )}
      <p className="pills">
        {k.type && <span className="pill type">{typeLabel(k.type)}</span>}
        <span className="pill">{levelLabel(k.accessLevel)}</span>
      </p>
      <h1>{k.title}</h1>
      <p className="small muted">{meta.filter(Boolean).join(' · ')}</p>
      {rating && <RatingPreview rating={rating} />}
      {(k.stage === 'archived' || k.stage === 'review_due') && (
        <p className="note">
          <Icon name="warning" />
          {k.stage === 'archived' ? 'ความรู้นี้เลิกใช้แล้ว' : 'ความรู้นี้ถึงรอบทบทวน อาจไม่เป็นปัจจุบัน'}
        </p>
      )}
      <div className="summary"><b>สรุปสั้น</b><p>{k.summary}</p></div>
      {k.body && <RichBody data={k.body} />}
      {!!k.datasets?.length && (
        <section>
          <h2>ชุดข้อมูลที่เกี่ยวข้อง</h2>
          <ul>{k.datasets.map((d) => <li key={d.id}>{d.title} <code>{d.ref}</code></li>)}</ul>
        </section>
      )}
      {(referenceUrl || !!k.attachments?.length) && (
        <section>
          <h2>ไฟล์แนบ</h2>
          <ul className="files">
            {referenceUrl && <li><a href={referenceUrl}><Icon name="file" />เปิดพิมพ์เขียวฉบับเต็ม (HTML)</a></li>}
            {k.attachments?.map(
              (f) => typeof f === 'object' && f.url && (
                <li key={f.id}><a href={f.url}><Icon name="file" />{f.alt || f.filename}</a></li>
              ),
            )}
          </ul>
        </section>
      )}
      {children}
    </main>
  )
}
