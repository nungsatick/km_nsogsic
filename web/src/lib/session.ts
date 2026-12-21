import { createHash, randomUUID } from 'crypto'
import { EncryptJWT, jwtDecrypt } from 'jose'

export const SESSION = 'km_session'
export const LOGOUT = 'km_logout'
export const LOGOUT_PATH = '/auth/logout'
export const FLOW = 'km_oidc'
export const IDLE = 30 * 60 // ไม่ใช้งาน 30 นาที
export const MAX = 10 * 60 * 60 // อยู่ในระบบได้ไม่เกิน 10 ชั่วโมง
export const REFRESH = 5 * 60
export const sessionTime = () => Math.floor(Date.now() / 1000)

const key = (use: string) => createHash('sha256').update(`${use}:${process.env.PAYLOAD_SECRET}`).digest()

export const seal = (use: string, data: Record<string, unknown>, seconds: number, now = sessionTime()) =>
  new EncryptJWT(data).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).setExpirationTime(now + seconds).encrypt(key(use))

export async function open<T>(use: string, token?: string): Promise<T | null> {
  if (!token) return null
  try {
    return (await jwtDecrypt(token, key(use))).payload as T
  } catch {
    return null
  }
}

/** v = sessionVersion ของผู้ใช้ เพิ่มค่านี้แล้ว session เดิมทุกเครื่องหลุดทันที */
type SessionIdentity = { uid: number; v: number; start: number }
export type Session = SessionIdentity & { sid: string; seen: number }
type LegacySession = SessionIdentity & { idToken: string }
type LogoutHint = { sid: string; idToken: string }

export const createSession = (uid: number, v: number, start = sessionTime()): Session =>
  ({ uid, v, start, sid: randomUUID(), seen: start })

export async function openSession(token?: string) {
  const s = await open<Session | LegacySession>('session', token)
  return s && s.start + MAX > sessionTime() ? s : null
}

export const cookieOptions = (maxAge: number, path = '/') => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: (process.env.APP_URL ?? '').startsWith('https:'),
  path,
  maxAge,
})

export async function sessionCookie(s: Session, now = sessionTime()) {
  const ttl = Math.min(IDLE, s.start + MAX - now)
  const { uid, v, start, sid } = s
  return { name: SESSION, value: await seal('session', { uid, v, start, sid, seen: now }, ttl, now), ...cookieOptions(ttl) }
}

export async function loginCookies(s: Session, idToken: string, now = sessionTime()) {
  const ttl = s.start + MAX - now
  const [session, hint] = await Promise.all([
    sessionCookie(s, now),
    seal('logout', { sid: s.sid, idToken }, ttl, now),
  ])
  return [session, { name: LOGOUT, value: hint, ...cookieOptions(ttl, LOGOUT_PATH) }]
}

export const openLogoutHint = (token?: string) => open<LogoutHint>('logout', token)

/** ไปได้เฉพาะเส้นทางในเว็บนี้ */
export const safePath = (p: string | null) => (p && /^\/(?![/\\])[^\\\s]*$/.test(p) ? p : '/')
export const appUrl = (p: string) => new URL(p, process.env.APP_URL)
