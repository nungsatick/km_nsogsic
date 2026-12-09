import React from 'react'

const projectPath = String.raw`C:\path\to\km-gsic-mcp`
const baseUrl = new URL(process.env.APP_URL || 'http://localhost:3100').origin
const args = ['run', '--project', projectPath, '--locked', 'km-gsic-mcp']
const stdioJsonConfig = JSON.stringify({
  mcpServers: { 'km-gsic': { command: 'uv', args, env: { KM_BASE_URL: baseUrl } } },
}, null, 2)
const codexConfig = [
  '[mcp_servers.km-gsic]',
  'command = "uv"',
  `args = ["run", "--project", '${projectPath}', "--locked", "km-gsic-mcp"]`,
  `env = { KM_BASE_URL = ${JSON.stringify(baseUrl)} }`,
].join('\n')
const setupCommands = [
  `$env:KM_BASE_URL = "${baseUrl}"`,
  'uv sync --locked --no-dev',
  'uv run --locked km-gsic-mcp login',
  'uv run --locked km-gsic-mcp check',
].join('\n')

export function McpSetupGuide() {
  return (
    <section id="mcp-setup" className="prose" aria-labelledby="mcp-setup-heading">
      <h2 id="mcp-setup-heading">วิธีเชื่อมต่อ km-gsic-mcp</h2>
      <p>คู่มือนี้ใช้กับ Windows และระบบ KM ที่ <code>{baseUrl}</code></p>
      <ol>
        <li>ติดตั้ง <a href="https://docs.astral.sh/uv/getting-started/installation/">uv</a> และดาวน์โหลด <a href="https://github.com/nungsatick/km-gsic-mcp">โปรเจกต์ km-gsic-mcp</a> ลงเครื่อง</li>
        <li>ออกโทเคนจากหน้านี้ เลือกสิทธิ์อ่านอย่างเดียวสำหรับการค้นหาและอ่านความรู้</li>
        <li>เปิด PowerShell ในโฟลเดอร์ <code>km-gsic-mcp</code> แล้วรันคำสั่งต่อไปนี้ วางโทเคนเมื่อคำสั่ง <code>login</code> ขอให้กรอก</li>
      </ol>
      <pre><code>{setupCommands}</code></pre>
      <p className="muted">โปรแกรมเก็บโทเคนใน Windows Credential Manager ตามที่อยู่ระบบ ใช้ <code>KM_BASE_URL</code> ค่าเดียวกันตอน <code>login</code> และในแอป เก็บโทเคนออกจากไฟล์ตั้งค่าและแชต</p>
      <p>แทน <code>{projectPath}</code> ด้วยพาธเต็มของโฟลเดอร์จริง ถ้าแอปหา <code>uv</code> ไม่เจอ ใช้พาธของ <code>uv.exe</code> ที่ได้จาก <code>(Get-Command uv).Source</code></p>

      <details>
        <summary>เชื่อมต่อ Claude Desktop</summary>
        <p>เปิด <b>Settings → Developer → Edit Config</b> เพื่อแก้ <code>%APPDATA%\Claude\claude_desktop_config.json</code> ถ้ามี <code>mcpServers</code> อยู่แล้ว ให้เพิ่ม <code>km-gsic</code> ภายในรายการเดิม ในไฟล์ JSON ให้ใช้แบ็กสแลชคู่ในพาธตามตัวอย่าง</p>
        <pre><code>{stdioJsonConfig}</code></pre>
        <p>ปิด Claude Desktop ให้สนิทแล้วเปิดใหม่ จากนั้นดูว่า <code>km-gsic</code> เปิดอยู่ในรายการ Connectors <a href="https://modelcontextprotocol.io/docs/develop/connect-local-servers">คู่มือ Claude Desktop</a></p>
      </details>

      <details>
        <summary>เชื่อมต่อ Codex</summary>
        <p>เพิ่มส่วนต่อไปนี้ใน <code>%USERPROFILE%\.codex\config.toml</code> ถ้ามี <code>[mcp_servers.km-gsic]</code> แล้ว ให้แก้ส่วนเดิม</p>
        <pre><code>{codexConfig}</code></pre>
        <p>เปิด Codex ใหม่แล้วดูรายการ MCP หรือรัน <code>codex mcp list</code> ใน PowerShell ควรเห็น <code>km-gsic</code> <a href="https://developers.openai.com/codex/mcp">คู่มือ Codex</a></p>
      </details>

      <details>
        <summary>เชื่อมต่อ Antigravity</summary>
        <ul>
          <li><b>Antigravity IDE</b> เปิดเมนู <b>…</b> ที่แผง Agent แล้วเลือก <b>MCP Servers → Manage MCP Servers → View raw config</b></li>
          <li><b>Antigravity App</b> ไปที่ <b>Customizations → Installed → MCP Servers</b> แล้วเลือก <b>Copy Config File Path</b> เพื่อหาตำแหน่งไฟล์ตั้งค่า</li>
        </ul>
        <p>เปิด <code>mcp_config.json</code> แล้วเพิ่ม <code>km-gsic</code> ใน <code>mcpServers</code> หากมีรายการเดิมอยู่ ให้เพิ่มเฉพาะรายการใหม่นี้ภายใน <code>mcpServers</code> เดิม</p>
        <pre><code>{stdioJsonConfig}</code></pre>
        <p>บันทึกไฟล์ แล้วกด <b>Refresh</b> ในหน้า Manage MCP Servers หรือเปิดแอปใหม่ ตรวจว่ารายการ <code>km-gsic</code> แสดงเครื่องมือ <code>km_search</code> และ <code>km_get_knowledge</code> <a href="https://antigravity.google/docs/mcp/">คู่มือ MCP ของ Antigravity</a></p>
      </details>
    </section>
  )
}
