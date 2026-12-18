'use client'
import { useAuth, useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'
import React, { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { type Cond, type Filter, FILTERS, readWhere, replaceFieldConditions, toWhere } from '@/lib/filters'
import { MediaCleanup } from './MediaCleanup'

type Option = { label: string; value: string; child?: boolean }
const TZ = 'Asia/Bangkok'
const ymd = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: TZ })
const day = (n: number) => ymd(new Date(Date.now() + n * 86_400_000))
const iso = (d: string, end = false) => new Date(`${d}T${end ? '23:59:59.999' : '00:00:00'}+07:00`).toISOString()
/** วันที่ล้วนจากลิงก์ของคิวใช้ได้ทันที เวลาเต็มแปลงเป็นวันที่ไทย */
const toDay = (v = '') => (/^\d{4}-\d\d-\d\d$/.test(v) || !v || isNaN(Date.parse(v)) ? v.slice(0, 10) : ymd(new Date(v)))
const thai = (d: string) => new Date(`${d}T12:00:00+07:00`).toLocaleDateString('th-TH', { dateStyle: 'medium', timeZone: TZ })

type Row = { id: number; name?: string; abbr?: string; username?: string; parent?: number | null }
const URLS = {
  units: '/api/units?limit=200&depth=0&sort=order&select[name]=true&select[abbr]=true',
  categories: '/api/categories?limit=500&depth=0&sort=order&select[name]=true&select[parent]=true',
  users: '/api/users?limit=2000&depth=0&sort=name&select[name]=true&select[username]=true',
}
const cache = new Map<string, Promise<Row[]>>()
const load = (to: keyof typeof URLS) => {
  const old = cache.get(to)
  if (old) return old
  const p = fetch(URLS[to]).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((r) => r.docs as Row[])
  cache.set(to, p)
  p.catch(() => cache.delete(to))
  setTimeout(() => cache.delete(to), 60_000)
  return p
}
const toOptions = (to: keyof typeof URLS, rows: Row[], me?: number): Option[] => {
  if (to === 'categories') {
    const opt = (r: Row, child = false) => ({ value: String(r.id), label: r.name ?? '', child })
    const tops = rows.filter((r) => !r.parent || !rows.some((x) => x.id === r.parent))
    return tops.flatMap((t) => [opt(t), ...rows.filter((r) => r.parent === t.id && r !== t).map((r) => opt(r, true))])
  }
  const out = rows.map((r) => ({ value: String(r.id), label: to === 'units' ? `${r.abbr} · ${r.name}` : `${r.name}${r.id === me ? ' (ฉัน)' : ''}${r.username ? ` · ${r.username}` : ''}` }))
  return me ? out.sort((a, b) => Number(b.value === String(me)) - Number(a.value === String(me))) : out
}

/** ปุ่ม dropdown ปิดเมื่อคลิกนอกกล่อง ย้ายโฟกัสออก หรือกด Esc */
function Drop({ field, label, count, showCount = true, children, onOpen, onClear, onDone }: { field: string; label: string; count: number; showCount?: boolean; children: React.ReactNode; onOpen?: () => void; onClear: () => void; onDone?: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      btn.current?.focus()
    }
    document.addEventListener('pointerdown', out)
    document.addEventListener('focusin', out)
    document.addEventListener('keydown', key, true)
    const panel = box.current?.querySelector<HTMLElement>('.km-drop__panel')
    if (panel) {
      const r = panel.getBoundingClientRect()
      if (r.right > innerWidth - 12) panel.style.left = `${innerWidth - 12 - r.right}px` // ไม่ให้ล้นขอบจอ
    }
    return () => {
      document.removeEventListener('pointerdown', out)
      document.removeEventListener('focusin', out)
      document.removeEventListener('keydown', key, true)
    }
  }, [open])
  const done = () => { onDone?.(); setOpen(false); btn.current?.focus() }
  return (
    <div className="km-drop" data-filter={field} ref={box}>
      <button ref={btn} type="button" className={count ? 'on' : undefined} aria-expanded={open} aria-controls={id} onClick={() => { if (!open) onOpen?.(); setOpen(!open) }}>
        {label}{showCount && count > 0 && <b>{count}</b>}
      </button>
      {open && <div className="km-drop__panel" id={id} role="group" aria-label={label} onKeyDown={(e) => {
        if (onDone && e.key === 'Enter' && !e.nativeEvent.isComposing && e.target instanceof HTMLInputElement) {
          e.preventDefault()
          done()
        }
      }}>
        {children}
        <div className="km-drop__foot">
          <button type="button" className="km-drop__clear" disabled={!count} onClick={onClear}><Icon name="brush" size={16} />ล้าง</button>
          <button type="button" className="main" onClick={done}>{onDone ? 'กรอง' : 'เสร็จ'}</button>
        </div>
      </div>}
    </div>
  )
}

