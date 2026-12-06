/** "6 ธ.ค." จากวันที่ YYYY-MM-DD ตามเวลาไทย ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ */
export const thaiDay = (d: string) => new Date(`${d}T12:00:00+07:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })
