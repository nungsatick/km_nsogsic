/** แม่แบบเริ่มต้นตามประเภทความรู้ ผู้เขียนแก้ได้ทุกส่วน */
type Node = Record<string, unknown>
const base = { direction: 'ltr', format: '', indent: 0, version: 1 }
const text = (t: string, format = 0): Node => ({ type: 'text', text: t, detail: 0, format, mode: 'normal', style: '', version: 1 })
const p = (t = ''): Node => ({ ...base, type: 'paragraph', textFormat: 0, textStyle: '', children: t ? [text(t)] : [] })
const h = (t: string): Node => ({ ...base, type: 'heading', tag: 'h2', children: [text(t)] })
const list = (listType: 'bullet' | 'number' | 'check') => (...items: string[]): Node => ({
  ...base, type: 'list', listType, start: 1, tag: listType === 'number' ? 'ol' : 'ul',
  children: items.map((t, i) => ({ ...base, type: 'listitem', value: i + 1, ...(listType === 'check' ? { checked: false } : {}), children: [text(t)] })),
})
const ul = list('bullet')
const ol = list('number')
const check = list('check')
const table = (...rows: string[][]): Node => ({
  ...base, type: 'table',
  children: rows.map((r, i) => ({
    ...base, type: 'tablerow',
    children: r.map((t) => ({ ...base, type: 'tablecell', headerState: i ? 0 : 1, colSpan: 1, rowSpan: 1, backgroundColor: null, children: [p(t)] })),
  })),
})
const block = (blockType: string, fields: Node) => (): Node => ({ type: 'block', version: 2, format: '', fields: { blockName: '', blockType, ...fields } })
type Part = Node | (() => Node)
const warn = (t: string) => block('callout', { tone: 'warn', title: 'ข้อควรระวัง', text: t })
const info = (title: string, t: string) => block('callout', { tone: 'info', title, text: t })
const code = (language: string, filename: string, src: string) => block('code', { language, filename, code: src })

