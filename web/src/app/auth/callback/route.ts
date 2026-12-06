import config from '@payload-config'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import * as oidc from 'openid-client'
import { getPayload } from 'payload'
import { getOidc } from '@/lib/keycloak'
import { appUrl, cookieOptions, FLOW, IDLE, open, safePath, sealSession, SESSION } from '@/lib/session'

type Flow = { verifier: string; state: string; nonce: string; next: string }

export async function GET(req: NextRequest) {
  const jar = await cookies()
  const flow = await open<Flow>('flow', jar.get(FLOW)?.value)
  jar.delete(FLOW)
  const payload = await getPayload({ config })
  const fail = (why: string) => {
    payload.logger.warn(`login failed: ${why}`)
    return NextResponse.redirect(appUrl('/auth/error'))
  }
  if (!flow) return fail('no flow cookie')
  try {
    const url = appUrl('/auth/callback')
    url.search = req.nextUrl.search
    const tokens = await oidc.authorizationCodeGrant(await getOidc(), url, {
      pkceCodeVerifier: flow.verifier,
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      idTokenExpected: true,
    })
    const sub = tokens.claims()!.sub
    const user = (await payload.find({ collection: 'users', where: { keycloakId: { equals: sub } }, limit: 1, depth: 0 })).docs[0]
    if (!user?.active) return fail('unknown or inactive account')
    await payload.update({ collection: 'users', id: user.id, data: { lastLoginAt: new Date().toISOString() }, context: { skipKeycloak: true } })
    await payload.create({ collection: 'audit_logs', data: { actor: user.id, channel: 'web', action: 'login', target: user.username } })
    const session = { uid: user.id, v: user.sessionVersion ?? 0, start: Math.floor(Date.now() / 1000), idToken: tokens.id_token! }
    jar.set(SESSION, await sealSession(session), cookieOptions(IDLE))
    return NextResponse.redirect(appUrl(safePath(flow.next)))
  } catch (e) {
    return fail(e instanceof Error ? `${e.name}: ${e.message}` : 'error')
  }
}
