import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createSession, IDLE, loginCookies, LOGOUT, LOGOUT_PATH, MAX, openLogoutHint, openSession, REFRESH,
  seal, SESSION, sessionCookie, sessionTime,
} from '../src/lib/session'
import { proxy } from '../src/proxy'

const issued = 1_800_000_000
const setTime = (seconds: number) => vi.setSystemTime(seconds * 1000)
const request = (token: string, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost:3100/search', { headers: { Cookie: `${SESSION}=${token}`, ...headers } })

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('คุกกี้เซสชัน', () => {
  it('แยก ID token ไปไว้ในคุกกี้ logout ที่ผูกกับเซสชัน', async () => {
    setTime(issued)
    vi.stubEnv('APP_URL', 'https://km.example.test')
    const s = createSession(1, 2)
    const idToken = 'token'.repeat(250)
    const [session, logout] = await loginCookies(s, idToken)
    expect(session).toMatchObject({ name: SESSION, path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: IDLE })
    expect(logout).toMatchObject({ name: LOGOUT, path: LOGOUT_PATH, httpOnly: true, secure: true, sameSite: 'lax', maxAge: MAX })
    expect(session.value.length).toBeLessThan(300)
    expect(await openSession(session.value)).toMatchObject(s)
    expect(await openSession(session.value)).not.toHaveProperty('idToken')
    expect(await openLogoutHint(logout.value)).toMatchObject({ sid: s.sid, idToken })
    expect(await openSession(logout.value)).toBeNull()
  })

  it('ต่ออายุเฉพาะการใช้งานจริงหลังครบ 5 นาที', async () => {
    setTime(issued)
    const session = await sessionCookie(createSession(1, 2))
    setTime(issued + REFRESH - 1)
    expect((await proxy(request(session.value))).headers.has('set-cookie')).toBe(false)
    setTime(issued + REFRESH)
    const backgroundHeaders: Record<string, string>[] = [
      { 'next-router-prefetch': '1' }, { 'next-router-segment-prefetch': '/search' },
      { purpose: 'prefetch' }, { 'sec-purpose': 'prefetch;prerender' }, { 'next-action': 'action' },
    ]
    for (const headers of backgroundHeaders) {
      expect((await proxy(request(session.value, headers))).headers.has('set-cookie')).toBe(false)
    }
    const res = await proxy(request(session.value, { rsc: '1' }))
    const renewed = res.cookies.get(SESSION)
    expect(renewed?.maxAge).toBe(IDLE)
    expect(await openSession(renewed?.value)).toMatchObject({ uid: 1, v: 2, start: issued, seen: sessionTime() })
    expect(res.cookies.has(LOGOUT)).toBe(false)
  })

  it('หมดอายุเมื่อครบ IDLE และเมื่อครบอายุรวม แม้เพิ่งต่ออายุ', async () => {
    setTime(issued)
    const s = createSession(1, 2)
    const original = await sessionCookie(s)
    setTime(issued + IDLE)
    expect(await openSession(original.value)).toBeNull()
    setTime(issued + MAX - 90)
    const renewed = await sessionCookie(s)
    expect(renewed.maxAge).toBe(90)
    expect(await openSession(renewed.value)).not.toBeNull()
    setTime(issued + MAX)
    expect(await openSession(renewed.value)).toBeNull()
  })

  it('ย้ายคุกกี้เดิมไปใช้รูปแบบใหม่โดยนับอายุรวมจากเวลาเดิม', async () => {
    setTime(issued + MAX - 90)
    const old = await seal('session', { uid: 1, v: 2, start: issued, idToken: 'old-token' }, IDLE)
    const res = await proxy(request(old))
    const session = res.cookies.get(SESSION)
    const s = await openSession(session?.value)
    const hint = res.cookies.get(LOGOUT)
    expect(session?.maxAge).toBe(90)
    expect(hint).toMatchObject({ path: LOGOUT_PATH, maxAge: 90 })
    expect(s).not.toHaveProperty('idToken')
    expect(await openLogoutHint(hint?.value)).toMatchObject({ sid: s && 'sid' in s ? s.sid : undefined, idToken: 'old-token' })
  })
})
