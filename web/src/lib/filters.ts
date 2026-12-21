import { ACCESS_LEVELS, ROLES, STATUSES, TYPES } from './options'

type Option = { label: string; value: string }
export type Filter = { field: string; label: string } & (
  | { kind: 'tabs' | 'list' | 'one'; options: Option[]; op?: 'exists' }
  | { kind: 'rel'; to: 'units' | 'categories' | 'users'; me?: boolean }
  | { kind: 'date'; ahead?: boolean }
  | { kind: 'text'; op: 'contains' }
)
const list = (field: string, label: string, options: Option[]): Filter => ({ kind: 'list', field, label, options: options.map(({ label, value }) => ({ label, value })) })
const unit = (field: string, label: string): Filter => ({ kind: 'rel', field, label, to: 'units' })
const person = (field: string, label: string): Filter => ({ kind: 'rel', field, label, to: 'users', me: true })
const date = (field: string, label: string): Filter => ({ kind: 'date', field, label })
const active: Filter = { kind: 'one', field: 'active', label: 'การใช้งาน', options: [{ label: 'ใช้งานอยู่', value: 'true' }, { label: 'ปิดใช้งาน', value: 'false' }] }
const MIME = 'application/vnd.openxmlformats-officedocument.'
const ACTIONS: [string, string][] = [
  ['login', 'เข้าสู่ระบบ'],
  ['knowledge.create', 'ความรู้: สร้างร่าง'], ['knowledge.edit', 'ความรู้: แก้ไขเนื้อหา'],
  ['knowledge.draft', 'ความรู้: เปิดเป็นร่างหรือส่งกลับ'], ['knowledge.in_review', 'ความรู้: ส่งตรวจ'], ['knowledge.approved', 'ความรู้: รับรอง'], ['knowledge.published', 'ความรู้: เผยแพร่'],
  ['knowledge.review_due', 'ความรู้: ถึงรอบทบทวน'], ['knowledge.archived', 'ความรู้: เลิกใช้'], ['knowledge.delete', 'ความรู้: ลบถาวร'], ['media.delete', 'ไฟล์: ลบถาวร'],
  ['knowledge.trash', 'ความรู้: ย้ายลงถังขยะ'], ['knowledge.restore', 'ความรู้: กู้คืน'], ['media.trash', 'ไฟล์: ย้ายลงถังขยะ'], ['media.restore', 'ไฟล์: กู้คืน'],
  ['user.create', 'ผู้ใช้: สร้างบัญชี'], ['user.role', 'ผู้ใช้: เปลี่ยนบทบาท'], ['user.active', 'ผู้ใช้: เปิดหรือปิดบัญชี'], ['user.activate-link', 'ผู้ใช้: ออกลิงก์ activate'],
  ['user.reset-link', 'ผู้ใช้: ออกลิงก์ตั้งรหัสใหม่'], ['user.reset-2fa', 'ผู้ใช้: รีเซ็ต 2FA'], ['user.unlock', 'ผู้ใช้: ปลดล็อก'], ['user.logout-all', 'ผู้ใช้: ออกจากระบบทุกอุปกรณ์'],
  ['source.delete', 'แหล่งที่มา: ลบ'], ['mcp.sources', 'MCP: ตรวจแหล่งที่มา'], ['mcp.drafts', 'MCP: ดูรายการร่าง'], ['mcp.draft', 'MCP: อ่านร่าง'], ['mcp.create', 'MCP: สร้างร่าง'], ['mcp.append', 'MCP: ต่อเติมร่าง'], ['mcp.replace', 'MCP: แทนคำในร่าง'],
  ['mcp.workflow_search', 'MCP: ค้นความรู้ตามสถานะ'],
  ['token.create', 'โทเคน MCP: ออกใหม่'], ['token.revoke', 'โทเคน MCP: เพิกถอน'], ['mcp.search', 'MCP: ค้นหา'], ['mcp.read', 'MCP: อ่านความรู้'], ['mcp.image', 'MCP: ฝังภาพในร่าง'],
]

