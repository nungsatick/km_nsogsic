import React from 'react'
import type { Brief } from '@/lib/stats'

const STAR = 'M12 2.5 14.9 8.7l6.8.9-5 4.8 1.2 6.8L12 18l-5.9 3.2 1.2-6.8-5-4.8 6.8-.9z'

export const formatRating = (value: number) => value.toLocaleString('th-TH', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function Stars({ value, size = 16 }: { value: number | null; size?: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((index) => {
        const fill = Math.min(1, Math.max(0, (value ?? 0) - index))
        return (
          <svg key={index} viewBox="0 0 24 24" width={size} height={size}>
            <path className="stars-outline" d={STAR} />
            {fill > 0 && <path className="stars-on" d={STAR} style={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` }} />}
          </svg>
        )
      })}
    </span>
  )
}

export function RatingPreview({ rating }: { rating?: Pick<Brief, 'avg' | 'ratings'> }) {
  const avg = rating?.avg ?? null
  const count = rating?.ratings ?? 0
  return (
    <span className="rating-preview">
      <Stars value={avg} />
      {avg == null ? (
        <span>{count ? 'คะแนนยังไม่พอ' : 'ยังไม่มีคะแนน'}</span>
      ) : (
        <span><span className="sr">คะแนนเฉลี่ย </span><b>{formatRating(avg)}</b> / 5 · {count.toLocaleString('th-TH')} คะแนน</span>
      )}
    </span>
  )
}
