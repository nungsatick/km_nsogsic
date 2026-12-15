import { APIError, type AuthStrategy, type CollectionConfig, type Endpoint, parseCookies } from 'payload'
import { adminField, adminOnly, hasRole, loggedIn, never } from '../access'
import { issueInvite, type Purpose } from '../lib/invites'
import * as kc from '../lib/keycloak'
import { ROLES } from '../lib/options'
import { openSession, SESSION } from '../lib/session'
import { audit } from './AuditLogs'

const byAdmin = { create: adminField, update: adminField }
const system = { create: () => false, update: () => false }

const keycloak: AuthStrategy = {
  name: 'keycloak',
  authenticate: async ({ headers, payload }) => {
    // คำขอจากเว็บอื่น (รวม port อื่นของ localhost) ใช้ session นี้ไม่ได้
    const origin = headers.get('origin')
    if (origin && origin !== process.env.APP_URL) return { user: null }
    const s = await openSession(parseCookies(headers).get(SESSION))
    if (!s) return { user: null }
    const user = await payload.findByID({ collection: 'users', id: s.uid, depth: 0, disableErrors: true })
    if (!user?.active || (user.sessionVersion ?? 0) !== s.v) return { user: null }
    return { user: { ...user, collection: 'users', _strategy: 'keycloak' } }
  },
}

