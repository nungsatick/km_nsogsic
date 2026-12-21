import { revokeToken } from '@/lib/apiTokens'
import { reply, withTokenOwner } from '../request'

export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withTokenOwner(req, async (payload, user) => {
    const { id } = await params
    const tokenId = Number(id)
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(tokenId))
      return reply({ error: 'รหัสโทเคนไม่ถูกต้อง' }, 400)

    const revoked = await revokeToken(payload, user, tokenId)
    return revoked ? reply({ ok: true }) : reply({ error: 'ไม่พบโทเคนที่เพิกถอนได้' }, 404)
  })
}
