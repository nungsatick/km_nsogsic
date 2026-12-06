import { randomBytes } from 'crypto'
import { LANGUAGES } from './blocks'

type N = Record<string, unknown>
const node = (type: string, children: N[], x: N = {}): N => ({ type, version: 1, children, direction: 'ltr', format: '', indent: 0, ...x })
const txt = (text: string, format = 0): N => ({ type: 'text', version: 1, text, format, detail: 0, mode: 'normal', style: '' })

/** ตัวหนา เอียง ขีดฆ่า โค้ด และลิงก์ http(s)/mailto เท่านั้น */
function inline(s: string, format = 0): N[] {
  const out: N[] = []
  const re = /(`+)(.+?)\1(?!`)|\*\*(.+?)\*\*|~~(.+?)~~|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|\[([^\]]+)\]\(<?((?:https?:\/\/|mailto:)[^\s<>)]+)>?\)|(https?:\/\/[^\s<>)"'`]+)/g
  let at = 0
  for (const m of s.matchAll(re)) {
    if (m.index > at) out.push(txt(s.slice(at, m.index), format))
    at = m.index + m[0].length
    const link = (kids: N[], url: string) => node('link', kids, { version: 3, id: randomBytes(12).toString('hex'), fields: { linkType: 'custom', newTab: true, url } })
    if (m[2] != null) out.push(txt(m[2].trim() || m[2], format | 16))
    else if (m[3] != null) out.push(...inline(m[3], format | 1))
    else if (m[4] != null) out.push(...inline(m[4], format | 4))
    else if (m[5] != null) out.push(...inline(m[5], format | 2))
    else if (m[6] != null) out.push(link(inline(m[6], format), m[7]))
    else out.push(link([txt(m[8], format)], m[8]))
  }
  if (at < s.length) out.push(txt(s.slice(at), format))
  return out
}
const lines = (ls: string[]) => ls.flatMap((l, i) => [...(i ? [{ type: 'linebreak', version: 1 }] : []), ...inline(l)])
const para = (kids: N[]) => node('paragraph', kids, { textFormat: 0, textStyle: '' })

const ITEM = /^(\s*)(?:[-*+]|(\d{1,4})[.)])\s+(.*)$/
type Item = { depth: number; num: number | null; text: string }
function list(items: Item[]): N[] {
  const out: N[] = []
  for (let i = 0; i < items.length; ) {
    const depth = items[i].depth
    const ordered = items[i].num != null
    const start = items[i].num ?? 1
    const lis: N[] = []
    while (i < items.length && (items[i].depth > depth || (items[i].num != null) === ordered)) {
      if (items[i].depth > depth) {
        const from = i
        while (i < items.length && items[i].depth > depth) i++
        lis.push(node('listitem', list(items.slice(from, i)), { value: lis.length + 1 }))
      } else lis.push(node('listitem', inline(items[i++].text), { value: lis.length + 1 }))
    }
    out.push(node('list', lis, { listType: ordered ? 'number' : 'bullet', tag: ordered ? 'ol' : 'ul', start }))
  }
  return out
}
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim())

