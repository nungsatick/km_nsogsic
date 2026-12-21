// ช่องรหัส 2FA 6 ช่อง: ใช้ input จริงช่องเดียววางทับ จึงวาง (paste) และเติมรหัสอัตโนมัติได้ ถ้าสคริปต์ไม่ทำงานจะเห็นช่องเดิม
document.addEventListener('DOMContentLoaded', () => {
  const N = 6 // ตรงกับ otpPolicyDigits
  const input = document.querySelector('#kc-otp-login-form #otp, #kc-totp-settings-form #totp')
  if (!input) return
  if (input.id === 'totp') {
    const device = input.form.elements.namedItem('userLabel')
    if (device instanceof HTMLInputElement) {
      // Keycloak ต้องมีชื่อที่ไม่ซ้ำเมื่อบัญชีมี OTP อยู่แล้ว
      const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('')
      device.value = `Authenticator ${suffix}`
      device.closest('#kc-totp-settings-form > div')?.setAttribute('hidden', '')
      device.type = 'hidden'
    }
  }
  const box = document.createElement('div')
  box.className = 'otp-boxes'
  const cells = Array.from({ length: N }, () => document.createElement('span'))
  for (const c of cells) c.setAttribute('aria-hidden', 'true')
  const shell = input.parentElement
  shell.classList.add('otp-shell')
  shell.insertBefore(box, input)
  box.append(...cells, input)
  if (!input.labels.length) input.setAttribute('aria-label', 'รหัสสำหรับใช้ครั้งเดียว 6 หลัก')
  input.value = ''
  let sent = false
  const paint = () => {
    const on = document.activeElement === input
    const at = Math.min(input.value.length, N - 1)
    cells.forEach((c, i) => {
      c.textContent = input.value[i] || ''
      c.classList.toggle('on', on && i === at)
    })
  }
  const tail = () => {
    const n = input.value.length
    if (input.selectionStart === input.selectionEnd && input.selectionStart !== n) input.setSelectionRange(n, n)
  }
  input.addEventListener('input', () => {
    input.value = input.value.replace(/[๐-๙]/g, (d) => d.charCodeAt(0) - 0x0e50).replace(/\D/g, '').slice(0, N)
    input.removeAttribute('aria-invalid')
    paint()
    if (input.value.length === N && !sent) {
      sent = true
      input.readOnly = true
      input.form.requestSubmit()
    }
  })
  for (const e of ['focus', 'blur']) input.addEventListener(e, paint)
  for (const e of ['focus', 'click', 'keyup']) input.addEventListener(e, tail)
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return
    sent = input.readOnly = false
    input.value = ''
    if (input.form.login) input.form.login.disabled = false
    paint()
  })
  input.focus() // การย้าย input เข้ากล่องทำให้ autofocus หลุด
  paint()
})
