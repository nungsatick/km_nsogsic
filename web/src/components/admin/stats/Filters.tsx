'use client'
import React from 'react'

type Opt = { value: string; label: string }
/** ตัวกรองแถวเดียวด้านบน เปลี่ยนแล้วโหลดหน้าใหม่ทันที (ค่าอยู่ใน URL จึงแชร์ลิงก์ได้) */
export function Filters({ range, unit, category, ranges, units, categories }: { range: string; unit: string; category: string; ranges: Opt[]; units: Opt[] | null; categories: Opt[] }) {
  const submit = (e: React.ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit()
  return (
    <form method="get" className="km-filters">
      <label>ช่วงเวลา<select name="d" defaultValue={range} onChange={submit}>{ranges.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      {units && (
        <label>กลุ่มงาน<select name="unit" defaultValue={unit} onChange={submit}><option value="">ทั้งหมด</option>{units.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      )}
      <label>หมวด<select name="category" defaultValue={category} onChange={submit}><option value="">ทั้งหมด</option>{categories.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      <noscript><button className="km-btn">ดู</button></noscript>
    </form>
  )
}
