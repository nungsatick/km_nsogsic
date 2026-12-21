'use client'
import { useRouter } from 'next/navigation'
import React, { useState, useTransition } from 'react'

const tokenPath = '/api/km/tokens'
const retry = 'ระบบขัดข้อง ลองใหม่อีกครั้ง'

export function TokenForm({ days, continuous, draft }: { days: number[]; continuous: string; draft: boolean }) {
  const router = useRouter()
  const [state, setState] = useState<{ token?: string; error?: string }>({})
  const [busy, startTransition] = useTransition()
  const [msg, setMsg] = useState('')

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const duration = fields.get('days')
    setMsg('')
    setState({})
    startTransition(async () => {
      try {
        const res = await fetch(tokenPath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fields.get('name'),
            days: duration === continuous ? continuous : Number(duration),
            scope: fields.get('scope') ?? 'read',
          }),
        })
        const result = await res.json()
        if (!res.ok) {
          setState({ error: result.error ?? retry })
          return
        }
        form.reset()
        setState({ token: result.token })
        router.refresh()
      } catch {
        setState({ error: retry })
      }
    })
  }

  const copy = () =>
    navigator.clipboard.writeText(state.token!).then(
      () => setMsg('คัดลอกแล้ว'),
      () => setMsg('คัดลอกไม่ได้ เลือกข้อความในช่องแล้วกด Ctrl+C'),
    )
  return (
    <>
      <form className="form" onSubmit={submit}>
        <label htmlFor="t-name">ชื่อโทเคน</label>
        <input id="t-name" name="name" required maxLength={60} placeholder="เช่น Claude เครื่องที่ทำงาน" autoComplete="off" />
        <label htmlFor="t-days">อายุ</label>
        <select id="t-days" name="days" defaultValue={days.at(-1)}>
          {days.map((d) => <option key={d} value={d}>{d} วัน</option>)}
          <option value={continuous}>ใช้งานต่อเนื่อง (ไม่มีวันหมดอายุ)</option>
        </select>
        {draft && (
          <>
            <label htmlFor="t-scope">ขอบเขต</label>
            <select id="t-scope" name="scope" defaultValue="read">
              <option value="read">อ่านอย่างเดียว</option>
              <option value="draft">อ่าน และสร้างหรือต่อเติมร่าง</option>
            </select>
          </>
        )}
        <button className="button" disabled={busy}>{busy ? 'กำลังออกโทเคน' : 'ออกโทเคน'}</button>
      </form>
      {state.error && <p className="note" role="alert">{state.error}</p>}
      {state.token && (
        <div className="token-new" role="status">
          <label htmlFor="t-value"><strong>โทเคนใหม่ (แสดงครั้งเดียว)</strong></label>
          <input id="t-value" readOnly value={state.token} onFocus={(e) => e.target.select()} />
          <button type="button" className="button ghost" onClick={copy}>คัดลอก</button>
          <p className="small muted">เก็บเป็นความลับ ห้ามส่งให้ผู้อื่นหรือวางในแชต ใช้กับคำสั่ง km-gsic-mcp login บนเครื่องของคุณ {msg}</p>
        </div>
      )}
    </>
  )
}

export function RevokeTokenButton({ id, name }: { id: number; name: string }) {
  const router = useRouter()
  const [busy, startTransition] = useTransition()
  const [error, setError] = useState('')

  function revoke() {
    setError('')
    startTransition(async () => {
      try {
        const res = await fetch(`${tokenPath}/${id}`, { method: 'DELETE' })
        if (!res.ok) {
          const result = await res.json()
          setError(result.error ?? retry)
          return
        }
        router.refresh()
      } catch {
        setError(retry)
      }
    })
  }

  return (
    <div>
      <button type="button" className="button ghost" disabled={busy} aria-label={`เพิกถอน ${name}`} onClick={revoke}>
        {busy ? 'กำลังเพิกถอน' : 'เพิกถอน'}
      </button>
      {error && <p className="small" role="alert">{error}</p>}
    </div>
  )
}
