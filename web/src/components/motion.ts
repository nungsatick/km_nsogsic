/** ปุ่มหยุดปุ่มเดียวคุมทุกภาพเคลื่อนไหวบนหน้าแรก */
export const motionOff = () => document.documentElement.dataset.motion === 'off'
export const setMotion = (off: boolean) => {
  if (off) document.documentElement.dataset.motion = 'off'
  else delete document.documentElement.dataset.motion
}
