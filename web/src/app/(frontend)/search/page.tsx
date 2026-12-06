import type { Metadata } from 'next'
import Link from 'next/link'
import type { Where } from 'payload'
import React from 'react'
import { KnowledgeCard } from '@/components/Card'
import { SearchBox } from '@/components/SearchBox'
import { getContext, searchKnowledge } from '@/lib/data'
import { logSearch } from '@/lib/searchLog'
import { briefs } from '@/lib/stats'
import { TYPES } from '@/lib/options'

export const metadata: Metadata = { title: 'ค้นหา' }
type P = Record<string, string | string[] | undefined>

const Select = ({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) => (
  <label>
    {label}
    <select name={name} defaultValue={value}>
      <option value="">ทั้งหมด</option>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  </label>
)

export default async function Search({ searchParams }: { searchParams: Promise<P> }) {
  const raw = await searchParams
  const s = (k: string) => (typeof raw[k] === 'string' ? raw[k].slice(0, 100) : '')
  const num = (k: string) => (/^\d{1,9}$/.test(s(k)) ? Number(s(k)) : 0)
  const q = s('q').trim()
  const type = TYPES.some((t) => t.value === s('type')) ? s('type') : ''
  const category = num('category')
  const unit = num('unit')
  const where: Where[] = []
  if (type) where.push({ type: { equals: type } })
  if (category) where.push({ category: { equals: category } })
  if (unit) where.push({ ownerUnit: { equals: unit } })
  const ctx = await getContext()
  const { payload } = ctx
  const [r, cats, units] = await Promise.all([
    searchKnowledge(ctx, q, where, num('page') || 1),
    payload.find({ collection: 'categories', limit: 100, depth: 0 }),
    payload.find({ collection: 'units', limit: 100, depth: 0, where: { active: { equals: true } } }),
  ])
  const stats = await briefs(payload, r.docs.map((k) => k.id))
  if (q && r.page === 1) await logSearch(payload, q, r.total, 'web')
  const to = (page: number) =>
    `/search?${new URLSearchParams({ q, type, category: String(category || ''), unit: String(unit || ''), page: String(page) })}`
  return (
    <main>
      <section className="band art">
      <h1>ค้นหาความรู้</h1>
      <SearchBox key={JSON.stringify(raw)} q={q}>
        <div className="filters">
          <Select name="type" label="ประเภท" value={type} options={TYPES.map((t) => [t.value, t.label])} />
          <Select name="category" label="หมวด" value={String(category || '')} options={cats.docs.map((c) => [String(c.id), c.name])} />
          <Select name="unit" label="กลุ่มงาน" value={String(unit || '')} options={units.docs.map((u) => [String(u.id), u.abbr])} />
        </div>
      </SearchBox>
      </section>
      <p className="muted" role="status">พบ {r.total} เรื่อง{q && ` สำหรับ “${q}”`}</p>
      {r.mode === 'near' && <p className="note">ไม่พบคำที่ตรงกัน แสดงเรื่องที่สะกดใกล้เคียง</p>}
      {r.mode === 'basic' && <p className="note">ระบบค้นหาหลักไม่พร้อม ค้นเฉพาะชื่อและสรุปชั่วคราว</p>}
      {r.docs.length ? (
        <div className="list">{r.docs.map((k) => <KnowledgeCard key={k.id} k={k} q={q} brief={stats.get(k.id)} />)}</div>
      ) : (
        <div className="empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/empty/empty-search.png" alt="" width={200} height={200} />
          <p>ไม่พบความรู้ที่ตรงกัน ลองใช้คำสั้นลงหรือเอาตัวกรองออก</p>
        </div>
      )}
      {r.pages > 1 && (
        <nav className="pager" aria-label="หน้าผลลัพธ์">
          {r.page > 1 && <Link className="button ghost" href={to(Math.min(r.page - 1, r.pages))}>ก่อนหน้า</Link>}
          <span>หน้า {r.page} / {r.pages}</span>
          {r.page < r.pages && <Link className="button ghost" href={to(r.page + 1)}>ถัดไป</Link>}
        </nav>
      )}
    </main>
  )
}
