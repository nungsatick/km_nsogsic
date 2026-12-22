'use client'

import { useState } from 'react'

export function DraftTrashButton({ id, restore = false, disabled = false }: { id: number | string; restore?: boolean; disabled?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const label = restore ? 'กู้คืนร่าง' : 'ย้ายลงถังขยะ'

  async function submit() {
    if (!restore && !window.confirm('ย้ายร่างนี้ลงถังขยะหรือไม่? คุณสามารถกู้คืนได้จากเมนูถังขยะ')) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/knowledge/${id}?depth=0${restore ? '&trash=true' : ''}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deletedAt: restore ? null : new Date().toISOString() }),
      })
      if (res.ok) {
        window.location.assign(restore ? `/admin/collections/knowledge/${id}` : '/admin/trash')
        return
      }
      const result = await res.json().catch(() => null)
      setError(result?.errors?.[0]?.message ?? 'ทำรายการไม่สำเร็จ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง')
    } catch {
      setError('ติดต่อระบบไม่ได้ กรุณาลองอีกครั้ง')
    }
    setBusy(false)
  }

  return (
    <div>
      <button type="button" className="km-btn ghost" disabled={busy || disabled} onClick={submit}>{busy ? 'กำลังดำเนินการ…' : label}</button>
      {error && <p role="alert" className="err">{error}</p>}
    </div>
  )
}
