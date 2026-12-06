import { LANGUAGES, TONES } from './blocks'
import { parseEmbed } from './embeds'

type N = Record<string, unknown>
/** ลิงก์และภาพที่อ้างถึงต้องอยู่ในชั้นที่ส่งออกช่องทางนี้ได้ ไม่เช่นนั้นส่งเฉพาะข้อความ */
export type MdOptions = { levels: string[]; base: string }
const obj = (v: unknown): N | null => (v && typeof v === 'object' ? (v as N) : null)
const kids = (n: N) => (Array.isArray(n.children) ? (n.children as N[]) : [])
const label = (l: { label: string; value: string }[], v: unknown) => l.find((x) => x.value === v)?.label ?? ''

const fence = (code: string, lang = '') => {
  const f = '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)))
  return `${f}${lang}\n${code}\n${f}`
}

function inline(n: N, o: MdOptions): string {
  if (n.type === 'linebreak') return '\n'
  if (n.type === 'tab') return '\t'
  if (n.type === 'text') {
    const t = String(n.text ?? '')
    const f = Number(n.format ?? 0)
    if (!t.trim()) return t
    const [, a, s, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(t)!
    const marks = f & 16 ? '`' : `${f & 1 ? '**' : ''}${f & 2 ? '*' : ''}${f & 4 ? '~~' : ''}`
    return a + marks + s + [...marks].reverse().join('') + z
  }
  const text = kids(n).map((k) => inline(k, o)).join('')
  if (n.type !== 'link' && n.type !== 'autolink') return text
  const f = obj(n.fields) ?? {}
  let url = typeof f.url === 'string' ? f.url : ''
  if (f.linkType === 'internal') {
    const d = obj(obj(f.doc)?.value)
    const open = d && d._status === 'published' && d.stage !== 'archived' && o.levels.includes(String(d.accessLevel))
    url = open ? `${o.base}/k/${d.shortId}` : ''
  }
  if (url.startsWith('/')) url = o.base + url
  return /^(https?:|mailto:)/i.test(url) ? `[${text}](<${url.replace(/[<>\s]/g, encodeURIComponent)}>)` : text
}

function list(n: N, o: MdOptions, depth: number): string {
  let i = Number(n.start ?? 1)
  return kids(n)
    .map((li) => {
      const nested = kids(li).filter((k) => k.type === 'list')
      const text = kids(li).filter((k) => k.type !== 'list').map((k) => inline(k, o)).join('').trim()
      const mark = n.listType === 'number' ? `${i}.` : n.listType === 'check' ? `- [${li.checked ? 'x' : ' '}]` : '-'
      if (text) i++
      const own = text ? `${'   '.repeat(depth)}${mark} ${text.replace(/\n/g, `\n${'   '.repeat(depth + 1)}`)}` : ''
      return [own, ...nested.map((k) => list(k, o, depth + 1))].filter(Boolean).join('\n')
    })
    .join('\n')
}

function table(n: N, o: MdOptions): string {
  const rows = kids(n).map((r) => kids(r).map((c) => kids(c).map((k) => block(k, o)).join(' ').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim()))
  const w = Math.max(0, ...rows.map((r) => r.length))
  if (!w) return ''
  const line = (r: string[]) => `| ${Array.from({ length: w }, (_, i) => r[i] ?? '').join(' | ')} |`
  return [line(rows[0]), `|${' --- |'.repeat(w)}`, ...rows.slice(1).map(line)].join('\n')
}

function block(n: N, o: MdOptions): string {
  const text = () => kids(n).map((k) => inline(k, o)).join('').trim()
  switch (n.type) {
    case 'heading': return `${'#'.repeat(Number(String(n.tag).slice(1)) || 2)} ${text()}`
    case 'list': return list(n, o, 0)
    case 'quote': return text().replace(/^/gm, '> ')
    case 'horizontalrule': return '---'
    case 'table': return table(n, o)
    case 'upload': {
      const m = obj(n.value)
      return m && o.levels.includes(String(m.accessLevel)) && m.alt ? `[ภาพ: ${String(m.alt)}]` : ''
    }
    case 'block': {
      const f = obj(n.fields) ?? {}
      const s = (k: string) => (typeof f[k] === 'string' ? (f[k] as string) : '')
      if (f.blockType === 'code') return [s('filename') && `**${s('filename')}**`, fence(s('code'), LANGUAGES.some((l) => l.value === f.language) ? s('language') : '')].filter(Boolean).join('\n')
      if (f.blockType === 'callout') return `**${s('title') || label(TONES, f.tone)}**\n${s('text')}`.replace(/^/gm, '> ')
      if (f.blockType === 'embed') {
        const e = parseEmbed(f.url)
        return e ? [`[${s('title')}](<${e.href}>)`, s('description')].filter(Boolean).join('\n') : ''
      }
      return ''
    }
    default: return text()
  }
}

/** แปลงเนื้อหา Lexical เป็น Markdown ทีละบล็อก */
export function toBlocks(body: unknown, o: MdOptions): string[] {
  const root = obj(obj(body)?.root)
  return root ? kids(root).map((n) => block(n, o)).filter((s) => s.trim()) : []
}

/** แบ่งเป็นตอน ขึ้นตอนใหม่ที่หัวข้อเมื่อยาวพอ ไม่ตัดกลางบล็อก */
export function toParts(blocks: string[], soft = 4000, hard = 8000): string[] {
  const out: string[] = []
  let cur: string[] = []
  let n = 0
  for (const b of blocks) {
    if (cur.length && ((/^#{1,6} /.test(b) && n >= soft) || n + b.length > hard)) {
      out.push(cur.join('\n\n'))
      cur = []
      n = 0
    }
    cur.push(b)
    n += b.length
  }
  if (cur.length) out.push(cur.join('\n\n'))
  return out.length ? out : ['']
}