function TextDrop({ field, label, value, onSet }: { field: string; label: string; value: string; onSet: (value: string) => void }) {
  const [input, setInput] = useState(value)
  return (
    <Drop field={field} label={label} count={Number(Boolean(value))} showCount={false}
      onOpen={() => setInput(value)} onClear={() => { setInput(''); onSet('') }} onDone={() => onSet(input.trim())}>
      <input type="search" aria-label={label} placeholder="พิมพ์ชื่อโทเคน" maxLength={60} value={input} onChange={(e) => setInput(e.target.value)} autoFocus />
    </Drop>
  )
}

function Options({ options, picked, multi, onPick }: { options: Option[] | null | 'error'; picked: string[]; multi: boolean; onPick: (v: string) => void }) {
  const [q, setQ] = useState('')
  const name = useId()
  if (options === 'error') return <p>โหลดรายการไม่ได้ ปิดแล้วเปิดใหม่อีกครั้ง</p>
  if (!options) return <p>กำลังโหลด…</p>
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()))
  const cut = shown.slice(0, 100)
  return (
    <>
      {options.length > 8 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="พิมพ์เพื่อหา" aria-label="หาในรายการ" autoFocus />}
      <ul>
        {cut.map((o) => (
          <li key={o.value}>
            <label className={o.child ? 'child' : undefined}>
              <input type={multi ? 'checkbox' : 'radio'} name={name} checked={picked.includes(o.value)} onChange={() => onPick(o.value)} />
              <span>{o.label}</span>
            </label>
          </li>
        ))}
      </ul>
      {!cut.length && <p>ไม่พบรายการ</p>}
      {shown.length > cut.length && <p>แสดง 100 จาก {shown.length} พิมพ์เพื่อหาเพิ่ม</p>}
    </>
  )
}

function Dates({ from, to, ahead, onSet }: { from: string; to: string; ahead?: boolean; onSet: (from: string, to: string) => void }) {
  const presets: [string, string, string][] = ahead
    ? [['เลยกำหนดแล้ว', '', day(-1)], ['ภายใน 30 วัน (รวมที่เลยกำหนด)', '', day(30)], ['ภายใน 90 วัน (รวมที่เลยกำหนด)', '', day(90)]]
    : [['วันนี้', day(0), day(0)], ['7 วันล่าสุด', day(-6), day(0)], ['30 วันล่าสุด', day(-29), day(0)], ['1 ปีล่าสุด', day(-364), day(0)]]
  return (
    <>
      <div className="km-drop__presets">
        {presets.map(([l, a, b]) => <button key={l} type="button" aria-pressed={from === a && to === b} onClick={() => onSet(a, b)}>{l}</button>)}
      </div>
      <label className="km-drop__date">ตั้งแต่ <input type="date" value={from} max={to || undefined} onChange={(e) => onSet(e.target.value, to)} /></label>
      <label className="km-drop__date">ถึง <input type="date" value={to} min={from || undefined} onChange={(e) => onSet(from, e.target.value)} /></label>
    </>
  )
}

