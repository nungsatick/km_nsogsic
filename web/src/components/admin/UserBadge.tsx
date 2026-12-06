'use client'
import { useAuth } from '@payloadcms/ui'
import React from 'react'
import { ROLES } from '@/lib/options'

/** ชื่อ บทบาท และไอคอนผู้ใช้ มุมบนขวา */
export function UserBadge() {
  const { user } = useAuth()
  const name = String(user?.name ?? '')
  return (
    <span className="km-user">
      <span className="km-user__text"><b>{name}</b><small>{ROLES.find((r) => r.value === user?.role)?.label}</small></span>
      <span className="km-user__icon" aria-hidden="true">{name.replace(/^[เแโใไ]/, '').slice(0, 1)}</span>
    </span>
  )
}
