'use client'
import React from 'react'
import { thaiDay } from '@/lib/thaiDay'

type Point = { day: string; web: number; mcp: number }
const W = 720
const H = 200
const PAD = 6
const SERIES = [
  { key: 'web', label: 'เว็บ', cls: 's1' },
  { key: 'mcp', label: 'MCP', cls: 's2' },
] as const

const nice = (n: number) => {
  if (n <= 4) return 4
  const p = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= n) ?? n
}

/** ยอดอ่านรายวัน 2 เส้น (เว็บ / MCP) เส้นกากบาทและกล่องตัวเลขตามเมาส์หรือคีย์บอร์ด */
export function LineChart({ data }: { data: Point[] }) {
  const [at, setAt] = React.useState<number | null>(null)
  const max = nice(Math.max(1, ...data.flatMap((d) => [d.web, d.mcp])))
  const x = (i: number) => (data.length < 2 ? W / 2 : PAD + (i * (W - PAD * 2)) / (data.length - 1))
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2)
  const path = (k: 'web' | 'mcp') => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join('')
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))
    setAt(Math.max(0, Math.min(data.length - 1, i)))
  }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') setAt((a) => Math.min(data.length - 1, (a ?? -1) + 1))
    if (e.key === 'ArrowLeft') setAt((a) => Math.max(0, (a ?? data.length) - 1))
  }
  const p = at == null ? null : data[at]
  const mid = Math.floor((data.length - 1) / 2)
  return (
    <figure className="km-chart">
      <ul className="km-legend">
        {SERIES.map((s) => <li key={s.key}><i className={s.cls} />{s.label}</li>)}
      </ul>
      <div className="km-line">
        <div className="km-yaxis" aria-hidden="true"><span>{max.toLocaleString('th-TH')}</span><span>{(max / 2).toLocaleString('th-TH')}</span><span>0</span></div>
        <div
          className="km-plot"
          tabIndex={0}
          role="img"
          aria-label={`ยอดอ่านรายวัน ${data.length} วัน เว็บรวม ${data.reduce((a, d) => a + d.web, 0)} ครั้ง MCP รวม ${data.reduce((a, d) => a + d.mcp, 0)} ครั้ง ใช้ลูกศรซ้ายขวาดูรายวัน`}
          onPointerMove={pick}
          onPointerLeave={() => setAt(null)}
          onKeyDown={key}
          onBlur={() => setAt(null)}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {[0, 0.5, 1].map((f) => <line key={f} className="grid" x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} />)}
            {at != null && <line className="cross" x1={x(at)} x2={x(at)} y1={0} y2={H} />}
            {SERIES.map((s) => <path key={s.key} className={`ln ${s.cls}`} d={path(s.key)} />)}
          </svg>
          {p && at != null && (
            <>
              {SERIES.map((s) => <span key={s.key} className={`km-dot ${s.cls}`} style={{ left: `${(x(at) / W) * 100}%`, top: `${(y(p[s.key]) / H) * 100}%` }} />)}
              <div className={`km-tip${at > data.length / 2 ? ' left' : ''}`} style={{ left: `${(x(at) / W) * 100}%` }} role="status">
                <b>{thaiDay(p.day)}</b>
                {SERIES.map((s) => <span key={s.key}><i className={s.cls} />{s.label} <b>{p[s.key].toLocaleString('th-TH')}</b></span>)}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="km-xaxis" aria-hidden="true">
        <span>{data[0] && thaiDay(data[0].day)}</span>
        {data.length > 2 && <span>{thaiDay(data[mid].day)}</span>}
        <span>{data.length > 1 && thaiDay(data[data.length - 1].day)}</span>
      </div>
    </figure>
  )
}
