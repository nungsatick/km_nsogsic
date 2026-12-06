'use client'
import { useAuth, useDocumentInfo } from '@payloadcms/ui'
import React, { useState } from 'react'

const ACTIONS: { path: string; label: string; confirm?: string }[] = [
  { path: 'activate-link', label: 'ออกลิงก์ activate (72 ชม.)' },
  { path: 'reset-link', label: 'ออกลิงก์ตั้งรหัสผ่านใหม่ (24 ชม.)' },
  { path: 'reset-2fa', label: 'รีเซ็ต 2FA', confirm: 'ผู้ใช้จะออกจากระบบและต้องสแกน QR ใหม่' },
  { path: 'unlock', label: 'ปลดล็อกบัญชี' },
  { path: 'logout-all', label: 'ออกจากระบบทุกอุปกรณ์', confirm: 'ผู้ใช้จะหลุดจากทุกเครื่องทันที' },
]
const btn: React.CSSProperties = { minHeight: 40, padding: '0 12px', borderRadius: 6, border: '1px solid var(--theme-elevation-200)', background: 'var(--theme-elevation-50)', color: 'inherit', cursor: 'pointer', textAlign: 'left' }

export function UserActions() {
  const { id } = useDocumentInfo()
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  if (!id || (user as { role?: string } | null)?.role !== 'km-admin') return null

  const run = async (a: (typeof ACTIONS)[number]) => {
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
    <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
      <strong>จัดการบัญชี</strong>
      {ACTIONS.map((a) => (
        <button key={a.path} type="button" disabled={busy} style={btn} onClick={() => run(a)}>
          {pending === a.path ? `ยืนยัน: ${a.label}` : a.label}
        </button>
      ))}
      {link && (
        <div style={{ display: 'grid', gap: 6, padding: 12, border: '1px solid var(--theme-elevation-300)', borderRadius: 6 }}>
          <label htmlFor="km-link">ลิงก์ (แสดงครั้งเดียว ใช้ได้ครั้งเดียว)</label>
          <input id="km-link" readOnly value={link.url} onFocus={(e) => e.target.select()} style={{ width: '100%', padding: 8 }} />
          <button type="button" style={btn} onClick={copy}>คัดลอกลิงก์</button>
          <small>หมดอายุ {new Date(link.expiresAt).toLocaleString('th-TH')} ส่งให้เจ้าตัวทางแชตส่วนตัวเท่านั้น</small>
        </div>
      )}
      <div role="status">{msg}</div>
    </div>
  )
}
