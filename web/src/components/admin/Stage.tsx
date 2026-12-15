import React from 'react'
import { Icon } from '@/components/Icon'
import { FILTERS } from '@/lib/filters'
import { STATUSES } from '@/lib/options'

export const StageBadge = ({ value }: { value?: string | null }) => (
  <span className={`km-stage ${value ?? ''}`}>{STATUSES.find((s) => s.value === value)?.label ?? value}</span>
)

/** ช่องสถานะในตาราง */
export const StageCell = ({ cellData }: { cellData?: string }) => <StageBadge value={cellData} />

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
