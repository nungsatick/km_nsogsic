import { strFromU8, unzipSync } from 'fflate'

const MAX_TEXT = 200_000
const MAX_FILE = 30 * 1024 * 1024
const MAX_XML = 40 * 1024 * 1024 // กัน zip bomb
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]{1,6}|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()] ?? ''
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
  })

/** Word แยกข้อความคำเดียวเป็นหลายช่วง จึงต่อกันในย่อหน้าเดียวก่อนตัดแท็ก */
const xmlText = (xml: string, breakAt: RegExp) => decode(xml.replace(breakAt, '\n').replace(/<[^>]+>/g, ''))

function office(data: Uint8Array, wanted: RegExp, breakAt: RegExp) {
  let total = 0
  const files = unzipSync(data, {
    filter: (f) => {
      if (!wanted.test(f.name)) return false
      total += f.originalSize
      return total <= MAX_XML
    },
  })
  return Object.keys(files).sort().map((n) => xmlText(strFromU8(files[n]), breakAt)).join('\n')
}

// รหัสตัวอักษรไทยหลบตำแหน่ง U+F700–F71A ที่ฟอนต์ไทยใส่มาใน PDF
const PUA = [
  0x0e10, 0x0e34, 0x0e35, 0x0e36, 0x0e37, 0x0e48, 0x0e49, 0x0e4a, 0x0e4b, 0x0e4c, 0x0e48, 0x0e49, 0x0e4a, 0x0e4b, 0x0e4c, 0x0e0d,
  0x0e31, 0x0e4d, 0x0e47, 0x0e48, 0x0e49, 0x0e4a, 0x0e4b, 0x0e4c, 0x0e38, 0x0e39, 0x0e3a,
]
/** คืนสระและวรรณยุกต์ไทยจาก PDF ให้เป็นลำดับเดียวกับที่คนพิมพ์ค้น */
export const thaiPdf = (s: string) =>
  s
    .replace(/\u0000/g, '')
    .replace(/[\uf700-\uf71a]/g, (c) => String.fromCharCode(PUA[c.charCodeAt(0) - 0xf700]))
    .replace(/[ \t]+(?=[\u0e31\u0e33-\u0e3a\u0e47-\u0e4e])/g, '')
    .replace(/\u0e4d([\u0e48-\u0e4b]?)[ \t]*\u0e32/g, '$1\u0e33')
    .replace(/([\u0e48-\u0e4b])\u0e4d[ \t]*\u0e32/g, '$1\u0e33')
    .replace(/([\u0e48-\u0e4c])([\u0e31\u0e34-\u0e3a])/g, '$2$1')

/** ข้อความในไฟล์สำหรับค้นหา ไฟล์สแกนที่เป็นภาพจะได้ข้อความว่าง */
export async function extractText(data: Uint8Array, mime: string): Promise<string> {
  if (data.length > MAX_FILE) return ''
  let text = ''
  if (mime === 'application/pdf') {
    const { extractText: pdf, getDocumentProxy } = await import('unpdf')
    const doc = await getDocumentProxy(new Uint8Array(data))
    text = thaiPdf((await pdf(doc, { mergePages: true })).text)
  } else if (mime === DOCX) text = office(data, /^word\/(document|header\d*|footer\d*|footnotes)\.xml$/, /<\/w:p>|<w:br[^>]*>|<w:tab\/>/g)
  else if (mime === XLSX) text = office(data, /^xl\/(sharedStrings|workbook)\.xml$|^xl\/worksheets\/sheet\d+\.xml$/, /<\/si>|<\/c>|<\/row>/g)
  else if (mime === 'text/plain' || mime === 'text/csv') text = new TextDecoder('utf-8').decode(data)
  return text.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, MAX_TEXT)
}

const RANK: Record<string, number> = { public: 0, nso: 1, center: 2 }
/** ใส่ดัชนีเฉพาะไฟล์ที่ทุกคนซึ่งอ่านความรู้ได้ก็อ่านไฟล์ได้ ไฟล์ชั้นจำกัดไม่เข้าดัชนี กันการเดาเนื้อหาจากผลค้นหา */
export const searchable = (fileLevel: string, knowledgeLevel: string) => {
  const f = RANK[fileLevel]
  return f !== undefined && f <= (RANK[knowledgeLevel] ?? 2)
}
