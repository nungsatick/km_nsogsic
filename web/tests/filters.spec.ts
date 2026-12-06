import { describe, expect, it } from 'vitest'
import { FILTERS, readWhere, toWhere } from '../src/lib/filters'

describe('แถบตัวกรอง', () => {
  const f = FILTERS.knowledge
  it('ลิงก์จากคิวอ่านเป็นตัวกรองได้ครบ', () => {
    const w = { or: [{ and: [{ stage: { in: 'in_review,approved' } }, { owner: { equals: '5' } }] }] }
    expect(readWhere(w, f)).toEqual({ conds: [['stage', 'in', 'in_review,approved'], ['owner', 'equals', '5']], rest: [] })
  })
  it('รับค่าแบบอาร์เรย์และแบบ object ของ qs', () => {
    expect(readWhere({ type: { in: ['sop', 'aar'] } }, f).conds).toEqual([['type', 'in', 'sop,aar']])
    expect(readWhere({ or: { 0: { and: { 0: { type: { in: { 0: 'sop' } } } } } } }, f).conds).toEqual([['type', 'in', 'sop']])
  })
  it('ช่วงวันที่สองด้านในช่องเดียว', () => {
    expect(readWhere({ updatedAt: { greater_than_equal: 'a', less_than_equal: 'b' } }, f).conds).toHaveLength(2)
  })
  it('เงื่อนไขที่แสดงไม่ได้ไม่ถูกทิ้ง', () => {
    const either = { or: [{ and: [{ stage: { equals: 'draft' } }] }, { and: [{ type: { equals: 'sop' } }] }] }
    expect(readWhere(either, f)).toEqual({ conds: [], rest: [either] })
    const r = readWhere({ and: [{ title: { like: 'x' } }, { type: { equals: 'sop' } }] }, f)
    expect(toWhere(r.conds, r.rest)).toEqual({ or: [{ and: [{ type: { equals: 'sop' } }, { title: { like: 'x' } }] }] })
  })
  it('ไม่มีตัวกรอง', () => {
    expect(readWhere(undefined, f)).toEqual({ conds: [], rest: [] })
    expect(toWhere([], [])).toBeUndefined()
  })
})
