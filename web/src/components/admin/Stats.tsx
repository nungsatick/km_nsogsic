import { Gutter } from '@payloadcms/ui'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import React from 'react'
import { hasRole } from '@/access'
import { RATING_REASONS } from '@/collections/Ratings'
import { type Dashboard, loadDashboard, RANGES, type RangeKey, scopeFor } from '@/lib/dashboard'
import { STATUSES } from '@/lib/options'
import { Filters } from './stats/Filters'
import { thaiDay } from '@/lib/thaiDay'
import { LineChart } from './stats/LineChart'

const n = (x: number, d = 0) => x.toLocaleString('th-TH', { maximumFractionDigits: d, minimumFractionDigits: d })
const edit = (id: number) => `/admin/collections/knowledge/${id}`
const reasonLabel = (v: string | null) => RATING_REASONS.find((r) => r.value === v)?.label ?? '–'
const STAGES = STATUSES.filter((s) => s.value !== 'archived')
const DAYS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined
const id = (v: unknown) => (/^\d{1,9}$/.test(one(v) ?? '') ? Number(one(v)) : undefined)

/** หน้า /admin/stats */
export async function Stats({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, permissions, visibleEntities, locale } = initPageResult
  const { payload, user } = req
  if (!user) redirect('/auth/login?next=/admin/stats') // มุมมองที่เพิ่มเองไม่ได้บังคับเข้าสู่ระบบให้
  const sp = (searchParams ?? {}) as Record<string, unknown>
  const range = (RANGES.find((r) => r.value === one(sp.d))?.value ?? '30') as RangeKey
  const scope = scopeFor(user, id(sp.unit), id(sp.category))
  const team = hasRole(user, 'km-team')
  const body = !scope ? (
    <p className="km-muted">หน้านี้สำหรับผู้เขียน ผู้ตรวจ และทีม KM</p>
  ) : (
    await (async () => {
      const [d, units, cats] = await Promise.all([
        loadDashboard(payload, scope, range, team),
        payload.find({ collection: 'units', where: { active: { equals: true } }, limit: 100, depth: 0, sort: 'abbr' }),
        payload.find({ collection: 'categories', limit: 100, depth: 0, sort: 'name' }),
      ])
      const unitOpts = scope.kind === 'own' ? null : units.docs.filter((u) => scope.kind === 'all' || scope.units.includes(u.id)).map((u) => ({ value: String(u.id), label: u.abbr }))
      const qs = new URLSearchParams({ d: range, unit: String(id(sp.unit) ?? ''), category: String(id(sp.category) ?? '') })
      return (
        <>
          <div className="km-stats__bar">
            <Filters range={range} unit={String(id(sp.unit) ?? '')} category={String(id(sp.category) ?? '')} ranges={[...RANGES]} units={unitOpts} categories={cats.docs.map((c) => ({ value: String(c.id), label: c.name }))} />
            <a className="km-btn ghost" href={`/api/km/stats?${qs}`} download>ส่งออก CSV</a>
          </div>
          <p className="km-muted km-stats__scope">
            {scope.kind === 'all' ? 'ทั้งศูนย์' : scope.kind === 'units' ? 'เฉพาะกลุ่มงานของคุณ' : 'เฉพาะเรื่องที่คุณเป็นเจ้าของ'} · ตั้งแต่ {thaiDay(d.range.since)} ({n(d.range.days)} วัน) · ไม่แสดงว่าใครอ่านหรือให้คะแนนเรื่องไหน
          </p>
          <Overview d={d} />
          <Usage d={d} />
          <Quality d={d} />
          <Production d={d} />
          <Gaps d={d} team={team} />
        </>
      )
    })()
  )
  return (
    <DefaultTemplate i18n={req.i18n} locale={locale} params={params} payload={payload} permissions={permissions} searchParams={searchParams} user={user ?? undefined} visibleEntities={visibleEntities}>
      <Gutter className="km-stats">
        <h1>สถิติคลังความรู้</h1>
        {body}
      </Gutter>
    </DefaultTemplate>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="km-stats__section">
      <h2>{title}</h2>
      {hint && <p className="km-muted">{hint}</p>}
      {children}
    </section>
  )
}

