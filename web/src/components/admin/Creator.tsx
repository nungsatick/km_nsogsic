import type { Payload } from 'payload'
import React from 'react'
import { idOf } from '../../access'
import { CreatorItem } from './CreatorItem'

/** ชื่อผู้สร้างเรื่อง ต่อท้าย "แก้ไขล่าสุดเมื่อ / ถูกสร้างเมื่อ" บนหัวหน้าแก้ไข
 *  ผู้สร้างคือเจ้าของในฉบับแรกสุด (ตั้งตอนสร้าง) เพราะทีม KM เปลี่ยนเจ้าของภายหลังได้ */
export async function Creator({ id, payload }: { id?: number | string; payload: Payload }) {
  if (id == null) return null
  const first = (
    await payload.findVersions({ collection: 'knowledge', where: { parent: { equals: id } }, sort: 'createdAt', limit: 1, depth: 0, overrideAccess: true })
  ).docs[0]
  const owner = idOf(first?.version?.owner) ?? idOf((await payload.findByID({ collection: 'knowledge', id, depth: 0, draft: true, overrideAccess: true })).owner)
  if (owner == null) return null
  const u = await payload.findByID({ collection: 'users', id: owner, depth: 0, overrideAccess: true, disableErrors: true })
  return u ? <CreatorItem name={u.name || u.username} /> : null
}
