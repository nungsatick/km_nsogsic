import { NextResponse, type NextRequest } from 'next/server'
import { cookieOptions, IDLE, openSession, sealSession, SESSION } from './lib/session'

// ใช้หน้า login ของ Keycloak แทนของ Payload และต่ออายุ session เมื่อมีการใช้งาน
export async function proxy(req: NextRequest) {
  const p = req.nextUrl.pathname
  const to = (path: string) => NextResponse.redirect(new URL(path, process.env.APP_URL))
  if (p === '/admin/login' || p === '/admin/create-first-user' || p === '/admin/forgot') return to('/auth/login?next=/admin')
  if (p === '/admin/logout' || p === '/admin/logout-inactivity') return to('/auth/logout')
  const res = NextResponse.next()
  // ตั้งคุกกี้ใน server action ทำให้ Next.js โหลดหน้าใหม่ทับฟอร์มที่กำลังพิมพ์ (หลังบ้านต่ออายุผ่าน KeepAlive แทน)
  if (req.headers.has('next-action')) return res
  const s = await openSession(req.cookies.get(SESSION)?.value)
  if (s) res.cookies.set(SESSION, await sealSession({ uid: s.uid, v: s.v, start: s.start, idToken: s.idToken }), cookieOptions(IDLE))
  return res
}
export const config = { matcher: ['/((?!_next/|auth/|activate|favicon|images/|icon.svg).*)'] }
