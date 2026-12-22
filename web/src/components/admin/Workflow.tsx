'use client'
import { useAuth, useDocumentInfo, useFormModified } from '@payloadcms/ui'
import React, { useEffect, useRef, useState } from 'react'
import { canTrashOwnDraft, isAdmin } from '@/access'
import { DraftTrashButton } from './DraftTrashButton'
import { contextOf, FLOW, HINTS, STEPS } from '@/lib/flow'
import { STATUSES } from '@/lib/options'

const PATH = ['draft', 'in_review', 'approved', 'published']
const label = (v: string) => STATUSES.find((s) => s.value === v)?.label ?? v

/** แทนช่องเลือกสถานะ: แสดงขั้นปัจจุบันและเฉพาะปุ่มที่ผู้ใช้คนนี้กดได้ (เซิร์ฟเวอร์ตรวจซ้ำเสมอ) */
export function Workflow() {
  const { id, savedDocumentData: doc, hasSavePermission } = useDocumentInfo()
  const { user } = useAuth()
  const modified = useFormModified()
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = String(doc?.stage ?? 'draft')
  const at = PATH.indexOf(stage === 'review_due' ? 'published' : stage)

  const ctx = contextOf(user, doc)
  const steps = id && hasSavePermission ? Object.entries(STEPS[stage] ?? {}).filter(([to]) => FLOW[stage]?.[to]?.(ctx)) : []

  const popup = ask ? STEPS[stage]?.[ask] : undefined
  const inPopup = Boolean(popup?.confirm && !popup.reason)
  useEffect(() => {
    const d = dialog.current
    if (inPopup && d && !d.open) d.showModal()
    if (!inPopup && d?.open) d.close()
  }, [inPopup])

  const go = async (to: string, hold: boolean) => {
    if (hold && ask !== to) return setAsk(to)
    setBusy(true)
    setError('')
    const res = await fetch(`/api/knowledge/${id}?depth=0`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: to, ...(STEPS[stage]?.[to]?.reason ? { reviewNote: reason } : {}) }),
    }).catch(() => null)
    if (res?.ok) return location.reload()
    const data = await res?.json().catch(() => null)
    setError(data?.errors?.[0]?.data?.errors?.[0]?.message ?? data?.errors?.[0]?.message ?? 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง')
    setBusy(false)
    setAsk(null)
  }

  return (
    <section className="km-flow" aria-label="ขั้นตอน">
      <ol>
        {PATH.map((s, i) => (
          <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{label(s)}</li>
        ))}
      </ol>
      {!PATH.includes(stage) && <span className={`km-stage ${stage}`}>{label(stage)}</span>}
      <p>{id ? HINTS[stage] : 'กรอกชื่อ สรุป ประเภท และหมวด แล้วกดบันทึกร่าง'}</p>
      {Boolean(doc?.reviewNote) && (
        <div className="km-flow__note" role="note">
          <b>ส่งกลับให้แก้ไข</b>
          <p>{String(doc?.reviewNote)}</p>
        </div>
      )}
      {stage === 'in_review' && ctx.isAuthor && !isAdmin(user) && <p>คุณเขียนเรื่องนี้ ต้องให้ผู้ตรวจคนอื่นรับรอง</p>}
      {ask && STEPS[stage]?.[ask]?.reason && (
        <label>
          เหตุผลที่ส่งกลับ
          <textarea rows={4} maxLength={1000} value={reason} autoFocus onChange={(e) => setReason(e.target.value)} placeholder="บอกให้ชัดว่าต้องแก้อะไร" />
        </label>
      )}
      {steps.filter(([to]) => !ask || inPopup || to === ask).map(([to, s]) => (
        <button key={to} type="button" disabled={busy || modified || Boolean(s.reason && ask === to && reason.trim().length < 5)} className={s.primary ? 'km-btn' : 'km-btn ghost'} onClick={() => go(to, Boolean(s.confirm || s.reason))}>
          {ask === to && !inPopup ? `ยืนยัน: ${s.label}` : s.label}
        </button>
      ))}
      {ask && !inPopup && <button type="button" className="km-btn ghost" onClick={() => setAsk(null)}>ยกเลิก</button>}
      <dialog ref={dialog} className="km-confirm" aria-labelledby="km-confirm-title" onClose={() => !busy && setAsk(null)}>
        <h2 id="km-confirm-title">{popup?.label}?</h2>
        <p>{popup?.confirm}</p>
        {error && <p role="alert" className="err">{error}</p>}
        <div>
          <button type="button" className="km-btn ghost" disabled={busy} onClick={() => setAsk(null)}>ยกเลิก</button>
          <button type="button" className="km-btn" disabled={busy} autoFocus onClick={() => ask && go(ask, false)}>{busy ? 'กำลังดำเนินการ…' : `ยืนยัน${popup?.label ?? ''}`}</button>
        </div>
      </dialog>
      {modified && steps.length > 0 && <p role="status">มีการแก้ไขที่ยังไม่บันทึก บันทึกร่างก่อนจึงไปขั้นต่อไปได้</p>}
      {id && !isAdmin(user) && canTrashOwnDraft(user, doc) && <DraftTrashButton id={id} disabled={busy || modified || Boolean(ask)} />}
      {id && !steps.length && <p className="dim">ขั้นต่อไปเป็นหน้าที่ของผู้อื่น</p>}
      {error && <p role="alert" className="err">{error}</p>}
      {id && <a href={`/preview/${id}`} target="_blank" rel="noopener">ดูตัวอย่างหน้าเว็บ{modified ? ' (ฉบับที่บันทึกล่าสุด)' : ''} ↗</a>}
      {Boolean(doc?.publishedAt && doc?.shortId) && stage !== 'archived' && <a href={`/k/${doc?.shortId}`} target="_blank" rel="noopener">ดูฉบับที่เผยแพร่ ↗</a>}
    </section>
  )
}

/** ปิดปุ่มเผยแพร่ของ Payload เพราะการเผยแพร่ต้องผ่านขั้นตอนข้างบน */
export const NoButton = () => null
