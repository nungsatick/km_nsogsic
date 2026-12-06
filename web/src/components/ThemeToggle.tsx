'use client'
import React, { useState } from 'react'
import { Icon } from './Icon'

export type Theme = 'system' | 'light' | 'dark'
const OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: 'system', label: 'ตามระบบ', icon: 'system' },
  { value: 'light', label: 'โหมดสว่าง', icon: 'sun' },
  { value: 'dark', label: 'โหมดมืด', icon: 'moon' },
]

function applyTheme(t: Theme) {
  document.cookie = `km_theme=${t};path=/;max-age=31536000;samesite=lax`
  if (t === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', t)
  window.dispatchEvent(new Event('km-theme'))
}

export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial)
  const choose = (t: Theme) => {
    setTheme(t)
    applyTheme(t)
  }
  return (
    <div className="theme" role="group" aria-label="โหมดการแสดงผล">
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" aria-pressed={theme === o.value} aria-label={o.label} title={o.label} onClick={() => choose(o.value)}>
          <Icon name={o.icon} size={18} />
        </button>
      ))}
    </div>
  )
}
