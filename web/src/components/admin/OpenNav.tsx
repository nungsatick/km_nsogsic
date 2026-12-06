'use client'
import { useNav } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

const KEY = 'km-nav-closed'

/** Payload พับเมนูบนจอกว้างไม่เกิน 1440px จึงเปิดให้ตั้งแต่ 1025px และจำไว้ถ้าผู้ใช้พับเอง */
export function OpenNav() {
  const { navOpen, setNavOpen } = useNav()
  const pathname = usePathname()
  const ready = useRef(false)
  useEffect(() => {
    const wide = matchMedia('(min-width: 1025px)').matches
    const t = setTimeout(() => {
      if (wide && localStorage.getItem(KEY) !== '1') setNavOpen(true)
      setTimeout(() => (ready.current = wide), 300)
    }, 50)
    return () => {
      clearTimeout(t)
      ready.current = false
    }
  }, [setNavOpen])
  useEffect(() => {
    if (ready.current && matchMedia('(min-width: 1025px)').matches) localStorage.setItem(KEY, navOpen ? '0' : '1')
  }, [navOpen])
  // พับแล้วเหลือแถบไอคอนบนจอกว้าง Payload ใส่ inert ไว้จึงต้องเอาออก และใส่ชื่อเมนูเป็น tooltip
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('aside.nav')
    if (!nav) return
    const wide = matchMedia('(min-width: 1025px)')
    const sync = () => {
      nav.inert = !navOpen && !wide.matches
      for (const a of nav.querySelectorAll<HTMLElement>('.nav__link, .km-nav__new, .km-nav__brand')) {
        if (navOpen) a.removeAttribute('title')
        else a.title = a.getAttribute('aria-label') ?? (a.classList.contains('km-nav__brand') ? 'GSIC Knowledge Hub' : a.textContent ?? '')
      }
    }
    sync()
    wide.addEventListener('change', sync)
    return () => wide.removeEventListener('change', sync)
  }, [navOpen, pathname])
  return null
}
