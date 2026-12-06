import Link from 'next/link'
import React from 'react'

export default function NotFound() {
  return (
    <main className="empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/empty/error-404.png" alt="" width={260} height={260} />
      <h1>ไม่พบหน้านี้</h1>
      <p>ลิงก์อาจผิด หรือคุณไม่มีสิทธิ์อ่าน ลองเข้าสู่ระบบก่อน</p>
      <Link className="button" href="/">กลับหน้าแรก</Link>
    </main>
  )
}
