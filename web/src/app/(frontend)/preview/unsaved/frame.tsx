'use client'
import React, { useEffect, useState } from 'react'
import { ArticleView, type ArticleKnowledge } from '@/components/ArticleView'

export function UnsavedArticle() {
  const [article, setArticle] = useState<ArticleKnowledge | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (window.parent === window) {
      setError(true)
      return
    }
    const origin = window.location.origin
    const controller = new AbortController()
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent || event.data?.kind !== 'km:preview-data') return
      window.removeEventListener('message', onMessage)
      void fetch('/preview/unsaved/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event.data.snapshot),
        signal: controller.signal,
      }).then(async (response) => {
        if (!response.ok) throw new Error('Preview request failed')
        const view: ArticleKnowledge = await response.json()
        if (!controller.signal.aborted) setArticle(view)
      }).catch(
        () => { if (!controller.signal.aborted) setError(true) },
      )
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') window.parent.postMessage('km:preview-close', origin)
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('keydown', onKey)
    window.parent.postMessage('km:preview-ready', origin)
    return () => {
      controller.abort()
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
