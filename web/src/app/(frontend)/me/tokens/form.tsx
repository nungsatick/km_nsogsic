'use client'
import React, { useActionState, useState } from 'react'
import { create, type State } from './actions'

export function TokenForm({ days, continuous, draft }: { days: number[]; continuous: string; draft: boolean }) {
  const [state, act, busy] = useActionState<State, FormData>(create, {})
  const [msg, setMsg] = useState('')
  const copy = () =>
    navigator.clipboard.writeText(state.token!).then(
      () => setMsg('คัดลอกแล้ว'),
      () => setMsg('คัดลอกไม่ได้ เลือกข้อความในช่องแล้วกด Ctrl+C'),
    )
  return (
    <>
      <form action={act} className="form" onSubmit={() => setMsg('')}>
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
