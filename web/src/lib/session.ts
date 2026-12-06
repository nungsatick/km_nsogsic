import { createHash } from 'crypto'
import { EncryptJWT, jwtDecrypt } from 'jose'

export const SESSION = 'km_session'
export const FLOW = 'km_oidc'
export const IDLE = 30 * 60 // ไม่ใช้งาน 30 นาที
export const MAX = 10 * 60 * 60 // อยู่ในระบบได้ไม่เกิน 10 ชั่วโมง

const key = (use: string) => createHash('sha256').update(`${use}:${process.env.PAYLOAD_SECRET}`).digest()

export const seal = (use: string, data: Record<string, unknown>, seconds: number) =>
  new EncryptJWT(data).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).setExpirationTime(Math.floor(Date.now() / 1000) + seconds).encrypt(key(use))

export async function open<T>(use: string, token?: string): Promise<T | null> {
  if (!token) return null
  try {
    return (await jwtDecrypt(token, key(use))).payload as T
  } catch {
    return null
  }
}

/** v = sessionVersion ของผู้ใช้ เพิ่มค่านี้แล้ว session เดิมทุกเครื่องหลุดทันที */
export type Session = { uid: number; v: number; start: number; idToken: string }

export const sealSession = (s: Session) => seal('session', s, Math.min(IDLE, Math.max(1, s.start + MAX - Math.floor(Date.now() / 1000))))
export const openSession = (token?: string) => open<Session>('session', token)

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: (process.env.APP_URL ?? '').startsWith('https:'),
  path: '/',
  maxAge,
})

/** ไปได้เฉพาะเส้นทางในเว็บนี้ */
export const safePath = (p: string | null) => (p && /^\/(?![/\\])[^\\\s]*$/.test(p) ? p : '/')
export const appUrl = (p: string) => new URL(p, process.env.APP_URL)
