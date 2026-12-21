'use client'
import { useRouter } from 'next/navigation'
import React, { useState, useTransition } from 'react'
import { formatRating, Stars } from './RatingStars'

export const STAR_TEXT = ['ใช้ไม่ได้ หรือข้อมูลผิด', 'ช่วยได้น้อย', 'พอใช้', 'ช่วยได้ดี', 'ช่วยได้มาก นำไปใช้ได้ทันที']
const REASONS: [string, string][] = [['outdated', 'ล้าสมัย'], ['wrong', 'ข้อมูลผิด'], ['incomplete', 'ไม่ครบ'], ['not_found', 'หาไม่เจอส่วนที่ต้องการ'], ['other', 'อื่น ๆ']]

export type Mine = { stars: number; reason?: string | null; note?: string | null; reused?: boolean | null; reuseContext?: string | null; timeSavedHours?: number | null } | null
type Sum = { ratings: number; avg: number | null; dist: number[]; edition: number; current: { ratings: number; avg: number | null }; reused: number; hoursSaved: number }
type Props = { id: string; sum: Sum; mine: Mine; mode: 'ok' | 'guest' | 'insider' | 'archived' }
const retryMessage = 'บันทึกคะแนนไม่สำเร็จ กรุณาลองอีกครั้ง'

