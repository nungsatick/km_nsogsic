'use client'
import { useField } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'
import { ACCESS_HINTS, ACCESS_LEVELS, TYPE_HINTS, TYPES } from '@/lib/options'

type Item = { value: string; label: string; hint: string }

const LISTS: Record<string, Item[]> = {
  type: TYPES.map((t) => ({ value: t.value, label: t.label, hint: TYPE_HINTS[t.value] })),
  access: ACCESS_LEVELS.map((a) => ({ value: a.value, label: a.label, hint: ACCESS_HINTS[a.value] })),
}

/** คำอธิบายใต้ช่องตัวเลือก: ความหมายของค่าที่เลือก และรายการความหมายทุกตัวเลือก */
export const FieldHint = ({ path, list }: { path: string; list: 'type' | 'access' | 'category' }) => {
  const { value } = useField<unknown>({ path })
  const [cats, setCats] = useState<Item[]>([])
  useEffect(() => {
    if (list !== 'category') return
    const ctl = new AbortController()
    fetch('/api/categories?limit=100&depth=0&sort=name&select[name]=true&select[description]=true', { credentials: 'include', signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { docs: [] }))
      .then((d: { docs: { id: number | string; name: string; description?: string | null }[] }) =>
        setCats(d.docs.map((c) => ({ value: String(c.id), label: c.name, hint: c.description ?? '' }))),
      )
      .catch(() => {})
    return () => ctl.abort()
  }, [list])

  const items = list === 'category' ? cats : LISTS[list]
  const v = value && typeof value === 'object' && 'id' in value ? String((value as { id: unknown }).id) : value == null ? '' : String(value)
  const now = items.find((i) => i.value === v)
  if (!items.length) return null
  return (
    <div className="km-hint">
      {now?.hint && <p className="field-description">{now.hint}</p>}
      <details>
        <summary>ความหมายของแต่ละตัวเลือก</summary>
        <dl>
          {items.map((i) => (
            <React.Fragment key={i.value}>
              <dt>{i.label}</dt>
              <dd>{i.hint || '—'}</dd>
            </React.Fragment>
          ))}
        </dl>
      </details>
    </div>
  )
}
