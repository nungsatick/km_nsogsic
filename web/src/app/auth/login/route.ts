import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import * as oidc from 'openid-client'
import { getOidc } from '@/lib/keycloak'
import { appUrl, cookieOptions, FLOW, safePath, seal } from '@/lib/session'

export async function GET(req: NextRequest) {
  const config = await getOidc()
  const verifier = oidc.randomPKCECodeVerifier()
  const state = oidc.randomState()
  const nonce = oidc.randomNonce()
  const next = safePath(req.nextUrl.searchParams.get('next'))
  ;(await cookies()).set(FLOW, await seal('flow', { verifier, state, nonce, next }, 900), cookieOptions(900))
  return NextResponse.redirect(
    oidc.buildAuthorizationUrl(config, {
      redirect_uri: appUrl('/auth/callback').href,
      scope: 'openid',
      state,
      nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      ui_locales: 'th',
      prompt: 'login', // ยืนยันตัวตนและ OTP ใหม่ทุกครั้ง แม้ Keycloak ยังจำอยู่
    }),
  )
}
