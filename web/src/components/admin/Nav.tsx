import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'
import { OpenNav } from './OpenNav'
import { hasRole } from '@/access'
import { canWrite, getQueues } from '@/lib/queues'

type Props = { payload: Payload; user?: { name?: string; role?: string } | null }

/** ส่วนบนของเมนู: ผู้ใช้ ปุ่มเขียน และคิวงานที่ต้องทำ */
export async function NavTop({ payload, user }: Props) {
  const queues = await getQueues(payload, user)
  return (
    <div className="km-nav">
      <OpenNav />
      <Link href="/admin" prefetch={false} className="km-nav__brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={34} height={34} />
        <span><b>GSIC Knowledge Hub</b><small>ระบบจัดการความรู้</small></span>
      </Link>
      {canWrite(user) && (
        <Link href="/admin/collections/knowledge/create" prefetch={false} className="km-nav__new">+ เขียนความรู้ใหม่</Link>
      )}
      <Link href="/admin" prefetch={false} className="nav__link km-i-home">หน้าหลัก</Link>
      {hasRole(user, 'contributor', 'reviewer', 'km-team') && <Link href="/admin/stats" prefetch={false} className="nav__link km-i-stats">สถิติ</Link>}
      {user && <Link href="/me/tokens" prefetch={false} className="nav__link km-i-mcp">km-gsic-mcp</Link>}
      {hasRole(user, 'km-admin') && <Link href="/admin/trash" prefetch={false} className="nav__link km-i-trash">ถังขยะ</Link>}
      {queues.length > 0 && (
        <div className="km-nav__queues">
          <p className="km-nav__label">งานของฉัน</p>
          {queues.map((q) => (
            <a key={q.key} href={q.href} className={`nav__link km-i-${q.key}`} aria-label={`${q.label} ${q.count} เรื่อง`}>
              <span>{q.label}</span>
              {q.count > 0 && <span className={`km-count ${q.tone}`} aria-hidden="true">{q.count}</span>}
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

export const NavBottom = () => (
  <div className="km-nav">
    <Link href="/" prefetch={false} className="nav__link km-i-site">ดูหน้าเว็บ</Link>
  </div>
)
