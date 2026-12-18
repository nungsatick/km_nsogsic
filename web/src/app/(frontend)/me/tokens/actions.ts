'use server'
import { revalidatePath } from 'next/cache'
import { CONTINUOUS, issueToken, revokeToken } from '@/lib/apiTokens'
import { getContext } from '@/lib/data'

export type State = { token?: string; error?: string }
const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')
const me = async () => {
  const { payload, user } = await getContext()
  return { payload, user: user && (await payload.findByID({ collection: 'users', id: user.id, depth: 0 })) }
}

export async function create(_: State, f: FormData): Promise<State> {
  const { payload, user } = await me()
  if (!user) return { error: 'เข้าสู่ระบบใหม่แล้วลองอีกครั้ง' }
  const duration = text(f, 'days')
  const r = await issueToken(payload, user, text(f, 'name'), duration === CONTINUOUS ? CONTINUOUS : Number(duration), text(f, 'scope') === 'draft' ? 'draft' : 'read')
  if (!r.ok) return { error: r.error }
  revalidatePath('/me/tokens')
  return { token: r.token }
}

export async function revoke(f: FormData) {
  const { payload, user } = await me()
  const id = Number(text(f, 'id'))
  if (user && Number.isInteger(id)) await revokeToken(payload, user, id)
  revalidatePath('/me/tokens')
}
