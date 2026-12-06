import { redirect } from 'next/navigation'
import React from 'react'
import { getContext } from '@/lib/data'
import { ROLES } from '@/lib/options'

export const metadata = { title: 'โปรไฟล์' }

export default async function Me() {
  const { payload, user } = await getContext()
  if (!user) redirect('/auth/login?next=/me')
  const id = user.unit && (typeof user.unit === 'object' ? user.unit.id : user.unit)
  const unit = id ? await payload.findByID({ collection: 'units', id, depth: 0, disableErrors: true }) : null
  return (
    <main className="narrow">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/avatars/avatar-default.png" alt="" width={96} height={96} />
      <h1>{user.name}</h1>
      <p className="muted">
        {[user.username, ROLES.find((r) => r.value === user.role)?.label, unit?.abbr].filter(Boolean).join(' · ')}
      </p>
      <p><a className="button" href="/me/tokens">โทเคน MCP</a></p>
      <a className="button ghost" href="/auth/logout">ออกจากระบบ</a>
    </main>
  )
}
