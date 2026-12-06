import config from '@payload-config'
import { getPayload } from 'payload'
import { issueInvite } from '../lib/invites'

// ใช้ครั้งเดียวตอนติดตั้ง: KM_ADMIN_USERNAME และ KM_ADMIN_NAME
const username = process.env.KM_ADMIN_USERNAME
const name = process.env.KM_ADMIN_NAME
const payload = await getPayload({ config })
if (!username || !name) {
  console.error('ตั้งค่า KM_ADMIN_USERNAME และ KM_ADMIN_NAME ก่อน')
  process.exit(1)
}
if ((await payload.count({ collection: 'users', where: { role: { equals: 'km-admin' } } })).totalDocs) {
  console.error('มีผู้ดูแลระบบแล้ว ให้ออกลิงก์จากหลังบ้าน')
  process.exit(1)
}
const u = await payload.create({ collection: 'users', data: { username, name, role: 'km-admin', active: true } })
const { url, expiresAt } = await issueInvite(payload, u.id, 'activate')
console.log(`\nลิงก์เปิดใช้บัญชี (ใช้ได้ครั้งเดียว หมดอายุ ${new Date(expiresAt).toLocaleString('th-TH')}):\n${url}\n`)
process.exit(0)
