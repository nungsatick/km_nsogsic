'use client'
import React from 'react'
import { createPortal } from 'react-dom'

/** วางรายการไว้ในแถบข้อมูลของ Payload ให้หน้าตาเหมือนรายการวันที่ */
const find = () => document.querySelector('.doc-controls__meta')
const watch = (change: () => void) => {
  const o = new MutationObserver(change)
  o.observe(document.body, { childList: true, subtree: true })
  return () => o.disconnect()
}

export function CreatorItem({ name }: { name: string }) {
  const list = React.useSyncExternalStore(watch, find, () => null)
  if (!list) return null
  return createPortal(
    <li className="doc-controls__list-item doc-controls__value-wrap" title={name}>
      <p className="doc-controls__label">ผู้สร้าง:&nbsp;</p>
      <p className="doc-controls__value">{name}</p>
    </li>,
    list,
  )
}
