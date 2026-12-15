import type { Knowledge } from '@/payload-types'
import { ACCESS_LEVELS, TYPES } from './options'

const label = (list: { label: string; value: string }[], v?: string | null) => list.find((x) => x.value === v)?.label ?? ''
export const typeLabel = (v?: string | null) => label(TYPES, v)
export const levelLabel = (v?: string | null) => label(ACCESS_LEVELS, v)
export const thaiDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }) : '')
export const unitOf = (k: Pick<Knowledge, 'ownerUnit'>) => (k.ownerUnit && typeof k.ownerUnit === 'object' ? k.ownerUnit.abbr : '')
