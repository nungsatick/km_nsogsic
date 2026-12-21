import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import * as oidc from 'openid-client'
import { getOidc } from '@/lib/keycloak'
import { appUrl, cookieOptions, LOGOUT, LOGOUT_PATH, openLogoutHint, openSession, SESSION } from '@/lib/session'

export async function GET() {
  const jar = await cookies()
  const [s, hint] = await Promise.all([
    openSession(jar.get(SESSION)?.value),
    openLogoutHint(jar.get(LOGOUT)?.value),
  ])
  jar.set(SESSION, '', cookieOptions(0))
  jar.set(LOGOUT, '', cookieOptions(0, LOGOUT_PATH))
  if (!s && !hint) return NextResponse.redirect(appUrl('/'))
  const scopedHint = hint && (!s || ('sid' in s && s.sid === hint.sid)) ? hint.idToken : undefined
  const idToken = s && 'idToken' in s ? s.idToken : scopedHint
  const config = await getOidc()
  return NextResponse.redirect(
    oidc.buildEndSessionUrl(config, {
      ...(idToken ? { id_token_hint: idToken } : { client_id: config.clientMetadata().client_id }),
      post_logout_redirect_uri: appUrl('/').href,
    }),
  )
}
