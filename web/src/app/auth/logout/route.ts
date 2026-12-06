import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import * as oidc from 'openid-client'
import { getOidc } from '@/lib/keycloak'
import { appUrl, openSession, SESSION } from '@/lib/session'

export async function GET() {
  const jar = await cookies()
  const s = await openSession(jar.get(SESSION)?.value)
  jar.delete(SESSION)
  if (!s) return NextResponse.redirect(appUrl('/'))
  return NextResponse.redirect(
    oidc.buildEndSessionUrl(await getOidc(), { id_token_hint: s.idToken, post_logout_redirect_uri: appUrl('/').href }),
  )
}
