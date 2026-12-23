'use client'
import { useEffect, useRef, useState } from 'react'
import type { officeScene } from './scene'
import type { CameraState } from './camera'
import { hallCapacity } from './hall'
import './office.css'
const views = [
  ['iso', 'มุมเฉียง'],
  ['top', 'ด้านบน'],
  ['front', 'ด้านหน้า'],
  ['walk', 'เดินชม'],
  ['ping', 'ปิงปอง'],
  ['cards', 'เกมการ์ด'],
] as const

export function VirtualOffice() {
  const canvas = useRef<HTMLCanvasElement>(null),
    tip = useRef<HTMLSpanElement>(null)
  const [engine, setEngine] = useState<ReturnType<typeof officeScene>>()
  const [paused, setPaused] = useState(false),
    [{ zoom, view, auto }, setCamera] = useState<CameraState>({
      zoom: 1,
      view: 'home',
      auto: false,
    }),
    [failed, setFailed] = useState(false)
  useEffect(() => {
    const el = canvas.current!
    let disposed = false,
      active: ReturnType<typeof officeScene> | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        import('./scene')
          .then(({ officeScene }) => {
            if (disposed) return
            active = officeScene(el, tip.current!, setCamera)
            setPaused(matchMedia('(prefers-reduced-motion: reduce)').matches)
            setEngine(active)
          })
          .catch((error) => {
            console.error('Office preview', error)
            if (!disposed) setFailed(true)
          })
      },
      { rootMargin: '300px' },
    )
    observer.observe(el)
    return () => {
      disposed = true
      observer.disconnect()
      active?.dispose()
    }
  }, [])
  useEffect(() => {
    engine?.update(paused)
  }, [engine, paused])
  return (
    <section className="gsic-office" id="office" aria-label="สำนักงานเสมือน ศย.">
      <div className="office-head">
        <div>
          <h2>GSIC Virtual Office</h2>
          <p>สำนักงานจำลอง 3 มิติ · 9 กลุ่มงาน · 63 คน</p>
        </div>
        <div className="office-tools">
          <button disabled={!engine} onClick={() => setPaused(!paused)}>
            {paused ? '▶ เล่นต่อ' : 'Ⅱ หยุดชั่วคราว'}
          </button>
          <button
            aria-label="ซูมออก"
            disabled={zoom <= 1}
            onClick={() => engine?.controls.scale(zoom - 0.5)}
          >
            −
          </button>
          <button aria-label="ดูผังทั้งหมด" onClick={() => engine?.controls.preset('home')}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            aria-label="ซูมเข้า"
            disabled={zoom >= 5}
            onClick={() => engine?.controls.scale(zoom + 0.5)}
          >
            +
          </button>
          <button
            aria-label="สลับเต็มจอ"
            onClick={(e) => {
              if (document.fullscreenElement) void document.exitFullscreen()
              else void e.currentTarget.closest('section')?.requestFullscreen?.()
            }}
          >
            ⛶
          </button>
        </div>
      </div>
      <div className="office-camera" role="group" aria-label="มุมกล้อง">
        {views.map(([id, label]) => (
          <button
            key={id}
            disabled={!engine}
            aria-pressed={view === id}
            onClick={() => engine?.controls.preset(id)}
          >
            {label}
          </button>
        ))}
        <button
          disabled={!engine}
          aria-pressed={view === 'hall'}
          title="ข้ามไปช่วงประชุมเต็มห้อง"
          onClick={() => engine?.meeting()}
        >
          ประชุมใหญ่ {hallCapacity} คน
        </button>
        <button disabled={!engine} onClick={() => engine?.controls.preset('home')}>
          ↺ รีเซ็ต
        </button>
        <button
          className="spin"
          disabled={!engine}
          aria-pressed={auto}
          onClick={() => engine?.controls.toggle()}
        >
          {auto ? 'Ⅱ หยุดหมุน' : '⟳ หมุนอัตโนมัติ'}
        </button>
      </div>
      <div className="office-view">
        <canvas tabIndex={0} ref={canvas} aria-label="ผังสำนักงานจำลองพร้อมกิจกรรมของบุคลากร 63 คน" />
        {!engine && <p>{failed ? 'ไม่สามารถแสดงผล 3 มิติบนอุปกรณ์นี้' : 'กำลังเตรียมสำนักงาน…'}</p>}
        <span ref={tip} hidden />
      </div>
      <div className="office-caption">
        <span>กิจกรรมจำลอง</span>{' '}
        {view === 'walk' ? (
          <>
            {' '}
            <button onClick={() => engine?.controls.pan(75, 0)}>← เดินซ้าย</button>
            <button onClick={() => engine?.controls.pan(-75, 0)}>เดินขวา →</button> ลากเพื่อหันมองรอบตัว
          </>
        ) : (
          <>
            <small className="office-mouse">
              ลากเพื่อหมุน 360° · ลากด้วยเมาส์ขวาเพื่อเลื่อนผัง · คลิกภาพแล้วใช้ลูกกลิ้งซูม
            </small>
            <small className="office-touch">ลากเพื่อหมุน 360° · ใช้สองนิ้วซูมและเลื่อนผัง</small>
          </>
        )}
      </div>
    </section>
  )
}
