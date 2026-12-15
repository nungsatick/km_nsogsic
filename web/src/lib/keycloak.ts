import * as oidc from 'openid-client'

const issuer = () => new URL(`${process.env.KEYCLOAK_URL}/realms/${process.env.KEYCLOAK_REALM}`)
const insecure = () => (issuer().protocol === 'http:' ? { execute: [oidc.allowInsecureRequests] } : undefined) // localhost เท่านั้น

let appConfig: Promise<oidc.Configuration> | undefined
export const getOidc = () =>
  (appConfig ??= oidc.discovery(issuer(), 'km-app', process.env.KEYCLOAK_CLIENT_SECRET, undefined, insecure()).catch((e) => {
    appConfig = undefined
    throw e
  }))

let cached: { token: string; exp: number } | undefined
async function adminToken() {
  if (cached && cached.exp > Date.now() + 10_000) return cached.token
  const c = await oidc.discovery(issuer(), 'km-admin-api', process.env.KEYCLOAK_ADMIN_CLIENT_SECRET, undefined, insecure())
  const t = await oidc.clientCredentialsGrant(c)
  cached = { token: t.access_token, exp: Date.now() + (t.expires_in ?? 60) * 1000 }
  return cached.token
}

export class KeycloakError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${process.env.KEYCLOAK_URL}/admin/realms/${process.env.KEYCLOAK_REALM}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await adminToken()}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const t = await res.json().catch(() => ({}))
    throw new KeycloakError(res.status, t.error_description || t.errorMessage || t.error || res.statusText)
  }
  return res
}

/** สร้างผู้ใช้ที่ยังไม่มีรหัสผ่าน จึง login ไม่ได้จนกว่าจะเปิดลิงก์ activate */
export async function createUser(username: string, name: string) {
  const res = await api('POST', '/users', { username, firstName: name, enabled: true, requiredActions: ['CONFIGURE_TOTP'] })
  return res.headers.get('location')!.split('/').pop()!
}
export const deleteUser = (id: string) => api('DELETE', `/users/${id}`)
export const setEnabled = (id: string, enabled: boolean) => api('PUT', `/users/${id}`, { enabled })
export const setPassword = (id: string, value: string) =>
  api('PUT', `/users/${id}/reset-password`, { type: 'password', value, temporary: false })
export const logoutAll = (id: string) => api('POST', `/users/${id}/logout`)
export const unlock = (id: string) => api('DELETE', `/attack-detection/brute-force/users/${id}`)
export async function resetOtp(id: string) {
  const creds: { id: string; type: string }[] = await (await api('GET', `/users/${id}/credentials`)).json()
  for (const c of creds) if (c.type === 'recovery-authn-codes' || c.type === 'otp') await api('DELETE', `/users/${id}/credentials/${c.id}`)
  await api('PUT', `/users/${id}`, { requiredActions: ['CONFIGURE_TOTP'] })
}
