import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AuditTargetCell } from '../src/components/admin/Stage'
import { type Cond, FILTERS, readWhere, replaceFieldConditions, toWhere } from '../src/lib/filters'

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
  it('เปลี่ยนเป็นเลยกำหนดแล้วโดยคงตำแหน่งตัวกรองวันที่และสถานะ', () => {
    const stage: Cond = ['stage', 'in', 'published,review_due']
    const ownerUnit: Cond = ['ownerUnit', 'in', '3,4']
    const overdue: Cond = ['reviewDue', 'less_than_equal', '2026-12-14T16:59:59.999Z']
    expect(replaceFieldConditions([['reviewDue', 'less_than_equal', '2027-01-14'], ownerUnit, stage], 'reviewDue', [overdue]))
      .toEqual([overdue, ownerUnit, stage])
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
  it('กรองชื่อโทเคนแบบบางส่วนร่วมกับช่องทาง และเก็บจุลภาคในชื่อ', () => {
    const filters = FILTERS.audit_logs
    const channel: Cond = ['channel', 'in', 'mcp']
    const name: Cond = ['tokenName', 'contains', 'เครื่องงาน, GSIC']
    const where = toWhere([channel, name], [])
    expect(readWhere(where, filters)).toEqual({ conds: [channel, name], rest: [] })
    expect(readWhere(toWhere(replaceFieldConditions([channel, name], 'tokenName', []), []), filters).conds).toEqual([channel])
  })
})

describe('ลิงก์ความรู้จากประวัติ MCP', () => {
  const target = (action: string, cellData: string, statusCode?: number) =>
    renderToStaticMarkup(createElement(AuditTargetCell, { cellData, rowData: { action, statusCode } }))

  it('เปิดฉบับเผยแพร่หรือร่างจากรหัสเรื่อง รวมรายการเดิมที่ไม่มีรหัสผลลัพธ์', () => {
    expect(target('mcp.read', '7QX2AB ตอน 1/1', 200)).toContain('href="/k/7QX2AB"')
    expect(target('mcp.create', '223456 sha256:test')).toContain('href="/preview/223456?by=shortId"')
    expect(target('mcp.draft', '7QX2AB ตอน 1/1', 200)).toContain('href="/preview/7QX2AB?by=shortId"')
  })
  it('แสดงผลที่ไม่สำเร็จ การกระทำอื่น หรือรหัสผิดรูปแบบเป็นข้อความ', () => {
    expect(target('mcp.read', '7QX2AB', 404)).not.toContain('href=')
    expect(target('mcp.search', '7QX2AB', 200)).not.toContain('href=')
    expect(target('mcp.create', 'https://elsewhere.test', 200)).not.toContain('href=')
  })
})
