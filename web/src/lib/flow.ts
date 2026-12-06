import { hasRole, idOf, inUnit, isAdmin } from '../access'

/** ขั้นตอนของความรู้ ใช้ทั้งฝั่งเซิร์ฟเวอร์ (บังคับ) และปุ่มในหลังบ้าน (แสดงเฉพาะที่ทำได้) */
export type Ctx = { user: unknown; unit: unknown; isOwner: boolean; isAuthor: boolean }
const reviewer = (c: Ctx) => hasRole(c.user, 'reviewer') && inUnit(c.user, c.unit)
/** ผู้เขียนรับรองเรื่องของตัวเองไม่ได้ ยกเว้นผู้ดูแลระบบ */
const otherReviewer = (c: Ctx) => reviewer(c) && (!c.isAuthor || isAdmin(c.user))
const km = (c: Ctx) => hasRole(c.user, 'km-team')
const either = (c: Ctx) => reviewer(c) || km(c)
const editor = () => true // ผ่าน access.update มาแล้ว

/** จากสถานะ -> ไปสถานะ: ใครทำได้ */
export const FLOW: Record<string, Record<string, (c: Ctx) => boolean>> = {
  draft: { in_review: editor },
  in_review: { approved: otherReviewer, draft: either },
  approved: { published: km, draft: editor },
  published: { draft: editor, review_due: either, archived: either },
  review_due: { published: (c) => reviewer(c) || c.isOwner, draft: editor, archived: either },
  archived: { draft: either },
}

type Step = { label: string; primary?: boolean; confirm?: string; reason?: boolean }
export const STEPS: Record<string, Record<string, Step>> = {
  draft: { in_review: { label: 'ส่งให้ผู้ตรวจ', primary: true } },
  in_review: { approved: { label: 'รับรองความถูกต้อง', primary: true }, draft: { label: 'ส่งกลับให้แก้ไข', reason: true } },
  approved: { published: { label: 'เผยแพร่', primary: true }, draft: { label: 'เปิดกลับเป็นร่าง', confirm: 'ต้องตรวจใหม่อีกครั้ง' } },
  published: {
    draft: { label: 'เปิดร่างเพื่อแก้ไข', primary: true, confirm: 'ฉบับที่เผยแพร่อยู่ยังแสดงต่อจนกว่าจะเผยแพร่ฉบับใหม่ ฉบับที่แก้ต้องส่งตรวจและเผยแพร่ใหม่อีกครั้ง' },
    review_due: { label: 'แจ้งว่าถึงรอบทบทวน' },
    archived: { label: 'เลิกใช้', confirm: 'เรื่องนี้จะหายจากผลค้นหา' },
  },
  review_due: {
    published: { label: 'ทบทวนแล้ว ยังใช้ได้', primary: true },
    draft: { label: 'เปิดร่างเพื่อแก้ไข', confirm: 'ฉบับที่เผยแพร่อยู่ยังแสดงต่อจนกว่าจะเผยแพร่ฉบับใหม่ ฉบับที่แก้ต้องส่งตรวจและเผยแพร่ใหม่อีกครั้ง' },
    archived: { label: 'เลิกใช้', confirm: 'เรื่องนี้จะหายจากผลค้นหา' },
  },
  archived: { draft: { label: 'นำกลับมาแก้ไข', primary: true } },
}

export const HINTS: Record<string, string> = {
  draft: 'ผู้เขียนกำลังจัดทำ เสร็จแล้วส่งให้ผู้ตรวจของกลุ่มงานเจ้าของ',
  in_review: 'รอผู้ตรวจของกลุ่มงานเจ้าของรับรองความถูกต้อง',
  approved: 'ผ่านการตรวจแล้ว รอทีม KM เผยแพร่',
  published: 'เผยแพร่อยู่ ต้องเปิดร่างก่อนจึงแก้ไขได้ ฉบับเดิมยังแสดงจนกว่าจะเผยแพร่ฉบับใหม่',
  review_due: 'ถึงรอบทบทวน ผู้อ่านเห็นคำเตือนว่าอาจไม่เป็นปัจจุบัน',
  archived: 'เลิกใช้แล้ว ไม่แสดงในผลค้นหา',
}

type Doc = { ownerUnit?: unknown; owner?: unknown; collaborators?: unknown; authors?: unknown }
export const contextOf = (user: unknown, doc: Doc | null | undefined): Ctx => {
  const me = (user as { id?: number } | null)?.id
  const isOwner = me != null && idOf(doc?.owner) === me
  const among = (v: unknown) => Array.isArray(v) && v.some((x) => idOf(x) === me)
  return { user, unit: doc?.ownerUnit, isOwner, isAuthor: isOwner || (me != null && (among(doc?.collaborators) || among(doc?.authors))) }
}
