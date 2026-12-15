'use client'
import { useAuth, useDocumentInfo } from '@payloadcms/ui'
import React, { useId, useState } from 'react'
import { Icon, type IconName } from './Icon'

type Action = { path: string; label: string; icon: IconName; validity?: string; description?: string; confirm?: string }
const GROUPS: { label: string; actions: Action[] }[] = [
  { label: 'ลิงก์เข้าบัญชี', actions: [
    { path: 'activate-link', label: 'ออกลิงก์เปิดใช้บัญชี', icon: 'link', validity: '72 ชม.' },
    {
      path: 'reset-link', label: 'ออกลิงก์ตั้งรหัสผ่านใหม่', icon: 'key',
      description: 'ลิงก์ใช้ได้ครั้งเดียวภายใน 24 ชม. หลังตั้งรหัสผ่านใหม่ยังใช้ 2FA เดิมได้',
    },
  ] },
  { label: 'ความปลอดภัยของบัญชี', actions: [
    { path: 'unlock', label: 'ปลดล็อกบัญชี', icon: 'unlock' },
    {
      path: 'reset-2fa', label: 'รีเซ็ต 2FA', icon: 'research-governance',
      description: 'เข้าสู่ระบบด้วยรหัสผ่านเดิม แล้วสแกน QR ใหม่เพื่อตั้งค่า 2FA',
      confirm: 'ผู้ใช้จะออกจากระบบและต้องสแกน QR ใหม่',
    },
    { path: 'logout-all', label: 'ออกจากระบบทุกอุปกรณ์', icon: 'logout', confirm: 'ผู้ใช้จะหลุดจากทุกเครื่องทันที' },
  ] },
]

export function UserActions() {
  const { id } = useDocumentInfo()
  const { user } = useAuth()
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  if (!id || (user as { role?: string } | null)?.role !== 'km-admin') return null

  const run = async (a: Action) => {
    if (a.confirm && pending !== a.path) {
      setPending(a.path)
      setMsg(`${a.confirm} กดอีกครั้งเพื่อยืนยัน`)
      return
    }
    setPending(null)
    setBusy(true)
    setLink(null)
    setMsg('')
    const res = await fetch(`/api/users/${id}/${a.path}`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) setMsg(data.error ?? data.errors?.[0]?.message ?? 'ทำรายการไม่สำเร็จ')
    else if (data.url) setLink(data)
    else setMsg(`${a.label}: เสร็จแล้ว`)
  }
  const copy = () =>
    navigator.clipboard.writeText(link!.url).then(
      () => setMsg('คัดลอกแล้ว'),
      () => setMsg('คัดลอกไม่ได้ เลือกข้อความในช่องแล้วกด Ctrl+C'),
    )

  return (
    <section className="km-account-actions" aria-labelledby={titleId}>
      <h2 id={titleId}>จัดการบัญชี</h2>
      {GROUPS.map(({ label, actions }) => (
        <div key={label} className="km-account-actions__group" role="group" aria-label={label}>
          {actions.map((a) => {
            const descriptionId = a.description ? `${titleId}-${a.path}` : undefined
            return (
              <React.Fragment key={a.path}>
                <button type="button" disabled={busy} className="km-account-actions__button" aria-describedby={descriptionId} data-sensitive={Boolean(a.confirm)} data-confirming={pending === a.path} onClick={() => run(a)}>
                  <span className="km-account-actions__icon"><Icon name={a.icon} size={18} /></span>
                  <span>{pending === a.path ? `ยืนยัน ${a.label}` : a.label}</span>
                  {a.validity && <small>{a.validity}</small>}
                </button>
                {a.description && <p id={descriptionId} className="km-account-actions__description">{a.description}</p>}
              </React.Fragment>
            )
          })}
        </div>
      ))}
      <div className="km-account-actions__status" role="status">{msg}</div>
      {link && (
        <div className="km-account-actions__link">
          <label htmlFor="km-link">ลิงก์ (แสดงครั้งเดียว ใช้ได้ครั้งเดียว)</label>
          <input id="km-link" readOnly value={link.url} onFocus={(e) => e.target.select()} />
          <button type="button" className="km-btn" onClick={copy}><Icon name="copy" size={16} />คัดลอกลิงก์</button>
          <small>หมดอายุ {new Date(link.expiresAt).toLocaleString('th-TH')} ส่งให้เจ้าตัวทางแชตส่วนตัวเท่านั้น</small>
        </div>
      )}
    </section>
  )
}
