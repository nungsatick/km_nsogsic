import Link from 'next/link'
import React from 'react'
import { KnowledgeMeta, levelLabel, typeLabel } from '@/components/Card'
import { CountUp } from '@/components/CountUp'
import { HeroWave } from '@/components/HeroWave'
import { Icon } from '@/components/Icon'
import { KnowledgeScene } from '@/components/KnowledgeScene'
import { VirtualOffice } from '@/components/office/VirtualOffice'
import { SearchBox } from '@/components/SearchBox'
import { TypedWords } from '@/components/TypedWords'
import { findKnowledge, getContext, LIVE_WHERE } from '@/lib/data'
import { briefs } from '@/lib/stats'
import './landing.css'

export const dynamic = 'force-dynamic'

const WORDS = ['คู่มือปฏิบัติงาน', 'สูตรข้อมูล', 'บทเรียนจากโครงการ', 'คำตอบที่ถามบ่อย']
const SHORTCUTS = [['sop', 'คู่มือ SOP', 'file'], ['data-recipe', 'สูตรข้อมูล', 'data-catalog'], ['aar', 'ถอดบทเรียน', 'category'], ['faq', 'FAQ', 'search']]

const CATEGORY_ART = new Set([
  'stat-exchange', 'data-catalog', 'data-hub', 'mission-data',
  'area-data', 'collection-systems', 'research-governance', 'general-admin',
])

/** แท่งกราฟคั่นส่วน ความสูงคงที่ทุกครั้งที่แสดง */
const BARS = Array.from({ length: 96 }, (_, i) => Math.round((0.3 + 0.7 * Math.sin((Math.PI * (i + 0.5)) / 96)) * (35 + 65 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)))))

/** โครงหน้าแรกตามธีม FolioOne: hero, ตัวเลข, บริการ (หมวด), ผลงาน (ความรู้ใหม่) */
export default async function Home() {
  const { payload, user } = await getContext()
  const cats = (await payload.find({ collection: 'categories', where: { parent: { exists: false } }, depth: 1, limit: 50 })).docs
  const [latest, units, counts] = await Promise.all([
    findKnowledge(),
    payload.count({ collection: 'units', where: { active: { equals: true } } }),
    Promise.all(
      cats.map((c) =>
        payload
          .count({ collection: 'knowledge', user, overrideAccess: false, where: { and: [LIVE_WHERE, { category: { equals: c.id } }] } })
          .then((r) => r.totalDocs),
      ),
    ),
  ])
  const stats = await briefs(payload, latest.docs.map((k) => k.id))
  return (
    <main className="landing">
      <section className="band hero">
        <span className="aurora" aria-hidden="true"><i /><i /><i /></span>
        <HeroWave />
        <div className="hero-content">
          <p className="eyebrow">Knowledge Hub · GSIC</p>
          <h1><span>ความรู้ที่ใช้</span><span className="highlight">ทำงานจริง</span></h1>
          <p className="hero-sub">ค้นเจอ <TypedWords words={WORDS} /></p>
          <p className="lede">คู่มือ บทเรียน และสูตรข้อมูลของศูนย์ฯ รวมไว้ที่เดียว ค้นด้วยภาษาไทยได้ทันที</p>
          <SearchBox />
          <p className="hero-actions">
            <Link href="/search" prefetch={false} className="button">ดูความรู้ทั้งหมด</Link>
            {!user && <a href="/auth/login" className="button outline">เข้าสู่ระบบ</a>}
          </p>
          <ul className="rounds" aria-label="ทางลัดตามประเภท">
            {SHORTCUTS.map(([v, t, i]) => (
              <li key={v}><Link href={`/search?type=${v}`} prefetch={false} aria-label={t} title={t}><Icon name={i} size={20} /></Link></li>
            ))}
          </ul>
        </div>
        <KnowledgeScene
          nodes={cats.map((c, i) => ({ name: c.name, count: counts[i], href: `/search?category=${c.id}` }))}
          cards={SHORTCUTS.slice(0, 3).map(([, label, icon]) => ({ label, icon }))}
        />
        <div className="bars" aria-hidden="true">
          {BARS.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${-((i * 7) % 23) / 10}s` }} />)}
        </div>
      </section>

      <ul className="stats" aria-label="ภาพรวมคลังความรู้">
        {([[latest.totalDocs, 'ความรู้ที่คุณอ่านได้'], [cats.length, 'หมวดความรู้'], [units.totalDocs, 'กลุ่มงานเจ้าของความรู้']] as const).map(([n, t]) => (
          <li key={t}><b><CountUp to={n} /></b><span>{t}</span></li>
        ))}
      </ul>

      <VirtualOffice />
      <section className="reveal">
        <div className="section-title">
          <h2>หมวดความรู้</h2>
          <p>แต่ละหมวดมีกลุ่มงานเจ้าของดูแลความถูกต้องและรอบทบทวน</p>
        </div>
        <ul className="services">
          {cats.map((c, i) => (
            <li key={c.id}>
              <Link href={`/search?category=${c.id}`} prefetch={false} className="service">
                {CATEGORY_ART.has(c.slug) ? (
                  <span className="service-icon service-illustration">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/images/categories/${c.slug}.svg`} alt="" width={70} height={70} loading="lazy" />
                  </span>
                ) : (
                  <span className="service-icon"><Icon name={c.slug} size={32} /></span>
                )}
                <span className="service-body">
                  <strong>{c.name}</strong>
                  <span>{c.description}</span>
                  <span className="more">{typeof c.ownerUnit === 'object' ? `${c.ownerUnit.abbr} · ` : ''}{counts[i]} เรื่อง <Icon name="arrow" size={18} /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="reveal">
        <div className="section-title">
          <h2>ความรู้ใหม่และที่เพิ่งปรับปรุง</h2>
        </div>
        <nav className="filters-pill" aria-label="เลือกตามประเภท">
          <Link href="/search" prefetch={false} className="on">ทั้งหมด</Link>
          {SHORTCUTS.map(([v, t]) => <Link key={v} href={`/search?type=${v}`} prefetch={false}>{t}</Link>)}
        </nav>
        {latest.docs.length ? (
          <ul className="portfolio">
            {latest.docs.map((k) => (
              <li key={k.id}>
                <Link href={`/k/${k.shortId}`} prefetch={false} className="work">
                  <span className="work-img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/images/covers/cover-${k.type}.webp`} alt="" width={1200} height={900} loading="lazy" />
                  </span>
                  <span className="work-info">
                    <strong>{k.title}</strong>
                    <span>{k.summary}</span>
                    <span className="pills"><span className="pill type">{typeLabel(k.type)}</span><span className="pill">{levelLabel(k.accessLevel)}</span></span>
                    <KnowledgeMeta k={k} brief={stats.get(k.id)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/empty/empty-tasks.png" alt="" width={200} height={200} />
            <p>ยังไม่มีความรู้ที่คุณอ่านได้{user ? '' : ' เข้าสู่ระบบเพื่อดูความรู้ภายใน'}</p>
          </div>
        )}
      </section>
    </main>
  )
}
