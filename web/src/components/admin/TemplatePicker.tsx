'use client'
import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'
import { TYPES } from '@/lib/options'
import { buildTemplate, freshIds, hasTemplate } from '@/lib/templates'
import { TEMPLATE_EVENT } from './TemplatePlugin'

type Node = { type?: string; text?: string; children?: Node[]; root?: Node }
const filled = (n?: Node | null): boolean =>
  Boolean(n && (n.type === 'block' || n.type === 'upload' || n.text?.trim() || filled(n.root) || n.children?.some(filled)))
const put = (body: unknown) => window.dispatchEvent(new CustomEvent(TEMPLATE_EVENT, { detail: body }))

/** ปุ่มที่ต้องยืนยันเมื่อมีเนื้อหาอยู่แล้ว */
function Apply({ text, label, get }: { text: (has: boolean) => string; label: string; get: () => Promise<unknown> | unknown }) {
  const body = useFormFields(([f]) => f.body?.value) as Node | null
  const [ask, setAsk] = useState(false)
  const [error, setError] = useState('')
  const has = filled(body)
  const apply = async () => {
    if (has && !ask) return setAsk(true)
    setAsk(false)
    setError('')
    try {
      put(await get())
    } catch {
      setError('โหลดแม่แบบไม่ได้ ลองใหม่อีกครั้ง')
    }
  }
  return (
    <div className="km-template">
      <span>{text(has)}</span>
      <button type="button" className={has ? 'km-btn ghost' : 'km-btn'} onClick={apply}>{ask ? 'ยืนยันแทนที่' : label}</button>
      {ask && <button type="button" className="km-btn ghost" onClick={() => setAsk(false)}>ยกเลิก</button>}
      {ask && <p role="status">เนื้อหาเดิมในช่องนี้จะหาย</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

/** ในหน้าเขียนความรู้: วางแม่แบบที่ทีม KM ดูแลตามประเภท */
export function TemplatePicker() {
  const type = useFormFields(([f]) => f.type?.value) as string | undefined
  const stage = useFormFields(([f]) => f.stage?.value)
  const [types, setTypes] = useState<string[] | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    fetch('/api/templates?where[active][equals]=true&limit=100&depth=0&select[type]=true', { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => setTypes(d.docs.map((t: { type: string }) => t.type)))
      .catch(() => {})
    return () => ac.abort()
  }, [])
  if (stage && stage !== 'draft') return null
  const name = TYPES.find((t) => t.value === type)?.label
  if (!type) return <div className="km-template"><span>เลือกประเภททางขวาเพื่อใช้แม่แบบ</span></div>
  if (!types?.includes(type)) return null
  return (
    <Apply
      key={type}
      label="ใช้แม่แบบ"
      text={(has) => (has ? `มีเนื้อหาอยู่แล้ว เปลี่ยนเป็นแม่แบบ “${name}” ได้` : `เริ่มเร็วด้วยแม่แบบ “${name}”`)}
      get={async () => {
        const r = await fetch(`/api/templates?where[type][equals]=${type}&where[active][equals]=true&limit=1&depth=0`)
        const body = r.ok ? (await r.json()).docs[0]?.body : null
        if (!body) throw new Error('no template')
        return freshIds(body)
      }}
    />
  )
}

/** ในหน้าแก้แม่แบบ: กลับไปใช้โครงเริ่มต้นของระบบ */
export function TemplateReset() {
  const { hasSavePermission } = useDocumentInfo()
  const type = useFormFields(([f]) => f.type?.value) as string | undefined
  if (!hasSavePermission || !type || !hasTemplate(type)) return null
  return <Apply key={type} label="ใช้โครงเริ่มต้น" text={() => 'โครงเริ่มต้นของระบบสำหรับประเภทนี้'} get={() => buildTemplate(type)} />
}
