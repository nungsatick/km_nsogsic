import Link from 'next/link'
import { redirect } from 'next/navigation'
import React from 'react'
import { canDraft, CONTINUOUS, DAYS, listTokens } from '@/lib/apiTokens'
import { getContext } from '@/lib/data'
import { revoke } from './actions'
import { TokenForm } from './form'
import { McpSetupGuide } from './setup-guide'

export const metadata = { title: 'โทเคน MCP' }
const date = (d: string) => new Date(d).toLocaleDateString('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' })

export default async function Tokens() {
  const { payload, user } = await getContext()
  if (!user) redirect('/auth/login?next=/me/tokens')
  const tokens = await listTokens(payload, await payload.findByID({ collection: 'users', id: user.id, depth: 0 }))
  return (
    <main className="narrow tokens">
      <p><Link href="/me">← โปรไฟล์</Link></p>
      <h1>โทเคน MCP</h1>
      <p className="muted">ใช้ให้ Claude Desktop, Codex หรือแอปที่รองรับ MCP ค้นและอ่านความรู้แทนคุณ โทเคนทำได้ไม่เกินสิทธิ์ของคุณ และเผยแพร่แทนคุณไม่ได้</p>
      <p><a href="#mcp-setup">วิธีเชื่อมต่อ Claude Desktop, Codex และ Antigravity</a></p>
      <TokenForm days={DAYS} continuous={CONTINUOUS} draft={canDraft(user)} />
      <h2>โทเคนที่ใช้งานอยู่</h2>
      {tokens.length ? (
        <ul className="token-list">
          {tokens.map((t) => (
            <li key={t.id}>
              <div>
                <strong>{t.name}</strong>
                <p className="small muted">{t.scope === 'draft' ? 'อ่านและเขียนร่าง' : 'อ่านอย่างเดียว'} · {t.expiresAt ? `หมดอายุ ${date(t.expiresAt)}` : 'ใช้งานต่อเนื่อง (ไม่มีวันหมดอายุ)'} · {t.lastUsedAt ? `ใช้ล่าสุด ${date(t.lastUsedAt)}` : 'ยังไม่เคยใช้'}</p>
              </div>
              <form action={revoke}>
                <input type="hidden" name="id" value={t.id} />
                <button className="button ghost" aria-label={`เพิกถอน ${t.name}`}>เพิกถอน</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">ยังไม่มีโทเคน</p>
      )}
      <p className="small muted">เพิกถอนแล้วใช้ไม่ได้ทันที การตั้งรหัสผ่านใหม่ รีเซ็ต 2FA หรือออกจากระบบทุกอุปกรณ์ จะยกเลิกโทเคนทั้งหมดด้วย</p>
      <McpSetupGuide />
    </main>
  )
}
