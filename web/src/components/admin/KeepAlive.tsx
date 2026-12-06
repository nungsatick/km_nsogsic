'use client'
import { useEffect } from 'react'

const EVERY = 5 * 60_000

/** ต่ออายุ session ขณะพิมพ์หรือคลิกอยู่ ไม่ต่อถ้าเปิดหน้าทิ้งไว้ */
export function KeepAlive() {
  useEffect(() => {
    let last = Date.now()
    const ping = () => {
      if (Date.now() - last < EVERY) return
      last = Date.now()
      void fetch('/api/users/me', { cache: 'no-store' }).catch(() => {})
    }
    window.addEventListener('keydown', ping)
    window.addEventListener('pointerdown', ping)
    return () => {
      window.removeEventListener('keydown', ping)
      window.removeEventListener('pointerdown', ping)
    }
  }, [])
  return null
}
