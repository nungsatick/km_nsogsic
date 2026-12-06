import { ActivateForm } from './form'

export const metadata = { title: 'เปิดใช้บัญชี · GSIC Knowledge Hub', referrer: 'no-referrer' as const, robots: { index: false } }

export default function Page() {
  return (
    <main className="narrow">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/illustrations/activate-2fa-phone.png" alt="" width={200} height={200} />
      <h1>ตั้งรหัสผ่าน</h1>
      <p>กรอก username ที่ผู้ดูแลระบบแจ้ง แล้วตั้งรหัสผ่านของคุณ ผู้ดูแลระบบจะไม่เห็นรหัสผ่านนี้</p>
      <ActivateForm />
    </main>
  )
}
