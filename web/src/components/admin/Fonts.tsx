import { IBM_Plex_Sans_Thai } from 'next/font/google'
import React from 'react'
import { DateLocale } from './DateLocale'
import { KeepAlive } from './KeepAlive'

const body = IBM_Plex_Sans_Thai({ subsets: ['thai', 'latin'], weight: ['400', '600'] })

/** ฟอนต์ไทยไม่มีหัวเดียวกับหน้าเว็บ ไฟล์ฟอนต์ถูกเก็บไว้ในระบบตอน build */
export const Fonts = ({ children }: { children?: React.ReactNode }) => (
  <>
    {/* ตั้งที่ html เพราะหน้าต่างซ้อนและเมนูป๊อปอัปอยู่นอกกล่องนี้ */}
    <style>{`:root { --km-font: ${body.style.fontFamily} }`}</style>
    <DateLocale />
    <KeepAlive />
    {children}
  </>
)
