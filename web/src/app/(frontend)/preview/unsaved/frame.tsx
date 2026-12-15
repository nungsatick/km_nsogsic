'use client'
import React, { useEffect, useState } from 'react'
import { ArticleView, type ArticleKnowledge } from '@/components/ArticleView'
import { loadUnsavedArticle } from './load'

export function UnsavedArticle() {
  const [article, setArticle] = useState<ArticleKnowledge | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (window.parent === window) {
      setError(true)
      return
    }
    const origin = window.location.origin
    let active = true
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent || event.data?.kind !== 'km:preview-data') return
      window.removeEventListener('message', onMessage)
      const document = new Blob([JSON.stringify(event.data.snapshot)], { type: 'application/json' })
      void loadUnsavedArticle(document).then(
        (view) => { if (active) setArticle(view) },
        () => { if (active) setError(true) },
      )
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') window.parent.postMessage('km:preview-close', origin)
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('keydown', onKey)
    window.parent.postMessage('km:preview-ready', origin)
    return () => {
      active = false
      window.removeEventListener('message', onMessage)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div className="unsaved-article" onClickCapture={(event) => {
      // ลิงก์ในตัวอย่างใช้แสดงหน้าตา ป้องกันการออกจากหน้า iframe ขณะกำลังตรวจร่าง
      if (event.target instanceof Element && event.target.closest('a')) event.preventDefault()
    }}>
      {error ? <p className="note" role="alert">เปิดตัวอย่างไม่ได้ ลองปิดแผงแล้วเปิดใหม่จากหน้าเขียนความรู้</p>
        : article ? <ArticleView k={article} /> : <p className="muted" role="status">กำลังแสดงตัวอย่าง…</p>}
    </div>
  )
}
