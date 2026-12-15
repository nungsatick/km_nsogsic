'use client'
import { useDocumentInfo, useField } from '@payloadcms/ui'
import type { CheckboxFieldClientProps } from 'payload'
import React from 'react'

export function AccountStatus({ path, readOnly }: CheckboxFieldClientProps) {
  const { id, savedDocumentData } = useDocumentInfo()
  const { value, initialValue, setValue, disabled } = useField<boolean>({ path })
  const active = value !== false
  const savedActive = id ? (savedDocumentData?.active ?? initialValue) !== false : active
  const pending = Boolean(id) && active !== savedActive

  return (
    <div className="km-account-status" role="group" aria-label="สถานะบัญชี">
      <strong>สถานะบัญชี</strong>
      <div className="km-account-status__row">
        <span className="km-account-status__badge" data-active={savedActive} role="status">
          {savedActive ? 'ใช้งานอยู่' : 'ระงับอยู่'}
        </span>
        {!readOnly && (
          <button type="button" className="km-btn ghost km-account-status__action" data-suspend={active && !pending} disabled={disabled} onClick={() => setValue(!active)}>
            {pending ? 'ยกเลิกการเปลี่ยนสถานะ' : active ? 'ระงับบัญชี' : 'เปิดใช้งานบัญชี'}
          </button>
        )}
      </div>
      {pending && <p role="status">{active ? 'กด “บันทึก” เพื่อเปิดใช้งานบัญชี' : 'กด “บันทึก” เพื่อระงับบัญชีและให้ผู้ใช้ออกจากระบบทุกอุปกรณ์'}</p>}
    </div>
  )
}