const TEMPLATES: Record<string, Part[]> = {
  sop: [
    h('วัตถุประสงค์'), p('งานนี้ทำเพื่ออะไร ใครได้ใช้ผล'), h('ขอบเขตและผู้รับผิดชอบ'), table(['บทบาท', 'หน้าที่'], ['ผู้ปฏิบัติ', ''], ['ผู้ตรวจ', '']),
    h('สิ่งที่ต้องเตรียม'), check('สิทธิ์เข้าระบบ', 'ไฟล์หรือข้อมูลตั้งต้น'), h('ขั้นตอน'), ol('ขั้นที่ 1', 'ขั้นที่ 2', 'ขั้นที่ 3'),
    warn('สิ่งที่พลาดบ่อยและผลที่ตามมา'), h('ตรวจผล'), p('รู้ได้อย่างไรว่าทำสำเร็จ'), h('ปัญหาที่พบบ่อย'), table(['อาการ', 'สาเหตุ', 'วิธีแก้'], ['', '', '']),
  ],
  aar: [
    h('บริบท'), p('โครงการหรือเหตุการณ์ ช่วงเวลา และผู้เกี่ยวข้อง'), h('ตั้งใจให้เกิดอะไร'), p(), h('เกิดอะไรขึ้นจริง'), p(), h('ต่างกันเพราะอะไร'), ul('สิ่งที่ทำได้ดี เพราะ', 'สิ่งที่ยังไม่ดี เพราะ'),
    h('ครั้งหน้าจะทำอย่างไร'), table(['ข้อเสนอ', 'ผู้รับผิดชอบ', 'ภายใน'], ['', '', '']), info('บรรยากาศถอดบทเรียน', 'เน้นระบบและวิธีทำงาน ไม่ระบุความผิดของบุคคล'),
  ],
  'best-practice': [
    h('ปัญหาเดิม'), p(), h('แนวปฏิบัติ'), ol('', ''), h('ผลที่วัดได้'), table(['ตัวชี้วัด', 'ก่อน', 'หลัง'], ['', '', '']), h('เงื่อนไขที่ทำให้สำเร็จ'), ul(''), h('นำไปใช้ที่อื่นได้อย่างไร'), p(),
  ],
  howto: [h('ใช้เมื่อไร'), p(), h('ทำอย่างไร'), ol('', '', ''), info('เคล็ดลับ', 'ทางลัดหรือสิ่งที่ช่วยให้เร็วขึ้น')],
  'data-recipe': [
    h('คำถามที่สูตรนี้ตอบ'), p(), h('แหล่งข้อมูล'), table(['ชุดข้อมูล', 'แหล่ง', 'ความถี่'], ['', '', '']), h('วิธีดึงข้อมูล'), code('python', 'ดึงข้อมูล', '# เขียนโค้ดดึงข้อมูลที่นี่'),
    h('วิธีคำนวณ'), ol('', ''), h('ตัวอย่างผลลัพธ์'), table(['คอลัมน์', 'ความหมาย'], ['', '']), warn('ข้อจำกัดของข้อมูล เช่น นิยามเปลี่ยน ปีฐาน ข้อมูลเบื้องต้น'),
  ],
  'code-snippet': [h('ทำอะไร'), p(), h('โค้ด'), code('python', 'ตัวอย่าง', '# วางโค้ดที่นี่'), h('วิธีใช้'), ol(''), h('เวอร์ชันที่ทดสอบ'), p(), warn('ห้ามใส่รหัสผ่าน token หรือข้อมูลส่วนบุคคลในโค้ด')],
  faq: [h('คำถาม'), p(), h('คำตอบสั้น'), p(), h('รายละเอียด'), p(), h('ยังไม่หายทำอย่างไร'), p('ติดต่อใคร ส่งข้อมูลอะไร')],
  glossary: [h('ความหมาย'), p(), h('ชื่ออื่นที่ใช้'), ul(''), h('ตัวอย่างการใช้'), p(), h('อ้างอิง'), p('มาตรฐาน กฎหมาย หรือเอกสารที่นิยามคำนี้')],
  expert: [
    h('เรื่องที่เชี่ยวชาญ'), p(), h('สถานการณ์ที่ต้องใช้ประสบการณ์'), p(), h('สัญญาณที่สังเกตได้'), ul(''), h('วิธีคิดและตัดสินใจ'), ol(''), h('ข้อผิดพลาดที่มือใหม่มักทำ'), ul(''), info('ที่มา', 'ผู้ให้ข้อมูล วันที่สัมภาษณ์ และผู้ถอดความ'),
  ],
  cop: [h('วัน เวลา และผู้เข้าร่วม'), p(), h('หัวข้อแลกเปลี่ยน'), ul(''), h('สิ่งที่ได้เรียนรู้'), ul(''), h('งานที่ต้องทำต่อ'), table(['งาน', 'ผู้รับผิดชอบ', 'ภายใน'], ['', '', ''])],
  template: [h('ใช้กับงานใด'), p(), h('วิธีกรอก'), ol(''), h('ไฟล์แม่แบบ'), p('แนบไฟล์ที่แท็บไฟล์และชุดข้อมูล'), h('ตัวอย่างที่กรอกแล้ว'), p()],
  project: [h('เป้าหมาย'), p(), h('ข้อมูลโครงการ'), table(['รายการ', 'รายละเอียด'], ['ระยะเวลา', ''], ['ผู้รับผิดชอบ', ''], ['ระบบที่เกี่ยวข้อง', '']), h('ผลลัพธ์'), ul(''), h('ความรู้ที่เกิดขึ้น'), p('ใส่ลิงก์ไปยังความรู้ที่เกี่ยวข้อง')],
  'learning-path': [h('เหมาะกับใคร'), p(), h('เรียนจบแล้วทำอะไรได้'), ul(''), h('ลำดับการเรียน'), ol('', '', ''), h('แบบฝึก'), check('')],
}
/** รหัสบล็อกต้องไม่ซ้ำกันระหว่างเรื่อง */
const newId = () => Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
export function freshIds<T>(node: T): T {
  if (Array.isArray(node)) return node.map(freshIds) as T
  if (!node || typeof node !== 'object') return node
  const n = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, freshIds(v)]))
  if (n.type === 'block' && n.fields) n.fields = { ...n.fields, id: newId() }
  return n as T
}
export const hasTemplate = (type: unknown) => typeof type === 'string' && type in TEMPLATES

export function buildTemplate(type: string) {
  const children = (TEMPLATES[type] ?? []).map((part) => {
    if (typeof part !== 'function') return structuredClone(part)
    const n = part()
    return { ...n, fields: { ...(n.fields as Node), id: newId() } }
  })
  return { root: { type: 'root', ...base, children } }
}