function Card({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`km-panel${wide ? ' wide' : ''}`}>
      <h3>{title}</h3>
      {children}
    </div>
  )
}

function Tile({ label, value, sub, delta }: { label: string; value: string; sub?: string; delta?: { now: number; before: number } }) {
  const diff = delta && delta.before > 0 ? ((delta.now - delta.before) / delta.before) * 100 : null
  return (
    <div className="km-tile">
      <p className="km-tile__label">{label}</p>
      <p className="km-tile__value">{value}</p>
      {diff != null && (
        <p className={`km-tile__delta ${diff >= 0 ? 'up' : 'down'}`}>
          <span aria-hidden="true">{diff >= 0 ? '▲' : '▼'}</span> {n(Math.abs(diff))}% <span className="km-muted">จากช่วงก่อนหน้า</span>
        </p>
      )}
      {sub && <p className="km-muted km-tile__sub">{sub}</p>}
    </div>
  )
}

/** แท่งแนวนอนสีเดียว ป้ายชื่อซ้าย ตัวเลขขวา */
function Bars({ rows, unit }: { rows: { label: string; value: number; href?: string; note?: string }[]; unit: string }) {
  if (!rows.length) return <Empty />
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ol className="km-bars">
      {rows.map((r, i) => (
        <li key={i} title={`${r.label}: ${n(r.value, unit === 'ชม.' ? 1 : 0)} ${unit}${r.note ? ` · ${r.note}` : ''}`}>
          <span className="km-bars__label">{r.href ? <a href={r.href}>{r.label}</a> : r.label}</span>
          <span className="km-bars__track"><i style={{ width: r.value ? `${Math.max(1, (r.value / max) * 100)}%` : 0 }} /></span>
          <span className="km-bars__value">{n(r.value, unit === 'ชม.' ? 1 : 0)}{r.note && <small> {r.note}</small>}</span>
        </li>
      ))}
    </ol>
  )
}

