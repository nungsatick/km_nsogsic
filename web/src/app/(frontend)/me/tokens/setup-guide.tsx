import React from 'react'

const projectPath = String.raw`C:\path\to\km-gsic-mcp`
const instance = new URL(process.env.APP_URL || 'http://localhost:3100')
const baseUrl = instance.origin
const serverName = ['localhost', '127.0.0.1', '[::1]'].includes(instance.hostname) ? 'km-gsic' : 'km-gsic-online'
const args = ['run', '--project', projectPath, '--locked', 'km-gsic-mcp']
const stdioJsonConfig = JSON.stringify({
  mcpServers: { [serverName]: { command: 'uv', args, env: { KM_BASE_URL: baseUrl } } },
}, null, 2)
const codexConfig = [
  `[mcp_servers.${serverName}]`,
  'enabled = true',
  'command = "uv"',
  `args = ["run", "--project", '${projectPath}', "--locked", "km-gsic-mcp"]`,
  `env = { KM_BASE_URL = ${JSON.stringify(baseUrl)} }`,
].join('\n')
const setupCommands = [
  `Set-Location "${projectPath}"`,
  `$env:KM_BASE_URL = "${baseUrl}"`,
  'uv sync --locked --no-dev',
  'uv run --locked km-gsic-mcp login',
  'uv run --locked km-gsic-mcp check',
].join('\n')

export function McpSetupGuide() {
  return (
    <section id="mcp-setup" className="prose" aria-labelledby="mcp-setup-heading">
      <h2 id="mcp-setup-heading">วิธีเชื่อมต่อ km-gsic-mcp</h2>
      <p>คู่มือนี้ใช้กับ Windows และระบบ KM ที่ <code>{baseUrl}</code> แอปจะเปิด MCP บนเครื่องผ่าน <code>uv</code></p>
      <h3>บันทึกโทเคนและตรวจการเชื่อมต่อ</h3>
      <ol>
        <li>ติดตั้ง <a href="https://docs.astral.sh/uv/getting-started/installation/">uv</a> และดาวน์โหลด <a href="https://github.com/nungsatick/km-gsic-mcp">โปรเจกต์ km-gsic-mcp</a> ลงเครื่อง</li>
        <li>ออกโทเคนจากหน้านี้ เลือก <b>อ่านอย่างเดียว</b> สำหรับค้นและอ่าน หรือเลือก <b>อ่าน และสร้างหรือต่อเติมร่าง</b> หากต้องการสร้างร่างหรือฝังภาพจาก PDF และบัญชีมีสิทธิ์เขียน</li>
        <li>เปิด PowerShell แทน <code>{projectPath}</code> ด้วยพาธจริง แล้วรันคำสั่งด้านล่างทีละบรรทัด วางโทเคนเมื่อ <code>login</code> ขอให้กรอก</li>
      </ol>
      <pre><code>{setupCommands}</code></pre>
      <p>เมื่อ <code>check</code> ขึ้นว่า “เชื่อมต่อได้” ให้ตั้งค่าแอปโดยใช้ <code>KM_BASE_URL</code> ค่าเดียวกัน โทเคนจะอยู่ใน Windows Credential Manager แยกตามที่อยู่ระบบ ให้กรอกค่าลับในคำสั่ง <code>login</code> เท่านั้น</p>
      <h3>ตั้งค่าแอป</h3>
      <p>ใช้พาธจริงของโฟลเดอร์ MCP ในตัวอย่างด้านล่าง สำหรับไฟล์ JSON ใช้แบ็กสแลชคู่ในพาธตามตัวอย่าง ถ้าแอปหา <code>uv</code> ไม่เจอ ให้ใช้พาธ <code>uv.exe</code> จาก <code>(Get-Command uv).Source</code></p>

      <details>
        <summary>เชื่อมต่อ Claude Desktop</summary>
        <p>เปิด <b>Settings → Developer → Edit Config</b> เพื่อแก้ <code>%APPDATA%\Claude\claude_desktop_config.json</code> ถ้ามี <code>mcpServers</code> อยู่แล้ว ให้เพิ่ม <code>{serverName}</code> ภายในรายการเดิม</p>
        <pre><code>{stdioJsonConfig}</code></pre>
        <p>ปิด Claude Desktop ให้สนิทแล้วเปิดใหม่ จากนั้นดูว่า <code>{serverName}</code> เปิดอยู่ในรายการ Connectors <a href="https://modelcontextprotocol.io/docs/develop/connect-local-servers">คู่มือ Claude Desktop</a></p>
      </details>

      <details>
        <summary>เชื่อมต่อ Codex</summary>
        <p>เพิ่มส่วนต่อไปนี้ใน <code>%USERPROFILE%\.codex\config.toml</code> ถ้ามี <code>{`[mcp_servers.${serverName}]`}</code> อยู่แล้ว ให้แก้ส่วนเดิมและตั้ง <code>enabled = true</code></p>
        <pre><code>{codexConfig}</code></pre>
        <p>เปิด Codex ใหม่ แล้วรัน <code>codex mcp list</code> ใน PowerShell ควรเห็น <code>{serverName}</code> เป็น <code>enabled</code> <a href="https://learn.chatgpt.com/docs/extend/mcp?surface=cli">คู่มือ Codex</a></p>
      </details>

      <details>
        <summary>เชื่อมต่อ Antigravity</summary>
        <ul>
          <li><b>Antigravity IDE</b> เปิดเมนู <b>…</b> ที่แผง Agent แล้วเลือก <b>MCP Servers → Manage MCP Servers → View raw config</b></li>
          <li><b>Antigravity App</b> ไปที่ <b>Customizations → Installed → MCP Servers</b> แล้วเลือก <b>Copy Config File Path</b> เพื่อหาตำแหน่งไฟล์ตั้งค่า</li>
        </ul>
        <p>เปิด <code>mcp_config.json</code> แล้วเพิ่ม <code>{serverName}</code> ใน <code>mcpServers</code> หากมีรายการเดิมอยู่ ให้เพิ่มเฉพาะรายการใหม่นี้ภายใน <code>mcpServers</code> เดิม</p>
        <pre><code>{stdioJsonConfig}</code></pre>
        <p>บันทึกไฟล์ แล้วกด <b>Refresh</b> ในหน้า Manage MCP Servers หรือเปิดแอปใหม่ ตรวจว่ารายการ <code>{serverName}</code> แสดงเครื่องมือ <code>km_search</code> และ <code>km_get_knowledge</code> <a href="https://antigravity.google/docs/mcp/">คู่มือ MCP ของ Antigravity</a></p>
      </details>

      <h3>ลองค้นจากแอป</h3>
      <p>พิมพ์ “ใช้ {serverName} ค้นความรู้เรื่องบัญชีข้อมูลภาครัฐ 3 เรื่อง พร้อมลิงก์”</p>
      <ul>
        <li>ถ้า <code>check</code> แจ้งว่าไม่มีโทเคน ให้ตรวจ <code>KM_BASE_URL</code> และรัน <code>login</code> สำหรับที่อยู่นั้น</li>
        <li>ถ้าโทเคนหมดอายุหรือถูกเพิกถอน ให้ออกโทเคนใหม่จากหน้านี้ แล้วรัน <code>login</code> อีกครั้ง</li>
      </ul>
    </section>
  )
}
