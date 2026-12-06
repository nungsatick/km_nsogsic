import type { Payload } from 'payload'

/** ค่าตั้งต้น ใส่ลงฐานข้อมูลครั้งแรกด้วยคำสั่ง seed หลังจากนั้นแก้ในหลังบ้าน */
export const DEFAULT_SYNONYMS: string[][] = [
  ['บัญชีข้อมูล', 'data catalog', 'gdcatalog', 'ckan'],
  ['เมทาดาตา', 'เมตาดาตา', 'เมทาดาต้า', 'เมตาดาต้า', 'metadata', 'คำอธิบายข้อมูล'],
  ['สำนักงานสถิติแห่งชาติ', 'สสช', 'nso'],
  ['สำมะโน', 'census'],
  ['ชุดข้อมูล', 'dataset'],
  ['ธรรมาภิบาลข้อมูล', 'data governance'],
  ['ถอดบทเรียน', 'after action review', 'aar'],
]

export const tidy = (s: string) => s.replace(/[​-‍﻿]/g, '').replaceAll('ํา', 'ำ').replaceAll('เเ', 'แ')
export const cleanTerms = (v: unknown): string[] =>
  [...new Set((Array.isArray(v) ? v : []).map((t) => tidy(String(t)).replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean))]

// เก็บที่ globalThis เพราะ Next.js แยกสำเนาโมดูลตามหน้า
const store = globalThis as { __kmSynonyms?: { at: number; groups: string[][] } }
const TTL = 60_000

export const forgetSynonyms = () => {
  if (store.__kmSynonyms) store.__kmSynonyms.at = 0
}
export const currentSynonyms = () => store.__kmSynonyms?.groups ?? DEFAULT_SYNONYMS

export async function loadSynonyms(payload: Payload) {
  if (store.__kmSynonyms && Date.now() - store.__kmSynonyms.at < TTL) return
  const r = await payload.find({ collection: 'synonyms', where: { active: { equals: true } }, depth: 0, pagination: false })
  store.__kmSynonyms = { at: Date.now(), groups: r.docs.map((g) => g.terms ?? []).filter((t) => t.length > 1) }
}
