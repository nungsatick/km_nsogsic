import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'
import { hasRole } from '@/access'
import { typeLabel } from '@/components/Card'
import { STATUSES } from '@/lib/options'
import { canWrite, getQueues, stageHref } from '@/lib/queues'
import { StageBadge } from './Stage'

const MENUS: { slug: 'knowledge' | 'source_refs' | 'media' | 'categories' | 'units' | 'templates' | 'synonyms' | 'users' | 'invites' | 'audit_logs'; label: string; hint: string; roles: string[]; edit: string[] }[] = [
  { slug: 'knowledge', label: 'ความรู้', hint: 'ทุกเรื่องที่คุณอ่านได้', roles: ['contributor', 'reviewer', 'km-team', 'km-admin'], edit: ['contributor', 'reviewer', 'km-team'] },
  { slug: 'source_refs', label: 'แหล่งที่มา', hint: 'เคสและเอกสารที่นำเข้าแล้ว', roles: ['contributor', 'reviewer', 'km-team', 'km-admin'], edit: [] },
  { slug: 'media', label: 'ไฟล์', hint: 'ภาพ เอกสาร วิดีโอ', roles: ['contributor', 'reviewer', 'km-team', 'km-admin'], edit: ['contributor', 'reviewer', 'km-team'] },
  { slug: 'categories', label: 'หมวดความรู้', hint: 'หมวดและกลุ่มงานเจ้าของ', roles: ['km-team', 'km-admin'], edit: ['km-team'] },
  { slug: 'units', label: 'กลุ่มงาน', hint: 'รายชื่อกลุ่มงาน', roles: ['km-team', 'km-admin'], edit: ['km-team'] },
  { slug: 'templates', label: 'แม่แบบ', hint: 'โครงเริ่มต้นตามประเภท', roles: ['km-team', 'km-admin'], edit: ['km-team'] },
  { slug: 'synonyms', label: 'คำพ้อง', hint: 'คำที่ค้นแทนกันได้', roles: ['km-team', 'km-admin'], edit: ['km-team'] },
  { slug: 'users', label: 'ผู้ใช้', hint: 'บัญชี บทบาท และลิงก์', roles: ['km-admin'], edit: ['km-admin'] },
  { slug: 'invites', label: 'ประวัติลิงก์ activate', hint: 'ลิงก์ที่ออกและผล', roles: ['km-admin'], edit: [] },
  { slug: 'audit_logs', label: 'บันทึกการใช้งาน', hint: 'ใครทำอะไร เมื่อไร', roles: ['km-admin'], edit: [] },
]

type Props = { payload: Payload; user?: { id: number; name?: string; role?: string } | null }

