'use client'
import { useDocumentInfo, useForm } from '@payloadcms/ui'
import React, { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { currentBody } from './editorSnapshot'

const fields = ['title', 'summary', 'type', 'category', 'accessLevel', 'body', 'attachments', 'datasets', 'owner', 'ownerUnit', 'reviewDue'] as const

export function UnsavedPreview() {
  const { hasSavePermission } = useDocumentInfo()
  const { formRef, getData } = useForm()
  const [snapshot, setSnapshot] = useState<Record<string, unknown> | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const iframe = useRef<HTMLIFrameElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const heading = useId()

  useEffect(() => {
    if (!snapshot) return
    const panel = dialog.current
    panel?.showModal()
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframe.current?.contentWindow) return
      if (event.data === 'km:preview-ready') {
        iframe.current?.contentWindow?.postMessage({ kind: 'km:preview-data', snapshot }, window.location.origin)
      }
      if (event.data === 'km:preview-close') panel?.close()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [snapshot])

  if (!hasSavePermission) return null

  return (
    <>
      <button ref={trigger} type="button" className="km-btn ghost km-preview-open" onClick={() => {
        const data = getData()
        setSnapshot({
          ...Object.fromEntries(fields.map((field) => [field, data[field]])),
          body: currentBody(formRef.current) ?? data.body,
        })
      }}>ดูตัวอย่างก่อนบันทึก</button>
      {snapshot && createPortal(
        <dialog ref={dialog} className="km-preview-panel" aria-labelledby={heading} onClose={() => {
          setSnapshot(null)
          trigger.current?.focus()
        }}>
          <div className="km-preview-panel__header">
            <div>
              <h2 id={heading}>ดูตัวอย่างก่อนบันทึก</h2>
              <p>แสดงเนื้อหาจากฟอร์มที่กำลังเขียน</p>
            </div>
            <button type="button" className="km-btn ghost" onClick={() => dialog.current?.close()} autoFocus>ปิดตัวอย่าง</button>
          </div>
          <iframe ref={iframe} src="/preview/unsaved" title="ตัวอย่างบทความบนหน้าเว็บ" />
        </dialog>,
        document.body,
      )}
    </>
  )
}
