'use client'
import React from 'react'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/empty/error-500.png" alt="" width={260} height={260} />
      <h1>ระบบขัดข้อง</h1>
      <p>ลองใหม่อีกครั้ง ถ้ายังไม่ได้ติดต่อผู้ดูแลระบบ</p>
      <button className="button" onClick={reset}>ลองอีกครั้ง</button>
    </main>
  )
}