export function Rating({ id, sum, mine, mode }: Props) {
  const router = useRouter()
  const [state, setState] = useState<{ ok?: boolean; error?: string }>({})
  const [busy, startTransition] = useTransition()
  const [stars, setStars] = useState(mine?.stars ?? 0)
  const [hover, setHover] = useState(0)
  const [reused, setReused] = useState(Boolean(mine?.reused))
  const shown = hover || stars
  const total = sum.dist.reduce((a, b) => a + b, 0)
  const path = `/k/${id}/rating`

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const hours = fields.get('timeSavedHours')
    setState({})
    startTransition(async () => {
      try {
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stars: Number(fields.get('stars')),
            reason: fields.get('reason'),
            note: fields.get('note'),
            reused: fields.get('reused') === 'on',
            reuseContext: fields.get('reuseContext'),
            timeSavedHours: hours ? Number(hours) : null,
          }),
        })
        const result = await res.json()
        if (!res.ok || result?.ok !== true) {
          setState({ error: result?.error ?? retryMessage })
          return
        }
        setState({ ok: true })
        router.refresh()
      } catch {
        setState({ error: retryMessage })
      }
    })
  }

  return (
    <section className="rating" aria-labelledby="rating-h">
      <h2 id="rating-h">คะแนนความรู้นี้</h2>
      <div className="rating-grid">
        <div className="rating-sum">
          {sum.avg != null ? (
            <>
              <p className="rating-big"><b>{formatRating(sum.avg)}</b><Stars value={sum.avg} size={22} /></p>
              <p className="small muted">จาก {sum.ratings.toLocaleString('th-TH')} คน{sum.edition > 1 && sum.current.avg != null ? ` · ฉบับปัจจุบัน ${formatRating(sum.current.avg)} ★ (${sum.current.ratings} คน)` : ''}</p>
              <ul className="rating-dist" aria-label="สัดส่วนคะแนน">
                {[5, 4, 3, 2, 1].map((s) => (
                  <li key={s}>
                    <span>{s} ★</span>
                    <i><b style={{ width: `${total ? (sum.dist[s - 1] / total) * 100 : 0}%` }} /></i>
                    <span className="num">{sum.dist[s - 1]}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <Stars value={null} size={22} />
              <p className="muted">{sum.ratings ? `ยังมีผู้ให้คะแนนไม่พอ (${sum.ratings} คน) แสดงค่าเฉลี่ยเมื่อครบ 3 คน` : 'ยังไม่มีใครให้คะแนน'}</p>
            </>
          )}
          {sum.reused > 0 && (
            <p className="small">นำไปใช้กับงานจริง {sum.reused.toLocaleString('th-TH')} คน{sum.hoursSaved > 0 ? ` · ประหยัดเวลารวม ${sum.hoursSaved.toLocaleString('th-TH', { maximumFractionDigits: 1 })} ชั่วโมง` : ''}</p>
          )}
        </div>

        {mode === 'guest' && <p className="rating-note"><a href="/auth/login">เข้าสู่ระบบ</a> เพื่อให้คะแนน</p>}
        {mode === 'insider' && <p className="rating-note muted">คุณเป็นผู้เขียนหรือผู้ตรวจของเรื่องนี้ จึงให้คะแนนไม่ได้</p>}
        {mode === 'archived' && <p className="rating-note muted">ความรู้นี้เลิกใช้แล้ว ปิดการให้คะแนน</p>}
        {mode === 'ok' && (
          <form action={path} method="post" onSubmit={submit} className="rating-form">
            <fieldset>
              <legend>{mine ? 'คะแนนของคุณ (แก้ได้)' : 'ความรู้นี้ช่วยคุณได้แค่ไหน'}</legend>
              <div className="star-pick" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <label key={s} className={s <= shown ? 'on' : ''} onMouseEnter={() => setHover(s)} title={STAR_TEXT[s - 1]}>
                    <input type="radio" name="stars" value={s} checked={stars === s} onChange={() => setStars(s)} required />
                    <span aria-hidden="true">★</span>
                    <span className="sr">{s} ดาว: {STAR_TEXT[s - 1]}</span>
                  </label>
                ))}
              </div>
              <p className="star-text" aria-live="polite">{shown ? `${shown} ดาว · ${STAR_TEXT[shown - 1]}` : 'เลือกจำนวนดาว'}</p>
            </fieldset>

            {stars > 0 && stars <= 2 && (
              <fieldset>
                <legend>ยังไม่ช่วยเพราะอะไร</legend>
                <div className="chips">
                  {REASONS.map(([v, t]) => (
                    <label key={v}><input type="radio" name="reason" value={v} defaultChecked={mine?.reason === v} required /> {t}</label>
                  ))}
                </div>
                <label className="field">บอกเพิ่ม (ไม่บังคับ)<textarea name="note" rows={2} maxLength={300} defaultValue={mine?.note ?? ''} placeholder="เช่น ขั้นตอนที่ 3 ใช้กับระบบรุ่นใหม่ไม่ได้" /></label>
              </fieldset>
            )}

            {stars >= 3 && (
              <fieldset className="rating-reuse">
                <label className="check"><input type="checkbox" name="reused" checked={reused} onChange={(e) => setReused(e.target.checked)} /> นำความรู้นี้ไปใช้แล้ว</label>
                {reused && (
                  <div className="reuse">
                    <label className="field">ใช้กับงานอะไร<input name="reuseContext" maxLength={200} defaultValue={mine?.reuseContext ?? ''} placeholder="เช่น ตั้งค่า DNS" /></label>
                    <label className="field">เวลาที่ประหยัด (ชม.)<input name="timeSavedHours" type="number" min={0} max={1000} step={0.5} inputMode="decimal" defaultValue={mine?.timeSavedHours ?? ''} /></label>
                  </div>
                )}
              </fieldset>
            )}

            <button className="button" disabled={busy || !stars}>{busy ? 'กำลังบันทึก' : mine ? 'แก้คะแนน' : 'ส่งคะแนน'}</button>
            {state.error && <p className="note" role="alert">{state.error}</p>}
            {state.ok && !busy && <p className="small" role="status">บันทึกคะแนนแล้ว ขอบคุณ</p>}
          </form>
        )}
      </div>
    </section>
  )
}

/** แจ้งเซิร์ฟเวอร์ว่ามีการเปิดอ่าน ครั้งเดียวต่อการโหลดหน้า */
export function ViewBeacon({ id }: { id: string }) {
  React.useEffect(() => {
    void fetch(`/k/${id}/view`, { method: 'POST', keepalive: true }).catch(() => {})
  }, [id])
  return null
}