/** แถบตัวกรองเหนือตาราง ใช้แทนตัวสร้างเงื่อนไขของ Payload */
export function ListFilters({ collection, stageCounts, showUnreferenced = false, canCleanMedia = false }: {
  collection: string; stageCounts?: Record<string, number>; showUnreferenced?: boolean; canCleanMedia?: boolean
}) {
  const filters = FILTERS[collection].filter((f) => f.field !== 'unreferenced' || showUnreferenced)
  const { query, handleWhereChange } = useListQuery()
  const { user } = useAuth()
  const me = user?.id as number | undefined
  const [rows, setRows] = useState<Partial<Record<keyof typeof URLS, Row[] | 'error'>>>({})
  const { conds, rest } = readWhere(query?.where, filters)
  const showCleanup = canCleanMedia && conds.length === 1 && conds[0][0] === 'unreferenced' && conds[0][2] === 'true' && !rest.length && !query?.search
  const fetchRows = (to: keyof typeof URLS) => {
    load(to).then((r) => setRows((x) => ({ ...x, [to]: r })), () => setRows((x) => ({ ...x, [to]: 'error' })))
  }
  // ชื่อของรายการที่เลือกไว้จากลิงก์
  const need = filters.flatMap((f) => (f.kind === 'rel' && conds.some((c) => c[0] === f.field) ? [f.to] : [])).join()
  useEffect(() => {
    for (const to of new Set(need.split(',').filter(Boolean))) fetchRows(to as keyof typeof URLS)
  }, [need])

  const apply = (c: Cond[], r = rest) => void handleWhereChange?.(toWhere(c, r) as Where)
  const without = (field: string) => conds.filter((c) => c[0] !== field)
  const raw = (f: Filter) => conds.filter((c) => c[0] === f.field && !['greater_than_equal', 'less_than_equal'].includes(c[1])).map((c) => c[2]).join(',')
  const optionsOf = (f: Filter): Option[] | null | 'error' => {
    if (f.kind === 'date' || f.kind === 'text') return []
    if (f.kind !== 'rel') return f.options
    const r = rows[f.to]
    return r === 'error' ? r : r ? toOptions(f.to, r, f.me ? me : undefined) : null
  }
  /** ตัวเลือกหนึ่งอาจมีหลายค่า เช่น ภาพ = webp, png, jpeg */
  const pickedOf = (f: Filter): string[] => {
    const all = raw(f).split(',').filter(Boolean)
    if (f.kind === 'date' || f.kind === 'rel' || f.kind === 'text') return all
    const own = f.options.filter((o) => o.value.split(',').every((v) => all.includes(v))).map((o) => o.value)
    const known = own.join(',').split(',')
    return [...own, ...all.filter((v) => !known.includes(v))]
  }
  const range = (f: Filter) => ['greater_than_equal', 'less_than_equal'].map((op) => toDay(conds.find((c) => c[0] === f.field && c[1] === op)?.[2]))
  const set = (f: Filter, values: string[]) => {
    const op = 'op' in f && f.op ? f.op : f.kind === 'one' ? 'equals' : 'in'
    apply(replaceFieldConditions(conds, f.field, values.length ? [[f.field, op, values.join(',')]] : []))
  }
  const setRange = (f: Filter, a: string, b: string) => {
    const bounds: Cond[] = []
    if (a) bounds.push([f.field, 'greater_than_equal', iso(a)])
    if (b) bounds.push([f.field, 'less_than_equal', iso(b, true)])
    apply(replaceFieldConditions(conds, f.field, bounds))
  }

  const tabs = filters.find((f) => f.kind === 'tabs')
  const total = stageCounts && Object.values(stageCounts).reduce((sum, count) => sum + count, 0)
  const drops = filters.filter((f) => f.kind !== 'tabs')
  const chips: { key: string; label: string; field?: string; stage?: string; drop: () => void }[] = []
  for (const f of filters) {
    if (f.kind === 'text') {
      const value = raw(f)
      if (value) chips.push({ key: f.field, field: f.field, label: `${f.label}: ${value}`, drop: () => apply(without(f.field)) })
      continue
    }
    if (f.kind === 'date') {
      const [a, b] = range(f)
      if (a || b) chips.push({ key: f.field, field: f.field, label: `${f.label}: ${a === b ? thai(a) : [a && `ตั้งแต่ ${thai(a)}`, b && `ถึง ${thai(b)}`].filter(Boolean).join(' ')}`, drop: () => apply(without(f.field)) })
      continue
    }
    const picked = pickedOf(f)
    if (f.kind === 'tabs' && picked.length < 2) continue // แถบบอกอยู่แล้ว
    const opts = optionsOf(f)
    for (const v of picked) {
      const name = Array.isArray(opts) ? opts.find((o) => o.value === v)?.label ?? v : '…'
      chips.push({ key: `${f.field}-${v}`, field: f.field, stage: f.kind === 'tabs' ? v : undefined, label: `${f.label}: ${name}`, drop: () => set(f, picked.filter((x) => x !== v)) })
    }
  }
  rest.forEach((_, i) => chips.push({ key: `rest-${i}`, label: 'เงื่อนไขอื่นจากลิงก์', drop: () => apply(conds, rest.filter((__, j) => j !== i)) }))

  return (
    <div className="km-filters">
      {tabs && 'options' in tabs && (
        <div className="km-tabs" role="group" aria-label={`กรองตาม${tabs.label}`}>
          <button type="button" aria-pressed={!pickedOf(tabs).length} onClick={() => set(tabs, [])}>
            ทั้งหมด{total !== undefined && <span className="km-tabs__count">{total.toLocaleString('th-TH')}</span>}
          </button>
          {tabs.options.map((o) => (
            <button key={o.value} type="button" data-stage={o.value} aria-pressed={pickedOf(tabs).includes(o.value)} onClick={() => set(tabs, [o.value])}>
              {o.label}{stageCounts && <span className="km-tabs__count">{stageCounts[o.value].toLocaleString('th-TH')}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="km-filters__row" role="group" aria-label="ตัวกรอง">
        <span className="km-filters__label" aria-hidden="true">กรองตาม</span>
        {drops.map((f) => {
          if (f.kind === 'text') return <TextDrop key={f.field} field={f.field} label={f.label} value={raw(f)} onSet={(value) => set(f, value ? [value] : [])} />
          const picked = pickedOf(f)
          const [a, b] = f.kind === 'date' ? range(f) : ['', '']
          return (
            <Drop key={f.field} field={f.field} label={f.label} count={f.kind === 'date' ? Number(Boolean(a || b)) : picked.length} showCount={f.field !== 'reviewDue'} onOpen={f.kind === 'rel' ? () => fetchRows(f.to) : undefined} onClear={() => apply(without(f.field))}>
              {f.kind === 'date'
                ? <Dates from={a} to={b} ahead={f.ahead} onSet={(x, y) => setRange(f, x, y)} />
                : <Options options={optionsOf(f)} picked={picked} multi={f.kind !== 'one'} onPick={(v) => set(f, f.kind === 'one' ? [v] : picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v])} />}
            </Drop>
          )
        })}
        {showCleanup && <MediaCleanup />}
      </div>
      {chips.length > 0 && (
        <ul className="km-filters__chips" aria-label="ตัวกรองที่เลือก">
          {chips.map((c) => <li key={c.key}><button type="button" data-filter={c.field} data-stage={c.stage} onClick={c.drop} aria-label={`เอา ${c.label} ออก`}>{c.label}<span aria-hidden="true">×</span></button></li>)}
          <li><button type="button" className="clear" onClick={() => apply([], [])}><Icon name="brush" size={16} />ล้างตัวกรองทั้งหมด</button></li>
        </ul>
      )}
    </div>
  )
}
