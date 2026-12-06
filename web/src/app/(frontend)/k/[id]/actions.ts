'use server'
import { revalidatePath } from 'next/cache'
import { getContext, liveByShortId } from '@/lib/data'
import { saveRating } from '@/lib/stats'

export type RateState = { ok?: boolean; error?: string }
const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function rate(_: RateState, f: FormData): Promise<RateState> {
  const { payload, user } = await getContext()
  if (!user) return { error: 'เข้าสู่ระบบก่อนจึงให้คะแนนได้' }
  const k = await liveByShortId(payload, user, text(f, 'id'))
  if (!k) return { error: 'ไม่พบความรู้นี้ หรือคุณไม่มีสิทธิ์อ่าน' }
  if (k.stage === 'archived') return { error: 'ความรู้นี้เลิกใช้แล้ว ให้คะแนนไม่ได้' }
  const r = await saveRating(payload, k, Number(user.id), {
    stars: Number(text(f, 'stars')),
    reason: text(f, 'reason'),
    note: text(f, 'note'),
    reused: text(f, 'reused') === 'on',
    reuseContext: text(f, 'reuseContext'),
    timeSavedHours: text(f, 'timeSavedHours') === '' ? null : Number(text(f, 'timeSavedHours')),
  })
  if (!r.ok) return { error: r.error }
  revalidatePath(`/k/${k.shortId}`)
  return { ok: true }
}