function Table({ head, rows, caption }: { head: string[]; rows: React.ReactNode[][]; caption?: string }) {
  if (!rows.length) return <Empty />
  return (
    <div className="km-table">
      <table>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

const AsTable = ({ children }: { children: React.ReactNode }) => (
  <details className="km-astable"><summary>ดูเป็นตาราง</summary>{children}</details>
)
const Empty = () => <p className="km-muted km-empty">ยังไม่มีข้อมูลในช่วงนี้</p>

function Overview({ d }: { d: Dashboard }) {
  const k = d.kpi
  return (
    <Section title="ภาพรวม">
      <div className="km-tiles">
        <Tile label="ความรู้ที่เผยแพร่อยู่" value={n(k.live)} sub={`เผยแพร่ครั้งแรกในช่วงนี้ ${n(k.newPublished)} เรื่อง`} />
        <Tile label="ยอดอ่าน" value={n(k.views)} delta={{ now: k.views, before: k.viewsPrev }} sub={`ช่วงก่อนหน้า ${n(k.viewsPrev)} ครั้ง`} />
        <Tile label="ผู้อ่านไม่ซ้ำ" value={n(k.readers)} sub={`เข้าสู่ระบบแล้ว ใน ${n(k.readersDays)} วันล่าสุด`} />
        <Tile label="คะแนนเฉลี่ย" value={k.avg == null ? '–' : `${n(k.avg, 1)} ★`} sub={k.avg == null ? `ผู้ให้คะแนน ${n(k.ratings)} คน (แสดงเมื่อครบ 3)` : `จาก ${n(k.ratings)} คะแนน · เป้าหมาย ≥ 4.0`} />
        <Tile label="นำไปใช้กับงานจริง" value={`${n(k.reused)} ครั้ง`} sub={`ประหยัดเวลา ${n(k.hours, 1)} ชั่วโมง`} />
        <Tile label="ถึงรอบทบทวน" value={n(k.reviewDue)} sub="เรื่องที่ต้องยืนยันว่ายังถูกต้อง" />
      </div>
    </Section>
  )
}

function Usage({ d }: { d: Dashboard }) {
  const u = d.usage
  const total = u.heat.flat().reduce((a, b) => a + b, 0)
  const peak = Math.max(1, ...u.heat.flat())
  return (
    <Section title="การใช้งาน">
      <div className="km-grid">
        <Card title="ยอดอ่านรายวัน แยกช่องทาง" wide>
          <LineChart data={u.daily} />
          <AsTable>
            <Table head={['วันที่', 'เว็บ', 'MCP']} rows={u.daily.filter((x) => x.web || x.mcp).map((x) => [thaiDay(x.day), n(x.web), n(x.mcp)])} />
          </AsTable>
        </Card>
        <Card title="10 เรื่องที่อ่านมากที่สุด">
          <Bars unit="ครั้ง" rows={u.top.map((t) => ({ label: t.title, value: t.views, href: edit(t.id), note: t.avg == null ? undefined : `★ ${n(t.avg, 1)}` }))} />
        </Card>
        <Card title="ยอดอ่านตามหมวด">
          <Bars unit="ครั้ง" rows={u.byCategory.map((c) => ({ label: c.name, value: c.views }))} />
        </Card>
        <Card title="ช่วงเวลาที่มีคนอ่าน (วัน × ชั่วโมง)" wide>
          {total ? (
            <>
              <div className="km-heat" role="img" aria-label={`การเปิดอ่าน ${n(total)} ครั้ง แยกตามวันในสัปดาห์และชั่วโมง ดูตัวเลขในตาราง`}>
                <span />
                {Array.from({ length: 24 }, (_, h) => <span key={h} className="km-heat__h">{h % 3 === 0 ? h : ''}</span>)}
                {u.heat.map((row, i) => (
                  <React.Fragment key={i}>
                    <span className="km-heat__d">{DAYS[i]}</span>
                    {row.map((v, h) => (
                      <i key={h} title={`${DAYS[i]} ${h}:00–${h}:59 · ${n(v)} ครั้ง`} style={{ '--a': v ? 0.15 + 0.85 * (v / peak) : 0 } as React.CSSProperties} />
                    ))}
                  </React.Fragment>
                ))}
              </div>
              <p className="km-muted km-heat__key">สีเข้ม = อ่านมาก · นับจากการเปิดอ่านรายครั้งที่เก็บไว้ 90 วัน</p>
              <AsTable>
                <Table head={['วัน', ...Array.from({ length: 24 }, (_, h) => String(h))]} rows={u.heat.map((r, i) => [DAYS[i], ...r.map((v) => (v ? n(v) : ''))])} />
              </AsTable>
            </>
          ) : <Empty />}
        </Card>
      </div>
    </Section>
  )
}

function Quality({ d }: { d: Dashboard }) {
  const q = d.quality
  const total = q.dist.reduce((a, b) => a + b, 0)
  return (
    <Section title="คุณภาพ">
      <div className="km-grid">
        <Card title="การกระจายคะแนน">
          {total ? <Bars unit="คะแนน" rows={[5, 4, 3, 2, 1].map((s) => ({ label: `${s} ★`, value: q.dist[s - 1], note: `${n((q.dist[s - 1] / total) * 100)}%` }))} /> : <Empty />}
        </Card>
        <Card title="ช่วยประหยัดเวลามากที่สุด">
          <Bars unit="ชม." rows={q.hoursTop.map((h) => ({ label: h.title, value: h.hours, href: edit(h.id), note: `${n(h.people)} คน` }))} />
        </Card>
        <Card title="ควรปรับปรุง (เฉลี่ยต่ำกว่า 3 ดาว จาก 3 คนขึ้นไป)" wide>
          <Table caption="เรื่องที่ควรปรับปรุง" head={['เรื่อง', 'คะแนนเฉลี่ย', 'ผู้ให้คะแนน', 'เหตุผลที่พบบ่อย']}
            rows={q.improve.map((x) => [<a key="t" href={edit(x.id)}>{x.title}</a>, `${n(x.avg, 1)} ★`, n(x.ratings), reasonLabel(x.reason)])} />
        </Card>
        <Card title={`ไม่มีผู้เปิดอ่านใน 90 วัน (${n(q.noReadersTotal)} เรื่อง)`} wide>
          <p className="km-muted">พิจารณาเลิกใช้ รวมกับเรื่องอื่น หรือปรับชื่อและสรุปให้ค้นเจอง่ายขึ้น{q.noReadersTotal > q.noReaders.length ? ` · แสดง ${q.noReaders.length} เรื่องที่เผยแพร่นานที่สุด` : ''}</p>
          <Table caption="เรื่องที่ไม่มีผู้อ่าน" head={['เรื่อง', 'เผยแพร่เมื่อ']} rows={q.noReaders.map((x) => [<a key="t" href={edit(x.id)}>{x.title}</a>, x.publishedAt ? thaiDay(x.publishedAt.slice(0, 10)) : '–'])} />
        </Card>
      </div>
    </Section>
  )
}

function Production({ d }: { d: Dashboard }) {
  const p = d.production
  const peak = Math.max(1, ...p.pipeline.flatMap((r) => Object.values(r.stages)))
  const mmax = Math.max(1, ...p.monthly.map((m) => m.created + m.revised))
  const month = (m: string) => new Date(`${m}-15T12:00:00+07:00`).toLocaleDateString('th-TH', { month: 'short', year: '2-digit' })
  return (
    <Section title="การผลิตความรู้และขั้นตอน">
      <div className="km-grid">
        <Card title="เรื่องในแต่ละขั้น แยกกลุ่มงาน" wide>
          {p.pipeline.length ? (
            <div className="km-table">
              <table className="km-pipe">
                <caption className="sr-only">จำนวนเรื่องตามขั้นของฉบับล่าสุด สีเข้มกว่า = มากกว่า</caption>
                <thead><tr><th scope="col">กลุ่มงาน</th>{STAGES.map((s) => <th key={s.value} scope="col">{s.label}</th>)}</tr></thead>
                <tbody>
                  {p.pipeline.map((r) => (
                    <tr key={r.unit}>
                      <th scope="row">{r.unit}</th>
                      {STAGES.map((s) => {
                        const v = r.stages[s.value] ?? 0
                        return <td key={s.value} className={v / peak > 0.6 ? 'dark' : ''} style={{ '--a': v ? 0.12 + 0.88 * (v / peak) : 0 } as React.CSSProperties}>{v ? n(v) : '·'}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty />}
          <p className="km-muted">นับตามฉบับล่าสุด เรื่องที่เผยแพร่อยู่แล้วเปิดร่างใหม่จะอยู่ในช่องร่าง</p>
        </Card>
        <Card title="เผยแพร่รายเดือน 12 เดือนล่าสุด" wide>
          <ul className="km-legend">
            <li><i className="o1" />เรื่องใหม่</li>
            <li><i className="o2" />ฉบับแก้</li>
          </ul>
          <div className="km-cols" role="img" aria-label="จำนวนเรื่องที่เผยแพร่รายเดือน ดูตัวเลขในตาราง">
            {p.monthly.map((m) => (
              <div key={m.month} className="km-cols__col" title={`${month(m.month)} · ใหม่ ${m.created} · ฉบับแก้ ${m.revised}`}>
                <span className="km-cols__n">{m.created + m.revised || ''}</span>
                <div className="km-cols__bar">
                  {m.revised > 0 && <i className="o2" style={{ height: `${(m.revised / mmax) * 100}%` }} />}
                  {m.created > 0 && <i className="o1" style={{ height: `${(m.created / mmax) * 100}%` }} />}
                </div>
                <span className="km-cols__x">{month(m.month)}</span>
              </div>
            ))}
          </div>
          <AsTable>
            <Table head={['เดือน', 'เรื่องใหม่', 'ฉบับแก้']} rows={p.monthly.map((m) => [month(m.month), n(m.created), n(m.revised)])} />
          </AsTable>
        </Card>
        <Card title="เวลารอตรวจ">
          <div className="km-tiles one">
            <Tile label="เฉลี่ย (เรื่องที่ตรวจเสร็จในช่วงนี้)" value={p.waitAvg == null ? '–' : `${n(p.waitAvg, 1)} วัน`} sub={`${n(p.waitCount)} รอบการตรวจ`} />
          </div>
          <h4>ค้างรอตรวจเกิน 7 วัน</h4>
          <Table caption="เรื่องที่ค้างรอตรวจ" head={['เรื่อง', 'รอมาแล้ว']} rows={p.stuck.map((s) => [<a key="t" href={edit(s.id)}>{s.title}</a>, `${n(s.days)} วัน`])} />
        </Card>
        <Card title="ผู้มีส่วนร่วมในช่วงนี้">
          <Table caption="จำนวนผู้เขียนและผู้ตรวจแยกกลุ่มงาน" head={['กลุ่มงาน', 'ผู้เขียน (คน)', 'ผู้ตรวจที่รับรอง (คน)']} rows={p.people.filter((x) => x.authors || x.reviewers).map((x) => [x.unit, n(x.authors), n(x.reviewers)])} />
        </Card>
      </div>
    </Section>
  )
}

function Gaps({ d, team }: { d: Dashboard; team: boolean }) {
  const s = d.gaps.sources
  const g = d.gaps.search
  const pct = s.total ? (s.imported / s.total) * 100 : 0
  return (
    <Section title="ช่องว่างความรู้" hint="คำค้นเก็บโดยไม่ระบุผู้ค้น เก็บ 180 วัน และแสดงเฉพาะคำที่ถูกค้นตั้งแต่ 2 ครั้ง">
      <div className="km-grid">
        <Card title="ที่มาของความรู้ที่เผยแพร่อยู่">
          {s.total ? (
            <>
              <p className="km-share"><b>{n(s.imported)}</b> จาก {n(s.total)} เรื่อง ({n(pct)}%) มาจากเคสหรือเอกสารที่นำเข้า</p>
              <div className="km-meter" role="img" aria-label={`นำเข้า ${n(pct)} เปอร์เซ็นต์ เขียนเอง ${n(100 - pct)} เปอร์เซ็นต์`}>
                <i className="o1" style={{ width: `${pct}%` }} /><i className="o2" style={{ width: `${100 - pct}%` }} />
              </div>
              <ul className="km-legend"><li><i className="o1" />นำเข้าจากเคสหรือเอกสาร {n(s.imported)}</li><li><i className="o2" />เขียนเอง {n(s.total - s.imported)}</li></ul>
            </>
          ) : <Empty />}
        </Card>
        {g ? (
          <>
            <Card title="การค้นหา">
              <div className="km-tiles one">
                <Tile label="ค้นหาทั้งหมด" value={`${n(g.total)} ครั้ง`} sub={`ไม่พบผลลัพธ์ ${n(g.zero)} ครั้ง (${n(g.total ? (g.zero / g.total) * 100 : 0)}%)`} />
              </div>
            </Card>
            <Card title="คำค้นที่ไม่พบผลบ่อย (ควรเขียนเพิ่ม)" wide>
              <Table caption="คำค้นที่ไม่พบผล" head={['คำค้น', 'จำนวนครั้ง', 'ค้นล่าสุด']} rows={g.noResults.map((x) => [x.query, n(x.count), thaiDay(new Date(x.last).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }))])} />
            </Card>
            <Card title="คำค้นยอดนิยม" wide>
              <Bars unit="ครั้ง" rows={g.top.map((x) => ({ label: x.query, value: x.count, note: `พบ ${n(x.results)} เรื่อง` }))} />
            </Card>
          </>
        ) : (
          !team && <Card title="การค้นหา"><p className="km-muted">สถิติคำค้นเป็นภาพรวมทั้งศูนย์ ทีม KM เป็นผู้ดู</p></Card>
        )}
      </div>
    </Section>
  )
}
