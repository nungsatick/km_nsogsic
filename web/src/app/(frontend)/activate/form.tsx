'use client'
import React, { useState, useSyncExternalStore } from 'react'
import { Icon } from '@/components/Icon'
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES } from '@/lib/password-policy'

function readInvite() {
  const hash = window.location.hash.slice(1)
  if (!hash.startsWith('token=')) return { token: hash, username: '' }
  const params = new URLSearchParams(hash)
  return { token: params.get('token') ?? '', username: params.get('username') ?? '' }
}

function subscribeToInvite(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function PasswordInput({ id, label, describedBy }: { id: string; label: string; describedBy?: string }) {
  const [visible, setVisible] = useState(false)
  const toggleLabel = `${visible ? 'ซ่อน' : 'แสดง'}${label}`

  return (
    <div className="password-input">
      <input
        id={id}
        name={id}
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        minLength={PASSWORD_MIN_LENGTH}
        aria-describedby={describedBy}
        required
      />
      <button type="button" aria-label={toggleLabel} aria-controls={id} onClick={() => setVisible(!visible)}>
        <Icon name={visible ? 'eye-off' : 'eye'} size={20} />
      </button>
    </div>
  )
}

export function ActivateForm() {
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const invitedUsername = useSyncExternalStore(subscribeToInvite, () => readInvite().username, () => '')

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const invite = readInvite()
    if (f.get('password') !== f.get('confirm')) return setError('รหัสผ่านสองช่องไม่ตรงกัน')
    setBusy(true)
    setError('')
    const res = await fetch('/activate-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invite.token, username: invite.username || f.get('username'), password: f.get('password') }),
    }).catch(() => null)
    setBusy(false)
    if (res?.ok) {
      history.replaceState(null, '', '/activate')
      setDone(true)
    } else setError((await res?.json().catch(() => null))?.error ?? 'ระบบขัดข้อง ลองใหม่อีกครั้ง')
  }

  if (done)
    return (
      <>
        <p role="status">ตั้งรหัสผ่านเรียบร้อย ขั้นต่อไปเข้าสู่ระบบ ถ้ายังไม่เคยตั้ง 2FA ให้เปิดแอป Authenticator เตรียมสแกน QR</p>
        <a className="button" href="/auth/login">เข้าสู่ระบบ</a>
      </>
    )
  return (
    <form onSubmit={submit} className="form">
      <label htmlFor="username">ชื่อผู้ใช้ (Username)</label>
      <input key={invitedUsername} id="username" name="username" autoComplete="username" defaultValue={invitedUsername} readOnly={Boolean(invitedUsername)} required />
      <label htmlFor="password">รหัสผ่านใหม่</label>
      <PasswordInput id="password" label="รหัสผ่านใหม่" describedBy="rules" />
      <small id="rules">{PASSWORD_RULES}</small>
      <label htmlFor="confirm">ยืนยันรหัสผ่าน</label>
      <PasswordInput id="confirm" label="รหัสผ่านในช่องยืนยัน" />
      {error && <p role="alert" className="error">{error}</p>}
      <button className="button" disabled={busy}>บันทึกรหัสผ่าน</button>
    </form>
  )
}
