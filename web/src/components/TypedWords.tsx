'use client'
import React, { useEffect, useState } from 'react'

/** พิมพ์ทีละคำรอบเดียวแล้วหยุดที่คำสุดท้าย โปรแกรมอ่านหน้าจอได้ยินครบทุกคำครั้งเดียว */
export function TypedWords({ words }: { words: string[] }) {
  const [text, setText] = useState(words[0])
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cut = (w: string) => [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(w)].map((s) => s.segment)
    const frames: [string, number][] = []
    words.forEach((w, i) => {
      const g = cut(w)
      if (i) g.forEach((_, n) => frames.push([g.slice(0, n + 1).join(''), 55]))
      if (i === words.length - 1) return
      frames.push([w, 1400])
      for (let n = g.length - 1; n >= 0; n--) frames.push([g.slice(0, n).join(''), 25])
    })
    let i = 0
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      if (i >= frames.length) return
      const [t, ms] = frames[i++]
      setText(t)
      timer = setTimeout(tick, ms)
    }
    timer = setTimeout(tick, 600)
    return () => clearTimeout(timer)
  }, [words])
  return (
    <>
      <span className="sr">{words.join(' ')}</span>
      <span className="typed" aria-hidden="true">{text || '​'}</span>
    </>
  )
}