/** แปลง Markdown เป็นเนื้อหา Lexical ตามบล็อกที่ตัวแก้ไขรองรับ HTML กลายเป็นข้อความธรรมดา */
export function fromMarkdown(md: string): N[] {
  const L = md.replace(/\r\n?/g, '\n').split('\n')
  const out: N[] = []
  for (let i = 0; i < L.length; ) {
    const l = L[i]
    const f = /^\s*(`{3,}|~{3,})\s*([\w+-]*)/.exec(l)
    if (f) {
      const code: string[] = []
      for (i++; i < L.length && !(L[i].trim().startsWith(f[1]) && !L[i].trim().replaceAll(f[1][0], '')); i++) code.push(L[i])
      i++
      const lang = { bash: 'shell', sh: 'shell', js: 'javascript', ts: 'typescript', py: 'python', yml: 'yaml' }[f[2]] ?? f[2]
      // code block จำกัด 20,000 ตัวอักษร ตัวเรียกจำกัดความยาวรวมไว้ต่ำกว่านี้แล้ว
      out.push({ type: 'block', version: 2, format: '', fields: { id: randomBytes(12).toString('hex'), blockName: '', blockType: 'code', language: LANGUAGES.some((x) => x.value === lang) ? lang : 'text', code: code.join('\n') } })
      continue
    }
    if (!l.trim()) { i++; continue }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l)
    if (h) { out.push(node('heading', inline(h[2]), { tag: `h${Math.min(4, Math.max(2, h[1].length))}` })); i++; continue }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push({ type: 'horizontalrule', version: 1 }); i++; continue }
    if (l.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(L[i + 1] ?? '')) {
      const rows = [cells(l)]
      for (i += 2; i < L.length && L[i].includes('|') && L[i].trim(); i++) rows.push(cells(L[i]))
      const w = rows[0].length
      out.push(node('table', rows.map((r, y) => node('tablerow', Array.from({ length: w }, (_, x) => node('tablecell', [para(inline(r[x] ?? ''))], { colSpan: 1, rowSpan: 1, headerState: y ? 0 : 1, backgroundColor: null }))))))
      continue
    }
    if (ITEM.test(l)) {
      const items: Item[] = []
      for (; i < L.length; i++) {
        const m = ITEM.exec(L[i])
        if (m) items.push({ depth: Math.floor(m[1].replace(/\t/g, '   ').length / 2), num: m[2] ? Number(m[2]) : null, text: m[3] })
        else if (L[i].trim() && /^\s{2,}/.test(L[i]) && !/^\s*(`{3}|~{3})/.test(L[i])) items[items.length - 1].text += ` ${L[i].trim()}`
        else break
      }
      out.push(...list(items))
      continue
    }
    if (/^\s*>/.test(l)) {
      const q: string[] = []
      for (; i < L.length && /^\s*>/.test(L[i]); i++) q.push(L[i].replace(/^\s*>\s?/, ''))
      out.push(node('quote', lines(q)))
      continue
    }
    const p: string[] = []
    for (; i < L.length && L[i].trim() && !/^\s*(#{1,6}\s|>|`{3}|~{3})/.test(L[i]) && !ITEM.test(L[i]); i++) p.push(L[i].trim())
    if (!p.length) p.push(L[i++].trim())
    out.push(para(lines(p)))
  }
  return out
}

/** ข้อมูลที่ไม่ควรอยู่ในคลังความรู้ ตรวจด้วยรูปแบบ คืนเฉพาะชนิดที่พบ ไม่คืนค่า */
export function findSecrets(s: string): string[] {
  const t = s.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
  const ips = [...t.matchAll(/(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.]*\d)/g)].filter((m) => m.slice(1).every((x) => Number(x) < 256) && !/^(127\.0\.0\.1|0\.0\.0\.0)$/.test(m[0]))
  const found: [string, boolean][] = [
    ['เลข IP', ips.length > 0],
    ['อีเมล', /[\w.+-]+@[\w-]+(\.[\w-]+)+/.test(t)],
    ['หมายเลขโทรศัพท์', /(?<![\d.])0\d{1,2}[- ]?\d{3}[- ]?\d{4}(?!\d)/.test(t)],
    ['เลขประจำตัวประชาชน', /(?<!\d)\d[- ]?\d{4}[- ]?\d{5}[- ]?\d{2}[- ]?\d(?!\d)/.test(t)],
    ['รหัสผ่านหรือโทเคน', /-----BEGIN [A-Z ]*PRIVATE KEY|kmgsic_[\w-]{20,}|\beyJ[\w-]{10,}\.[\w-]{10,}|\/\/[^\s/:@]+:[^\s/@]+@|(password|passwd|pwd|secret|token|api[_-]?key|รหัสผ่าน)["']?\s*[:=]\s*["']?(?![<{$*xX]|\.\.\.)[^\s"'<>]{4,}/i.test(t)],
  ]
  return found.filter(([, y]) => y).map(([n]) => n)
}