export async function Dashboard({ payload, user }: Props) {
  const access = { user: user as never, overrideAccess: false as const }
  const admin = hasRole(user, 'km-admin')
  const menus = MENUS.filter((m) => hasRole(user, ...m.roles))
  const [queues, sizes, recent, stages, accounts, waiting] = await Promise.all([
    getQueues(payload, user),
    Promise.all(menus.map((m) => payload.count({ collection: m.slug, ...access }).then((r) => r.totalDocs))),
    payload.find({ collection: 'knowledge', draft: true, ...access, limit: 8, depth: 0, sort: '-updatedAt', select: { title: true, stage: true, type: true, updatedAt: true } }),
    Promise.all(
      STATUSES.map(async (s) => ({
        ...s,
        n: (await payload.find({ collection: 'knowledge', draft: true, ...access, limit: 1, depth: 0, where: { stage: { equals: s.value } }, select: { stage: true } })).totalDocs,
      })),
    ),
    admin ? payload.count({ collection: 'users', ...access, where: { active: { equals: true } } }) : null,
    admin ? payload.count({ collection: 'users', ...access, where: { and: [{ active: { equals: true } }, { activatedAt: { exists: false } }] } }) : null,
  ])
  const total = stages.reduce((n, x) => n + x.n, 0)
  const todo = queues.filter((q) => q.tone === 'todo').reduce((n, q) => n + q.count, 0)
  return (
    <Gutter className="km-dash">
      <header className="km-hello">
        <div>
          <p>{new Date().toLocaleDateString('th-TH', { dateStyle: 'full', timeZone: 'Asia/Bangkok' })}</p>
          <h1>สวัสดี {user?.name}</h1>
          <p>{queues.length ? (todo ? <>มีงานรอคุณ <b>{todo}</b> รายการ</> : 'ไม่มีงานค้าง') : 'ภาพรวมของระบบ'}</p>
        </div>
        {canWrite(user) && <Link href="/admin/collections/knowledge/create" prefetch={false} className="km-btn light">+ เขียนความรู้ใหม่</Link>}
      </header>

      {queues.length > 0 && (
        <section>
          <h2>งานของฉัน</h2>
          <ul className="km-cards">
            {queues.map((q) => (
              <li key={q.key}>
                <a href={q.href} className={`km-card ${q.count && q.tone === 'todo' ? 'hot' : ''}`}>
                  <span className={`km-card__icon km-i-${q.key}`} aria-hidden="true" />
                  <b>{q.count}</b>
                  <strong>{q.label}</strong>
                  <span>{q.hint}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="km-cols">
        <section>
          <h2>ความเคลื่อนไหวล่าสุด</h2>
          {recent.docs.length ? (
            <ul className="km-recent">
              {recent.docs.map((k) => (
                <li key={k.id}>
                  <Link href={`/admin/collections/knowledge/${k.id}`} prefetch={false}>
                    <span><strong>{k.title}</strong><small>{typeLabel(k.type)} · {new Date(k.updatedAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })}</small></span>
                    <StageBadge value={k.stage} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="km-empty">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/empty/empty-tasks.png" alt="" width={140} height={140} />
              <p>ยังไม่มีความรู้{canWrite(user) && ' เริ่มเขียนเรื่องแรกได้เลย'}</p>
            </div>
          )}
        </section>
        <div>
          <section>
            <h2>ความรู้ตามสถานะ</h2>
            <ul className="km-stages">
              {stages.map((s) => (
                <li key={s.value}>
                  <a href={stageHref(s.value)}>
                    <StageBadge value={s.value} /><b>{s.n}</b>
                    <i className={`km-bar ${s.value}`} aria-hidden="true"><span style={{ width: `${total ? (s.n / total) * 100 : 0}%` }} /></i>
                  </a>
                </li>
              ))}
            </ul>
          </section>
          {admin && (
            <section>
              <h2>บัญชีผู้ใช้</h2>
              <ul className="km-stages">
                <li><Link prefetch={false} href="/admin/collections/users?where[or][0][and][0][active][equals]=true">บัญชีที่ใช้งาน<b>{accounts?.totalDocs}</b></Link></li>
                <li><Link prefetch={false} href="/admin/collections/users?where[or][0][and][0][active][equals]=true&where[or][0][and][1][activatedAt][exists]=false">ยังไม่เปิดใช้บัญชี<b>{waiting?.totalDocs}</b></Link></li>
                <li><Link href="/admin/collections/users/create" prefetch={false} className="more">+ เพิ่มผู้ใช้</Link></li>
              </ul>
            </section>
          )}
        </div>
      </div>

      <section>
        <h2>เมนูทั้งหมด</h2>
        <ul className="km-tiles">
          {menus.map((m, i) => (
            <li key={m.slug}>
              <Link href={`/admin/collections/${m.slug}`} prefetch={false}>
                <span className={`km-card__icon km-m-${m.slug}`} aria-hidden="true" />
                <span><strong>{m.label}</strong><small>{m.hint}{!hasRole(user, ...m.edit) && ' · ดูอย่างเดียว'}</small></span>
                <b>{sizes[i]}</b>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Gutter>
  )
}
