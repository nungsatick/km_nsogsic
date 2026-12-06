import { execSync } from 'child_process'
import '../vitest.setup'

// สร้างตารางในฐานทดสอบด้วย migration ชุดเดียวกับของจริง
export default function setup() {
  execSync('node node_modules/payload/bin.js migrate', { stdio: 'pipe', env: { ...process.env, NODE_OPTIONS: '--no-deprecation' } })
}