const action = (path: string, run: (a: { req: Parameters<Endpoint['handler']>[0]; id: number; kcId: string; version: number }) => Promise<unknown>): Endpoint => ({
  path: `/:id/${path}`,
  method: 'post',
  handler: async (req) => {
    if (!hasRole(req.user, 'km-admin')) return Response.json({ error: 'เฉพาะผู้ดูแลระบบ' }, { status: 403 })
    const id = Number(req.routeParams?.id)
    const user = Number.isInteger(id) ? await req.payload.findByID({ collection: 'users', id, depth: 0, disableErrors: true }) : null
    if (!user?.keycloakId) return Response.json({ error: 'ไม่พบผู้ใช้' }, { status: 404 })
    const result = await run({ req, id, kcId: user.keycloakId, version: user.sessionVersion ?? 0 })
    await audit(req, `user.${path}`, user.username)
    return Response.json(result ?? { ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  },
})
type Ctx = Parameters<Parameters<typeof action>[1]>[0]
const invite = (purpose: Purpose) => async ({ req, id }: Ctx) => {
  const u = await req.payload.findByID({ collection: 'users', id, depth: 0 })
  if (!u.active) throw new APIError('บัญชีนี้ถูกปิดใช้งาน', 400, null, true)
  return issueInvite(req.payload, u, purpose, req.user?.id as number, req)
}
const endSessions = async ({ req, id, kcId, version }: Ctx) => {
  await req.payload.update({ collection: 'users', id, data: { sessionVersion: version + 1 }, context: { skipKeycloak: true }, req })
  await kc.logoutAll(kcId)
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'ผู้ใช้', plural: 'ผู้ใช้' },
  admin: { components: { beforeListTable: [{ path: '/components/admin/ListFilters#ListFilters', clientProps: { collection: 'users' } }] }, group: 'ระบบ', description: 'สร้างบัญชีแล้วออกลิงก์ activate ให้เจ้าตัวตั้งรหัสผ่านเอง', hidden: ({ user }) => !hasRole(user, 'km-admin'), useAsTitle: 'name', defaultColumns: ['name', 'username', 'role', 'unit', 'active', 'activatedAt'] },
  auth: { disableLocalStrategy: true, strategies: [keycloak] },
  access: {
    admin: ({ req }) => Boolean(req.user) && (req.user as { role?: string }).role !== 'reader',
    create: adminOnly,
    read: loggedIn,
    update: ({ req }) => hasRole(req.user, 'km-admin') || (req.user ? { id: { equals: req.user.id } } : false),
    delete: never,
  },
  endpoints: [
    action('activate-link', invite('activate')),
    action('reset-link', invite('reset')),
    action('reset-2fa', async (c) => {
      await kc.resetOtp(c.kcId)
      await endSessions(c)
    }),
    action('unlock', ({ kcId }) => kc.unlock(kcId).then(() => undefined)),
    action('logout-all', endSessions),
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, operation, context, req }) => {
        if (operation === 'update' && originalDoc) {
          const closing = data.active === false && originalDoc.active
          const demoting = data.role && data.role !== 'km-admin' && originalDoc.role === 'km-admin'
          if (closing || demoting) {
            const admins = await req.payload.count({ collection: 'users', where: { and: [{ role: { equals: 'km-admin' } }, { active: { equals: true } }, { id: { not_equals: originalDoc.id } }] }, req })
            if (!admins.totalDocs && originalDoc.role === 'km-admin') throw new APIError('ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน', 400, null, true)
          }
          if (closing) data.sessionVersion = (originalDoc.sessionVersion ?? 0) + 1
          if (!context.skipKeycloak && originalDoc.keycloakId && data.active !== undefined && data.active !== originalDoc.active) {
            await kc.setEnabled(originalDoc.keycloakId, Boolean(data.active))
            if (closing) await kc.logoutAll(originalDoc.keycloakId)
          }
        }
        if (operation === 'create' && !context.skipKeycloak) {
          try {
            data.keycloakId = await kc.createUser(data.username, data.name)
          } catch (e) {
            if (e instanceof kc.KeycloakError && e.status === 409) throw new APIError('username นี้มีในระบบยืนยันตัวตนแล้ว', 409, null, true)
            throw e
          }
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, context, req }) => {
        if (context.skipKeycloak) return
        if (operation === 'create') await audit(req, 'user.create', doc.username)
        else
          for (const f of ['role', 'active'] as const)
            if (doc[f] !== previousDoc?.[f]) await audit(req, `user.${f}`, `${doc.username}: ${previousDoc?.[f]} -> ${doc[f]}`)
      },
    ],
  },
  fields: [
    {
      name: 'username', label: 'Username', type: 'text', required: true, unique: true, index: true, access: { create: adminField, update: () => false },
      hooks: { beforeValidate: [({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)] },
      validate: (v: unknown) => /^[a-z0-9][a-z0-9._-]{2,49}$/.test(String(v ?? '')) || 'ใช้ a-z 0-9 . _ - ความยาว 3-50 ตัว',
    },
    { name: 'name', label: 'ชื่อ-สกุล', type: 'text', required: true },
    { name: 'role', label: 'บทบาท', type: 'select', required: true, defaultValue: 'reader', options: ROLES, access: byAdmin, admin: { components: { Cell: '/components/admin/Stage#TagCell' } } },
    { name: 'unit', label: 'กลุ่มงานหลัก', type: 'relationship', relationTo: 'units', access: byAdmin },
    { name: 'extraUnits', label: 'กลุ่มงานรอง', type: 'relationship', relationTo: 'units', hasMany: true, access: byAdmin },
    {
      name: 'active', label: 'สถานะบัญชี', type: 'checkbox', defaultValue: true, access: byAdmin,
      admin: { components: { Cell: '/components/admin/Stage#TagCell', Field: '/components/admin/AccountStatus#AccountStatus' } },
    },
    { name: 'activatedAt', label: 'เปิดใช้บัญชีเมื่อ', type: 'date', access: system, admin: { readOnly: true, position: 'sidebar', date: { displayFormat: 'd MMM yo HH:mm' } } },
    { name: 'lastLoginAt', label: 'เข้าระบบล่าสุด', type: 'date', access: { ...system, read: adminField }, admin: { readOnly: true, position: 'sidebar', date: { displayFormat: 'd MMM yo HH:mm' } } },
    { name: 'keycloakId', type: 'text', unique: true, index: true, admin: { hidden: true }, access: { ...system, read: () => false } },
    { name: 'sessionVersion', type: 'number', defaultValue: 0, admin: { hidden: true }, access: { ...system, read: () => false } },
    { name: 'actions', type: 'ui', admin: { position: 'sidebar', components: { Field: '/components/UserActions#UserActions' } } },
  ],
}
