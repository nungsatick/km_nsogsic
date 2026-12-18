'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState } from 'react'

type Preview = { count: number; snapshot: string }
type Result = { deleted: number; skipped: number; failed: number }
const api = '/api/media/unreferenced/cleanup'

async function cleanup<T>(body?: Preview): Promise<T> {
  const response = await fetch(api, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshot: body.snapshot }),
  } : { cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'จัดการไฟล์ไม่ได้ ลองใหม่อีกครั้ง')
  return data
}

export function MediaCleanup() {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const router = useRouter()

  const open = async () => {
    setPreview(null)
    setError('')
    setResult(null)
    setBusy(true)
    dialog.current?.showModal()
    try {
      setPreview(await cleanup<Preview>())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดรายการไฟล์ไม่ได้')
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    if (!preview?.count || busy) return
    setBusy(true)
    setError('')
    try {
      setResult(await cleanup<Result>(preview))
      dialog.current?.close()
      router.refresh()
    } catch (e) {
      setPreview(null)
      setError(e instanceof Error ? e.message : 'ลบไฟล์ไม่ได้')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="km-btn ghost" disabled={busy} onClick={open}>ย้ายลงถังขยะทั้งหมด</button>
      {result && <p role="status">ย้ายลงถังขยะแล้ว {result.deleted} ไฟล์{result.skipped ? ` · ข้าม ${result.skipped} ไฟล์` : ''}{result.failed ? ` · ย้ายไม่สำเร็จ ${result.failed} ไฟล์` : ''}</p>}
      <dialog ref={dialog} className="km-confirm" aria-labelledby={heading} onCancel={(e) => { if (busy) e.preventDefault() }}>
        <h2 id={heading}>ย้ายไฟล์ที่ไม่มีเรื่องอ้างอิงลงถังขยะ</h2>
        {error && <p className="err" role="alert">{error}</p>}
        {preview
          ? <p>{preview.count ? `พบ ${preview.count.toLocaleString('th-TH')} ไฟล์ สามารถกู้คืนได้จากถังขยะ` : 'ไม่มีไฟล์ที่ไม่มีเรื่องอ้างอิงให้ย้าย'}</p>
          : busy && <p role="status">กำลังตรวจรายการไฟล์…</p>}
        <div>
          <button type="button" className="km-btn ghost" disabled={busy} onClick={() => dialog.current?.close()}>ยกเลิก</button>
          {preview && preview.count > 0 && (
            <button type="button" className="km-btn" disabled={busy} onClick={confirm}>{busy ? 'กำลังย้าย…' : 'ยืนยันย้ายลงถังขยะ'}</button>
          )}
        </div>
      </dialog>
    </>
  )
}
