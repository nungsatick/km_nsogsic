import type { Payload } from 'payload'
import { TYPES } from './options'
import { DEFAULT_SYNONYMS } from './synonyms'
import { buildTemplate } from './templates'

export const UNITS: [string, string][] = [
  ['บห', 'ฝ่ายบริหารงานทั่วไป'],
  ['กบภ', 'กลุ่มบูรณาการข้อมูลระบบภารกิจ'],
  ['กมส', 'กลุ่มมาตรฐานการแลกเปลี่ยนสถิติภาครัฐ'],
  ['กบท', 'กลุ่มบูรณาการข้อมูลระดับพื้นที่'],
  ['กคร', 'กลุ่มคลังข้อมูลกลางภาครัฐ'],
  ['กจร', 'กลุ่มบริหารจัดการระบบบัญชีข้อมูลภาครัฐ'],
  ['กวจ', 'กลุ่มวิจัยและพัฒนา'],
  ['กพจ', 'กลุ่มพัฒนาระบบงานจัดเก็บข้อมูล'],
  ['กคส', 'กลุ่มพัฒนาระบบคลังข้อมูลสถิติ'],
]

// [รหัส, ชื่อ, คำอธิบาย, กลุ่มเจ้าของ, กลุ่มร่วมดูแล] เป็นร่าง ต้องยืนยันกับหัวหน้ากลุ่ม
export const CATEGORIES: [string, string, string, string, string[]][] = [
  ['stat-exchange', 'มาตรฐานการแลกเปลี่ยนสถิติ', 'SDMX, metadata, รหัสมาตรฐาน', 'กมส', []],
  ['data-catalog', 'บัญชีข้อมูลภาครัฐ', 'CKAN / gdcatalog, federation', 'กจร', []],
  ['data-hub', 'คลังข้อมูลกลางและการแบ่งปันสถิติ', 'Statistics Sharing Hub, StatHub', 'กคร', ['กคส']],
  ['mission-data', 'บูรณาการข้อมูลระบบภารกิจ', 'การเชื่อมข้อมูลระบบงานของหน่วยงาน', 'กบภ', []],
  ['area-data', 'บูรณาการข้อมูลระดับพื้นที่', 'ข้อมูลจังหวัดและกลุ่มจังหวัด', 'กบท', []],
  ['collection-systems', 'ระบบงานจัดเก็บข้อมูล', 'ระบบสำรวจ, ประสานภูมิภาค', 'กพจ', []],
  ['research-governance', 'วิจัย นโยบาย และธรรมาภิบาลข้อมูล', 'EA, นโยบายข้อมูล, ความมั่นคงปลอดภัย, PDPA', 'กวจ', []],
  ['general-admin', 'บริหารงานทั่วไป', 'งบประมาณ, จัดซื้อจัดจ้าง, สารบรรณ', 'บห', []],
]

/** เพิ่มเฉพาะรายการที่ยังไม่มี ไม่เขียนทับสิ่งที่แก้ในหลังบ้าน */
export async function seed(payload: Payload) {
  const ids: Record<string, number> = {}
  let created = 0
  for (const [i, [code, name]] of UNITS.entries()) {
    const found = (await payload.find({ collection: 'units', where: { code: { equals: code } }, limit: 1 })).docs[0]
    const doc =
      found ?? (await payload.create({ collection: 'units', data: { code, name, abbr: `${code}.ศย.`, order: i + 1, active: true } }))
    if (!found) created++
    ids[code] = doc.id
  }
  for (const [i, [slug, name, description, owner, support]] of CATEGORIES.entries()) {
    const found = await payload.count({ collection: 'categories', where: { slug: { equals: slug } } })
    if (found.totalDocs) continue
    await payload.create({
      collection: 'categories',
      data: { slug, name, description, ownerUnit: ids[owner], supportUnits: support.map((s) => ids[s]), order: i + 1 },
    })
    created++
  }
  for (const t of TYPES) {
    if ((await payload.count({ collection: 'templates', where: { type: { equals: t.value } } })).totalDocs) continue
    await payload.create({ collection: 'templates', data: { name: t.label, type: t.value as never, active: true, body: buildTemplate(t.value) as never } })
    created++
  }
  if (!(await payload.count({ collection: 'synonyms' })).totalDocs)
    for (const terms of DEFAULT_SYNONYMS) {
      await payload.create({ collection: 'synonyms', data: { terms, active: true } })
      created++
    }
  return created
}
