import { NextResponse, type NextRequest } from 'next/server'
import { createSession, loginCookies, openSession, REFRESH, sessionCookie, SESSION, sessionTime } from './lib/session'

// ใช้หน้า login ของ Keycloak แทนของ Payload และต่ออายุ session เมื่อมีการใช้งาน
export async function proxy(req: NextRequest) {
  const p = req.nextUrl.pathname
  const to = (path: string) => NextResponse.redirect(new URL(path, process.env.APP_URL))
  if (p === '/admin/login' || p === '/admin/create-first-user' || p === '/admin/forgot') return to('/auth/login?next=/admin')
  if (p === '/admin/logout' || p === '/admin/logout-inactivity') return to('/auth/logout')
  const res = NextResponse.next()
  // ตั้งคุกกี้ใน server action ทำให้ Next.js โหลดหน้าใหม่ทับฟอร์มที่กำลังพิมพ์ (หลังบ้านต่ออายุผ่าน KeepAlive แทน)
  const headers = req.headers
  if (headers.has('next-action') || headers.has('next-router-prefetch') || headers.has('next-router-segment-prefetch')
    || /\bprefetch\b/i.test(`${headers.get('purpose') ?? ''} ${headers.get('sec-purpose') ?? ''}`)) return res
  const s = await openSession(req.cookies.get(SESSION)?.value)
  if (!s) return res
  const now = sessionTime()
  if ('idToken' in s) {
    // ย้ายคุกกี้เดิมเมื่อมีการใช้งานจริง โดยนับอายุรวมจากเวลาเข้าสู่ระบบเดิม
    for (const cookie of await loginCookies(createSession(s.uid, s.v, s.start), s.idToken, now)) res.cookies.set(cookie)
  } else if (now - s.seen >= REFRESH) {
    res.cookies.set(await sessionCookie(s, now))
  }
  return res
}
export const config = { matcher: ['/((?!_next/|auth/|activate|favicon|images/|icon.svg).*)'] }
