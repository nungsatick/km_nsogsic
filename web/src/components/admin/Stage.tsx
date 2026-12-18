import React from 'react'
import { Icon } from '@/components/Icon'
import { FILTERS } from '@/lib/filters'
import { KNOWLEDGE_SHORT_ID, STATUSES } from '@/lib/options'

export const StageBadge = ({ value }: { value?: string | null }) => (
  <span className={`km-stage ${value ?? ''}`}>{STATUSES.find((s) => s.value === value)?.label ?? value}</span>
)

/** ช่องสถานะในตาราง */
export const StageCell = ({ cellData }: { cellData?: string }) => <StageBadge value={cellData} />

export const AuditTokenCell = ({ cellData, rowData }: { cellData?: number | null; rowData?: { tokenName?: string | null } }) =>
  cellData == null ? <span className="km-none">—</span> : <span>#{cellData}{rowData?.tokenName && ` · ${rowData.tokenName}`}</span>

export const AuditTargetCell = ({ cellData, rowData }: { cellData?: string | null; rowData?: { action?: string; statusCode?: number | null } }) => {
  if (!cellData) return <span className="km-none">—</span>
  const id = cellData.split(/\s/, 1)[0]
  if (!KNOWLEDGE_SHORT_ID.test(id) || (rowData?.statusCode ?? 200) >= 400) return <span>{cellData}</span>
  const href = rowData?.action === 'mcp.read' ? `/k/${id}`
    : rowData?.action === 'mcp.create' || rowData?.action === 'mcp.draft' ? `/preview/${id}?by=shortId`
    : null
  return href
    ? <span><a className="km-audit-target" href={href} aria-label={`เปิดความรู้ ${id}`}>{id}</a>{cellData.slice(id.length)}</span>
    : <span>{cellData}</span>
}

export const AuditStatusCell = ({ cellData }: { cellData?: number | null }) => {
  if (cellData == null) return <span className="km-none">—</span>
  const outcome = cellData < 400 ? 'สำเร็จ' : cellData === 429 ? 'จำกัดความถี่' : cellData < 500 ? 'ปฏิเสธ' : 'ระบบขัดข้อง'
  return <span className={`km-tag ${cellData < 400 ? 'true' : 'false'}`}>{outcome} ({cellData})</span>
}

export const ReuseStatusCell = ({ cellData }: { cellData?: boolean | null }) => (
  cellData === true ? (
    <span className="km-tag true km-reuse-status"><Icon name="check" size={15} />นำไปใช้แล้ว</span>
  ) : <span className="km-tag false">ไม่ระบุ</span>
)

/** ช่องตัวเลือกในตาราง แสดงชื่อไทยเป็นป้าย ใช้ชื่อเดียวกับตัวกรอง */
export const TagCell = ({ cellData, collectionSlug, field }: { cellData?: unknown; collectionSlug?: string; field?: { name?: string } }) => {
  if (cellData == null || cellData === '') return <span className="km-none">—</span>
  const v = String(cellData)
  const f = FILTERS[collectionSlug ?? '']?.find((x) => x.field === field?.name)
  return <span className={`km-tag ${v.replace(/\W/g, '-')}`}>{(f && 'options' in f && f.options.find((o) => o.value === v)?.label) || v}</span>
}
