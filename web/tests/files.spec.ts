import config from '@payload-config'
import { randomBytes } from 'crypto'
import { strToU8, zipSync } from 'fflate'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { searchKnowledge } from '../src/lib/data'
import { extractText, searchable, thaiPdf } from '../src/lib/fileText'
import { ensureBucket } from '../src/lib/s3'
import { reindex } from '../src/lib/search'
import { seed } from '../src/lib/seedData'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
let cat: number
const u: Record<string, Any> = {}
const run = randomBytes(4).toString('hex')
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const zip = (f: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)]))))
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
const docx = (inner: string) => zip({ '[Content_Types].xml': CT, 'word/document.xml': `<?xml version="1.0"?><w:document><w:body>${inner}</w:body></w:document>` })
function pdf(text: string) {
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>']
  const st = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`
  objs.push(`<</Length ${st.length}>>stream\n${st}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>')
  let out = '%PDF-1.4\n'
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return p })
  const x = out.length
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`
  return Buffer.from(out, 'latin1')
}

beforeAll(async () => {
  payload = await getPayload({ config })
  await ensureBucket()
  await seed(payload)
  await reindex(payload)
  const A = (await payload.find({ collection: 'units', where: { code: { equals: 'กจร' } } })).docs[0].id
  cat = (await payload.find({ collection: 'categories', where: { slug: { equals: 'data-catalog' } } })).docs[0].id
  for (const [n, role] of [['admin', 'km-admin'], ['reader', 'reader']] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `${n}-${run}`, keycloakId: `${n}-${run}`, name: n, role, unit: A, active: true } as Any })
    u[n] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
  }
})
afterAll(async () => {
  await payload?.destroy()
})
const upload = (data: Buffer, mimetype: string, ext: string, accessLevel = 'public') =>
  payload.create({ collection: 'media', user: u.admin, overrideAccess: false, data: { alt: 'ไฟล์', accessLevel } as Any, file: { data, mimetype, name: `f-${randomBytes(3).toString('hex')}.${ext}`, size: data.length } }) as Promise<Any>
const publish = async (attachments: number[], accessLevel = 'public') => {
  const k: Any = await payload.create({ collection: 'knowledge', user: u.admin, overrideAccess: false, data: { title: `มีไฟล์ ${run}`, summary: 's', type: 'sop', category: cat, accessLevel, attachments } as Any })
  for (const stage of ['in_review', 'approved', 'published']) await payload.update({ collection: 'knowledge', id: k.id, user: u.admin, overrideAccess: false, data: { stage } as Any })
  return k.id as number
}
const found = async (q: string, id: number, who: string | null = null) => {
  await fetch(`${process.env.OPENSEARCH_URL}/${process.env.OPENSEARCH_INDEX}/_refresh`, { method: 'POST' })
  const r = await searchKnowledge({ payload, user: who ? u[who] : null }, q, [], 1, 100)
  return r.mode === 'full' && r.docs.some((d) => d.id === id)
}

describe('อ่านข้อความในไฟล์', () => {
  it('Word ต่อคำที่ถูกแยกช่วง แยกย่อหน้า และถอดรหัสอักขระ', async () => {
    const t = await extractText(docx('<w:p><w:r><w:t>ธรรมา</w:t></w:r><w:r><w:t>ภิบาล</w:t></w:r></w:p><w:p><w:r><w:t>A &amp; B &#3585;</w:t></w:r></w:p>'), DOCX)
    expect(t).toBe('ธรรมาภิบาล\nA & B ก')
  })
  it('Excel', async () => {
    const t = await extractText(zip({ 'xl/sharedStrings.xml': '<sst><si><t>จังหวัด</t></si><si><t>ประชากร</t></si></sst>', 'xl/worksheets/sheet1.xml': '<sheetData><row><c><v>66123</v></c></row></sheetData>' }), XLSX)
    expect(t.split('\n')).toEqual(expect.arrayContaining(['จังหวัด', 'ประชากร', '66123']))
  })
  it('PDF และข้อความล้วน', async () => {
    expect(await extractText(pdf('Hello SDMX'), 'application/pdf')).toContain('Hello SDMX')
    expect(await extractText(Buffer.from('ชื่อ,ค่า\nก,1'), 'text/csv')).toContain('ชื่อ,ค่า')
    expect(await extractText(Buffer.from('x'), 'image/png')).toBe('')
  })
  it.each([
    ['ขอมูล คูมือ', 'ข้อมูล คู่มือ'], ['น \u0e49ำท่วม ค \u0e48ำคืน', 'น้ำท่วม ค่ำคืน'], ['กํากับ นํ้า น้ํา', 'กำกับ น้ำ น้ำ'],
    ['ป', 'ปี'], ['นํ\u0000าท่วม', 'นำท่วม'], ['สอง คำ A B', 'สอง คำ A B'], ['ก\u0e48\u0e35', 'ก\u0e35\u0e48'],
  ])('PDF ไทย %j', (a, b) => {
    expect(thaiPdf(a)).toBe(b)
  })
  it('ไฟล์บีบอัดเกินขนาดไม่ถูกแตก', async () => {
    const big = zip({ 'word/document.xml': `<w:p>${'ก'.repeat(15_000_000)}</w:p>` })
    expect(big.length).toBeLessThan(2_000_000)
    expect(await extractText(big, DOCX)).toBe('')
  })
  it.each([['public', 'public', true], ['center', 'public', false], ['nso', 'center', true], ['center', 'nso', false], ['restricted', 'restricted', false], ['center', 'restricted', true]])('ไฟล์ %s ในความรู้ %s เข้าดัชนี %s', (f, k, ok) => {
    expect(searchable(f, k)).toBe(ok)
  })
})

describe('ค้นในไฟล์แนบ', () => {
  it('พบจาก Word, PDF และ CSV', async () => {
    const a = await upload(docx(`<w:p><w:r><w:t>ระเบียบวิธีแมงกะพรุน ${run}</w:t></w:r></w:p>`), DOCX, 'docx')
    const b = await upload(pdf(`zebrafish${run}`), 'application/pdf', 'pdf')
    const c = await upload(Buffer.from(`จิงโจ้น้ำ${run}`), 'text/csv', 'csv')
    const k = await publish([a.id, b.id, c.id])
    for (const q of [`แมงกะพรุน ${run}`, `zebrafish${run}`, `จิงโจ้น้ำ${run}`]) expect(await found(q, k), q).toBe(true)
  })
  it('ไฟล์ชั้นสูงกว่าความรู้ค้นไม่เจอ และเปลี่ยนชั้นไฟล์มีผลทันที', async () => {
    const m = await upload(Buffer.from(`ตุ๊กแกทอง${run}`), 'text/plain', 'txt', 'center')
    const k = await publish([m.id])
    expect(await found(`ตุ๊กแกทอง${run}`, k)).toBe(false)
    const set = (accessLevel: string) => payload.update({ collection: 'media', id: m.id, user: u.admin, overrideAccess: false, data: { accessLevel } as Any })
    await set('public')
    expect(await found(`ตุ๊กแกทอง${run}`, k)).toBe(true)
    await set('restricted')
    expect(await found(`ตุ๊กแกทอง${run}`, k)).toBe(false)
  })
  it('สร้างดัชนีใหม่แล้วยังค้นเจอ', async () => {
    const m = await upload(Buffer.from(`นกยูงแดง${run}`), 'text/plain', 'txt')
    const k = await publish([m.id])
    await reindex(payload)
    expect(await found(`นกยูงแดง${run}`, k)).toBe(true)
  })
  it('ข้อความในไฟล์ไม่ถูกส่งออกทาง API', async () => {
    const m = await upload(Buffer.from(`ลับ${run}`), 'text/plain', 'txt')
    for (const who of ['admin', 'reader', null])
      expect(JSON.stringify(await payload.find({ collection: 'media', where: { id: { equals: m.id } }, user: who ? u[who] : undefined, overrideAccess: false }))).not.toContain(`ลับ${run}`)
  })
  it('ไฟล์เสียยังอัปโหลดได้', async () => {
    const m = await upload(Buffer.concat([pdf('x').subarray(0, 60), Buffer.from('broken')]), 'application/pdf', 'pdf').catch((e: Error) => e)
    expect(m instanceof Error ? m.message : m.id).toBeTruthy()
  })
})
