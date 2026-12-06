'use client'
import { th } from 'date-fns/locale/th'

/** ช่องวันที่ของ Payload (react-datepicker) ลงทะเบียนภาษาไทยใน useEffect หลังแสดงผลครั้งแรก
 *  ช่องจึงขึ้นภาษาอังกฤษ เช่น "4 Dec 2026th" ตั้งไว้ตั้งแต่โหลดโมดูลแทน ปีเป็น พ.ศ. ตาม patches/date-fns */
const scope = globalThis as { __localeData__?: Record<string, unknown>; __localeId__?: string }
scope.__localeData__ = { ...scope.__localeData__, th }
scope.__localeId__ = 'th'

export const DateLocale = () => null
