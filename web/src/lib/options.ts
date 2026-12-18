export const KNOWLEDGE_SHORT_ID = /^[2-9A-HJ-NP-Z]{4,12}$/

export const ROLES = [
  { label: 'ผู้อ่าน', value: 'reader' },
  { label: 'ผู้เขียน', value: 'contributor' },
  { label: 'ผู้ตรวจของกลุ่มงาน', value: 'reviewer' },
  { label: 'ทีม KM', value: 'km-team' },
  { label: 'ผู้ดูแลระบบ', value: 'km-admin' },
]

export const ACCESS_LEVELS = [
  { label: 'สาธารณะ', value: 'public' },
  { label: 'ภายใน สสช.', value: 'nso' },
  { label: 'ภายในศูนย์ฯ', value: 'center' },
  { label: 'จำกัดเฉพาะกลุ่ม', value: 'restricted' },
]

/** ความหมายของชั้นการเข้าถึง ตรงกับเงื่อนไขใน access/index.ts */
export const ACCESS_HINTS: Record<string, string> = {
  public: 'ทุกคนอ่านได้ รวมผู้ที่ยังไม่ได้เข้าสู่ระบบ',
  nso: 'ผู้ที่เข้าสู่ระบบแล้วทุกคน',
  center: 'บุคลากรที่สังกัดกลุ่มงานของศูนย์ฯ และทีม KM',
  restricted: 'เฉพาะกลุ่มงานเจ้าของ เจ้าของความรู้ และผู้ร่วมเขียน ทีม KM เห็นได้หลังผ่านผู้ตรวจแล้ว',
}

export const STATUSES = [
  { label: 'ร่าง', value: 'draft' },
  { label: 'รอตรวจ', value: 'in_review' },
  { label: 'ผ่านการตรวจความถูกต้อง', value: 'approved' },
  { label: 'เผยแพร่', value: 'published' },
  { label: 'ถึงรอบทบทวน', value: 'review_due' },
  { label: 'เลิกใช้', value: 'archived' },
]
/** สถานะที่เป็นฉบับเผยแพร่ นอกนั้นเป็นร่าง */
export const LIVE = ['published', 'review_due', 'archived']

/** months = รอบทบทวน (เดือน), null = ไม่ต้องทบทวน */
export const TYPES: { label: string; value: string; months: number | null }[] = [
  { label: 'คู่มือปฏิบัติงาน (SOP)', value: 'sop', months: 12 },
  { label: 'ถอดบทเรียน (AAR)', value: 'aar', months: null },
  { label: 'แนวปฏิบัติที่ดี', value: 'best-practice', months: 24 },
  { label: 'How-to / เคล็ดลับ', value: 'howto', months: 12 },
  { label: 'สูตรข้อมูล', value: 'data-recipe', months: 12 },
  { label: 'Code Snippet', value: 'code-snippet', months: 12 },
  { label: 'FAQ', value: 'faq', months: 12 },
  { label: 'อภิธานศัพท์', value: 'glossary', months: 24 },
  { label: 'องค์ความรู้ผู้เชี่ยวชาญ', value: 'expert', months: null },
  { label: 'บันทึก CoP', value: 'cop', months: null },
  { label: 'แม่แบบ / เอกสารอ้างอิง', value: 'template', months: 12 },
  { label: 'บัตรโครงการ', value: 'project', months: null },
  { label: 'เส้นทางการเรียนรู้', value: 'learning-path', months: 12 },
]

const TYPE_TEXT: Record<string, string> = {
  sop: 'ขั้นตอนงานประจำที่ต้องทำตามลำดับให้ได้ผลเหมือนกันทุกครั้ง',
  aar: 'สรุปบทเรียนหลังจบงานหรือเหตุการณ์ อะไรได้ผล อะไรต้องปรับ',
  'best-practice': 'วิธีทำงานที่ใช้แล้วได้ผลดีและแนะนำให้ทำตาม',
  howto: 'วิธีแก้ปัญหาหรือทำงานเฉพาะเรื่องแบบสั้น ทีละขั้น',
  'data-recipe': 'วิธีดึง รวม หรือคำนวณข้อมูล พร้อมแหล่งข้อมูลและสูตร',
  'code-snippet': 'โค้ด คำสั่ง หรือไฟล์ตั้งค่าที่นำไปใช้ซ้ำได้',
  faq: 'คำถามที่พบบ่อยพร้อมคำตอบสั้น',
  glossary: 'นิยามคำศัพท์หรือคำย่อที่ใช้ในงาน',
  expert: 'ความรู้จากประสบการณ์ของผู้เชี่ยวชาญ เช่น บทสัมภาษณ์ เกร็ดการทำงาน',
  cop: 'บันทึกการพบปะหรือแลกเปลี่ยนของชุมชนนักปฏิบัติ',
  template: 'แบบฟอร์ม แม่แบบ หรือเอกสารอ้างอิงที่นำไปใช้ต่อได้',
  project: 'สรุปโครงการ วัตถุประสงค์ ผู้รับผิดชอบ และผลลัพธ์',
  'learning-path': 'ลำดับเรื่องที่ควรอ่านเพื่อเรียนรู้หัวข้อหนึ่ง',
}

/** ความหมายของประเภท พร้อมรอบทบทวน */
export const TYPE_HINTS: Record<string, string> = Object.fromEntries(
  TYPES.map((t) => [t.value, `${TYPE_TEXT[t.value] ?? ''} · ${t.months ? `ทบทวนทุก ${t.months} เดือน` : 'ไม่มีรอบทบทวน'}`]),
)
