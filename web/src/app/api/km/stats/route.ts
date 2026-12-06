import { hasRole } from '@/access'
import { loadDashboard, RANGES, type RangeKey, scopeFor } from '@/lib/dashboard'
import { getContext } from '@/lib/data'
import { STATUSES } from '@/lib/options'

/** ส่งออกสถิติของหน้า /admin/stats เป็น CSV แบบยาว: ส่วน, รายการ, ตัวชี้วัด, ค่า
 *  ใช้คุกกี้เข้าสู่ระบบเดียวกับหลังบ้าน ขอบเขตเท่ากับที่ผู้ใช้เห็นบนหน้าจอ */
export async function GET(req: Request) {
  const { payload, user } = await getContext()
  const p = new URL(req.url).searchParams
  const id = (k: string) => (/^\d{1,9}$/.test(p.get(k) ?? '') ? Number(p.get(k)) : undefined)
  const scope = scopeFor(user, id('unit'), id('category'))
  if (!scope) return new Response('ไม่มีสิทธิ์', { status: 403 })
  const range = (RANGES.find((r) => r.value === p.get('d'))?.value ?? '30') as RangeKey
  const d = await loadDashboard(payload, scope, range, hasRole(user, 'km-team'))
  const rows: (string | number | null)[][] = [['ส่วน', 'รายการ', 'ตัวชี้วัด', 'ค่า']]
  const add = (s: string, item: string, metric: string, v: string | number | null) => rows.push([s, item, metric, v])
  const k = d.kpi
  const all = `ตั้งแต่ ${d.range.since} (${d.range.days} วัน)`
  add('ภาพรวม', all, 'ความรู้ที่เผยแพร่อยู่', k.live)
  add('ภาพรวม', all, 'เผยแพร่ครั้งแรกในช่วงนี้', k.newPublished)
  add('ภาพรวม', all, 'ยอดอ่าน', k.views)
  add('ภาพรวม', all, 'ยอดอ่านช่วงก่อนหน้า', k.viewsPrev)
  add('ภาพรวม', all, `ผู้อ่านไม่ซ้ำ (${k.readersDays} วัน)`, k.readers)
  add('ภาพรวม', all, 'คะแนนเฉลี่ย', k.avg == null ? null : Number(k.avg.toFixed(2)))
  add('ภาพรวม', all, 'จำนวนคะแนนทั้งหมด', k.ratings)
  add('ภาพรวม', all, 'นำไปใช้กับงานจริง (ครั้ง)', k.reused)
  add('ภาพรวม', all, 'ชั่วโมงที่ประหยัด', k.hours)
  add('ภาพรวม', all, 'ถึงรอบทบทวน', k.reviewDue)
  for (const x of d.usage.daily) {
    add('ยอดอ่านรายวัน', x.day, 'เว็บ', x.web)
    add('ยอดอ่านรายวัน', x.day, 'MCP', x.mcp)
  }
  for (const x of d.usage.top) add('อ่านมากที่สุด', x.title, 'ยอดอ่าน', x.views)
  for (const x of d.usage.byCategory) add('ยอดอ่านตามหมวด', x.name, 'ยอดอ่าน', x.views)
  d.quality.dist.forEach((v, i) => add('การกระจายคะแนน', `${i + 1} ดาว`, 'จำนวน', v))
  for (const x of d.quality.improve) add('ควรปรับปรุง', x.title, 'คะแนนเฉลี่ย', Number(x.avg.toFixed(2)))
  for (const x of d.quality.noReaders) add('ไม่มีผู้อ่านใน 90 วัน', x.title, 'เผยแพร่เมื่อ', x.publishedAt?.slice(0, 10) ?? null)
  for (const x of d.quality.hoursTop) add('ประหยัดเวลามากที่สุด', x.title, 'ชั่วโมง', x.hours)
  for (const u of d.production.pipeline) for (const s of STATUSES) if (u.stages[s.value]) add('เรื่องในแต่ละขั้น', u.unit, s.label, u.stages[s.value])
  for (const m of d.production.monthly) {
    add('เผยแพร่รายเดือน', m.month, 'เรื่องใหม่', m.created)
    add('เผยแพร่รายเดือน', m.month, 'ฉบับแก้', m.revised)
  }
  add('เวลารอตรวจ', all, 'เฉลี่ย (วัน)', d.production.waitAvg == null ? null : Number(d.production.waitAvg.toFixed(1)))
  for (const x of d.production.stuck) add('ค้างรอตรวจเกิน 7 วัน', x.title, 'วัน', Math.floor(x.days))
  for (const x of d.production.people) {
    add('ผู้มีส่วนร่วม', x.unit, 'ผู้เขียน', x.authors)
    add('ผู้มีส่วนร่วม', x.unit, 'ผู้ตรวจที่รับรอง', x.reviewers)
  }
  add('ที่มาของความรู้', all, 'นำเข้าจากเคสหรือเอกสาร', d.gaps.sources.imported)
  add('ที่มาของความรู้', all, 'ทั้งหมด', d.gaps.sources.total)
  if (d.gaps.search) {
    add('การค้นหา', all, 'ค้นหาทั้งหมด', d.gaps.search.total)
    add('การค้นหา', all, 'ไม่พบผลลัพธ์', d.gaps.search.zero)
    for (const x of d.gaps.search.noResults) add('คำค้นที่ไม่พบผล', x.query, 'จำนวนครั้ง', x.count)
    for (const x of d.gaps.search.top) add('คำค้นยอดนิยม', x.query, 'จำนวนครั้ง', x.count)
  }
  // กันสูตรใน Excel (ค่าที่ขึ้นต้นด้วย = + - @) และใส่ BOM ให้ Excel อ่านภาษาไทยได้
  const cell = (v: string | number | null) => {
    if (v == null) return ''
    if (typeof v === 'number') return String(v)
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const body = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="km-stats-${range}-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
