import Link from 'next/link'
import type { Payload, SanitizedPermissions } from 'payload'
import React from 'react'
import { OpenNav } from './OpenNav'
import { KnowledgeNav } from './KnowledgeNav'
import { canWrite } from '@/access'
import { getQueues } from '@/lib/queues'

type Props = { payload: Payload; permissions?: SanitizedPermissions; user?: { name?: string; role?: string } | null }

/** ส่วนบนของเมนู: ผู้ใช้ ปุ่มเขียน และคิวงานที่ต้องทำ */
export async function NavTop({ payload, permissions, user }: Props) {
  const showKnowledge = Boolean(permissions?.collections?.knowledge?.read)
  const queues = showKnowledge ? await getQueues(payload, user) : []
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
      {canWrite(user) && <Link href="/admin/stats" prefetch={false} className="nav__link km-i-stats">สถิติ</Link>}
      {user && <Link href="/me/tokens" prefetch={false} className="nav__link km-i-mcp">km-gsic-mcp</Link>}
      {canWrite(user) && <Link href="/admin/trash" prefetch={false} className="nav__link km-i-trash">ถังขยะ</Link>}
      {showKnowledge && <KnowledgeNav queues={queues} />}
    </div>
  )
}

export const NavBottom = () => (
  <div className="km-nav">
    <Link href="/" prefetch={false} className="nav__link km-i-site">ดูหน้าเว็บ</Link>
  </div>
)
