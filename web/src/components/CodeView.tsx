'use client'
import React, { useState } from 'react'

export function CodeView({ code, label }: { code: string; label: string }) {
  const [msg, setMsg] = useState('')
  const copy = () =>
    navigator.clipboard.writeText(code).then(
      () => setMsg('คัดลอกแล้ว'),
      () => setMsg('คัดลอกไม่ได้'),
    )
  return (
    <figure className="code">
      <figcaption>
        <span>{label}</span>
        <button type="button" onClick={copy}>คัดลอก</button>
        <span role="status" className="sr">{msg}</span>
        {msg && <span aria-hidden="true">{msg}</span>}
      </figcaption>
      <pre tabIndex={0} aria-label={label}><code>{code}</code></pre>
    </figure>
  )
}
