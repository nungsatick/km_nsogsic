import type { Payload, TypedUser } from 'payload'
import type { Knowledge } from '@/payload-types'

export const BLUEPRINT_URL = '/references/blueprint'
// ลายนิ้วมือของไฟล์ต้นฉบับที่ MCP บันทึกเป็นแหล่งอ้างอิงของร่าง
const sourceRef = 'sha256:0c6e46391bf186dbdb9961f07c09c2e6ff8c17e4aa0c0efd7be41119d6d97b31'

export async function blueprintKnowledgeId(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'source_refs', where: { ref: { equals: sourceRef } }, limit: 1, depth: 0,
    select: { knowledge: true },
  })
  const knowledge = docs[0]?.knowledge
  return typeof knowledge === 'number' ? knowledge : knowledge?.id
}

export async function blueprintLink(payload: Payload, user: TypedUser | null, k: Pick<Knowledge, 'id' | 'accessLevel'>) {
  if (!user || k.accessLevel !== 'center') return undefined
  return (await blueprintKnowledgeId(payload)) === k.id ? BLUEPRINT_URL : undefined
}
