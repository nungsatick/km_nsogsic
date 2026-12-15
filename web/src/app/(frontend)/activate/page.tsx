import { ActivateForm } from './form'

export const metadata = { title: 'เปิดใช้บัญชี · GSIC Knowledge Hub', referrer: 'no-referrer' as const, robots: { index: false } }

export default function Page() {
  return (
    <main className="narrow">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/illustrations/activate-2fa-phone.png" alt="" width={200} height={200} />
      <h1>ตั้งรหัสผ่าน</h1>
      <p>ตั้งรหัสผ่านของคุณ หากไม่มีชื่อผู้ใช้แสดงอยู่ ให้กรอกชื่อที่ผู้ดูแลระบบแจ้ง ผู้ดูแลระบบจะไม่เห็นรหัสผ่านนี้</p>
      <ActivateForm />
    </main>
  )
}
