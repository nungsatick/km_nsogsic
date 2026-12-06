'use client'
import React, { useEffect, useRef } from 'react'

/** ตัวเลขวิ่งครั้งเดียวเมื่อเลื่อนมาถึง HTML จากเซิร์ฟเวอร์เป็นค่าจริงเสมอ */
export function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const step = (now: number) => {
        const p = Math.min(Math.max((now - t0) / 1200, 0), 1)
        el.textContent = String(Math.round(to * (1 - (1 - p) ** 3)))
        if (p < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(frame)
      el.textContent = String(to)
    }
  }, [to])
  return (
    <>
      <span className="sr">{to}</span>
      <span ref={ref} aria-hidden="true">{to}</span>
    </>
  )
}
