import { createHash, randomBytes } from 'crypto'
import type { Payload, PayloadRequest } from 'payload'
import type { User } from '../payload-types'
import { KeycloakError, logoutAll, setPassword } from './keycloak'
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES } from './password-policy'

const hash = (t: string) => createHash('sha256').update(t).digest('hex')
const HOURS = { activate: 72, reset: 24 }
export type Purpose = keyof typeof HOURS

/** ออกลิงก์ใหม่ ลิงก์เก่าของบัญชีนั้นใช้ไม่ได้ทันที เก็บเฉพาะ hash */
export async function issueInvite(payload: Payload, user: Pick<User, 'id' | 'username'>, purpose: Purpose, createdBy?: number, req?: PayloadRequest) {
  const userId = user.id
  const now = new Date()
  await payload.update({ collection: 'invites', where: { and: [{ user: { equals: userId } }, { usedAt: { exists: false } }] }, data: { usedAt: now.toISOString(), outcome: 'replaced' }, req })
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(now.getTime() + HOURS[purpose] * 3600_000).toISOString()
  await payload.create({ collection: 'invites', data: { user: userId, purpose, tokenHash: hash(token), expiresAt, createdBy, attempts: 0 }, req })
  // ใช้ fragment เพื่อให้ token และ username ไม่อยู่ใน URL ที่เว็บเซิร์ฟเวอร์ได้รับ
  const fragment = purpose === 'activate' ? new URLSearchParams({ token, username: user.username }).toString() : token
  return { url: `${process.env.APP_URL}/activate#${fragment}`, expiresAt }
}

type Pool = { query: (q: string, v: unknown[]) => Promise<{ rows: { id: number; user_id: number; purpose: Purpose }[] }> }

export async function redeemInvite(payload: Payload, token: string, username: string, password: string) {
  const invalidPassword = { ok: false as const, error: `รหัสผ่านไม่ผ่านเงื่อนไข ต้องมี${PASSWORD_RULES} และแตกต่างจากชื่อผู้ใช้` }
  if (password.length < PASSWORD_MIN_LENGTH) return invalidPassword
  const pool = (payload.db as unknown as { pool: Pool }).pool
  const bad = { ok: false as const, error: 'ลิงก์ใช้ไม่ได้ หมดอายุ หรือ username ไม่ตรง ติดต่อผู้ดูแลระบบเพื่อขอลิงก์ใหม่' }
  // จองลิงก์แบบ atomic กันการใช้พร้อมกันสองครั้ง และนับครั้งที่ลอง (เกิน 5 ใช้ไม่ได้)
  const { rows } = await pool.query(
    `update invites set used_at = now(), attempts = attempts + 1
     where token_hash = $1 and used_at is null and expires_at > now() and attempts < 5 returning id, user_id, purpose`,
    [hash(token)],
  )
  const inv = rows[0]
  if (!inv) return bad
  const release = () => pool.query('update invites set used_at = null where id = $1', [inv.id])
  try {
    const user = await payload.findByID({ collection: 'users', id: inv.user_id, depth: 0 })
    if (!user.active || user.username !== username.trim().toLowerCase()) {
      await release()
      return bad
    }
    await setPassword(user.keycloakId!, password)
    await logoutAll(user.keycloakId!)
    await payload.update({ collection: 'users', id: user.id, data: { sessionVersion: (user.sessionVersion ?? 0) + 1, activatedAt: user.activatedAt ?? new Date().toISOString() }, context: { skipKeycloak: true } })
    await payload.update({ collection: 'invites', id: inv.id, data: { outcome: 'used' } })
    return { ok: true as const }
  } catch (e) {
    await release()
    if (e instanceof KeycloakError && e.status === 400)
      return invalidPassword
    throw e
  }
}