/** ตัวกรองเหนือตารางของแต่ละเมนู เรียงตามที่ใช้บ่อย */
export const FILTERS: Record<string, Filter[]> = {
  knowledge: [
    { kind: 'tabs', field: 'stage', label: 'สถานะ', options: STATUSES },
    list('type', 'ประเภท', TYPES), { kind: 'rel', field: 'category', label: 'หมวด', to: 'categories' }, unit('ownerUnit', 'กลุ่มงาน'),
    person('owner', 'เจ้าของ'), list('accessLevel', 'ชั้นการเข้าถึง', ACCESS_LEVELS), date('updatedAt', 'แก้ไขล่าสุด'), { kind: 'date', field: 'reviewDue', label: 'ครบรอบทบทวน', ahead: true },
  ],
  source_refs: [person('createdBy', 'ผู้นำเข้า'), date('createdAt', 'วันที่นำเข้า')],
  media: [
    list('mimeType', 'ชนิดไฟล์', [
      { label: 'ภาพ', value: 'image/webp,image/png,image/jpeg' }, { label: 'PDF', value: 'application/pdf' }, { label: 'Word', value: `${MIME}wordprocessingml.document` },
      { label: 'Excel', value: `${MIME}spreadsheetml.sheet` }, { label: 'ข้อความ / CSV', value: 'text/plain,text/csv' }, { label: 'วิดีโอ', value: 'video/mp4' },
    ]),
    list('accessLevel', 'ชั้นการเข้าถึง', ACCESS_LEVELS), unit('ownerUnit', 'กลุ่มงาน'), person('createdBy', 'ผู้อัปโหลด'), date('createdAt', 'วันที่อัปโหลด'),
    { kind: 'one', field: 'unreferenced', label: 'การอ้างอิง', options: [{ value: 'true', label: 'ไฟล์ที่ไม่มีเรื่องอ้างอิง' }] },
  ],
  categories: [unit('ownerUnit', 'กลุ่มงานเจ้าของ'), unit('supportUnits', 'กลุ่มงานร่วมดูแล'), { kind: 'rel', field: 'parent', label: 'หมวดแม่', to: 'categories' }],
  units: [active],
  templates: [list('type', 'ประเภทความรู้', TYPES), active],
  synonyms: [active],
  users: [
    list('role', 'บทบาท', ROLES), unit('unit', 'กลุ่มงานหลัก'), active,
    { kind: 'one', op: 'exists', field: 'activatedAt', label: 'การเปิดบัญชี', options: [{ label: 'เปิดใช้แล้ว', value: 'true' }, { label: 'ยังไม่เปิดใช้', value: 'false' }] },
    date('lastLoginAt', 'เข้าระบบล่าสุด'),
  ],
  invites: [
    list('purpose', 'ใช้เพื่อ', [{ label: 'เปิดใช้บัญชี', value: 'activate' }, { label: 'ตั้งรหัสผ่านใหม่', value: 'reset' }]),
    list('outcome', 'ผล', [{ label: 'ใช้แล้ว', value: 'used' }, { label: 'ถูกแทนด้วยลิงก์ใหม่', value: 'replaced' }]),
    person('user', 'ผู้ใช้'), person('createdBy', 'ผู้ออกลิงก์'), date('createdAt', 'วันที่ออกลิงก์'),
  ],
  audit_logs: [
    list('channel', 'ช่องทาง', [{ value: 'admin', label: 'หลังบ้าน' }, { value: 'web', label: 'เว็บ' }, { value: 'mcp', label: 'MCP' }]),
    list('action', 'การกระทำ', ACTIONS.map(([value, label]) => ({ value, label }))),
    { kind: 'text', field: 'tokenName', label: 'ชื่อโทเคน', op: 'contains' },
    person('actor', 'ผู้ทำ'), date('createdAt', 'วันที่'),
  ],
}

/** [ช่อง, ตัวเปรียบเทียบ, ค่า] หลายค่าคั่นด้วยจุลภาค */
export type Cond = [field: string, op: string, value: string]

/** Payload ผูกสถานะของช่องกรองกับตำแหน่ง จึงต้องแทนเงื่อนไขเดิมในตำแหน่งเดิม */
export const replaceFieldConditions = (conds: Cond[], field: string, replacement: Cond[]) => {
  const index = conds.findIndex(([name]) => name === field)
  if (index === -1) return [...conds, ...replacement]
  return [...conds.slice(0, index), ...replacement, ...conds.slice(index + 1).filter(([name]) => name !== field)]
}

type Obj = Record<string, unknown>
const obj = (v: unknown): v is Obj => Boolean(v) && typeof v === 'object'
const flat = (w: unknown): unknown[] => {
  if (!obj(w)) return []
  const keys = Object.keys(w)
  const kids = Object.values((w.and ?? w.or ?? {}) as Obj)
  if (keys.length === 1 && (w.and || (w.or && kids.length < 2))) return kids.flatMap(flat)
  return w.and || w.or ? [w] : keys.flatMap((f) => (obj(w[f]) ? Object.entries(w[f] as Obj).map(([op, v]) => ({ [f]: { [op]: v } })) : []))
}
const text = (v: unknown): string => (obj(v) ? Object.values(v).map(text).join(',') : String(v))

/** แยก where จาก URL เป็นเงื่อนไขที่แถบตัวกรองแสดงได้ ที่เหลือเก็บไว้ใน rest ไม่ทิ้ง */
export const readWhere = (where: unknown, filters: Filter[]): { conds: Cond[]; rest: unknown[] } => {
  const conds: Cond[] = []
  const rest: unknown[] = []
  for (const c of flat(where)) {
    const [f, v] = Object.entries(c as Obj)[0]
    const [op, val] = obj(v) ? Object.entries(v)[0] ?? [] : []
    const d = filters.find((x) => x.field === f)
    const ops = !d ? [] : d.kind === 'date' ? ['greater_than_equal', 'less_than_equal'] : 'op' in d && d.op ? [d.op] : ['equals', 'in']
    if (op && ops.includes(op) && !conds.some((x) => x[0] === f && x[1] === op)) conds.push([f, op, text(val)])
    else rest.push(c)
  }
  return { conds, rest }
}
export const toWhere = (conds: Cond[], rest: unknown[]) => {
  const and = [...conds.map(([f, op, v]) => ({ [f]: { [op]: v } })), ...rest]
  return and.length ? { or: [{ and }] } : undefined
}
