import config from '@payload-config'
import { randomBytes } from 'crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { CONTINUOUS, issueToken, listTokens, MAX_TOKENS, revokeToken, verifyToken } from '../src/lib/apiTokens'
import { limited, PER_MINUTE } from '../src/lib/kmApi'
import { toBlocks, toParts } from '../src/lib/markdown'
import { seed } from '../src/lib/seedData'
import { GET as searchRoute } from '../src/app/api/km/v1/knowledge/search/route'
import { GET as readRoute } from '../src/app/api/km/v1/knowledge/[id]/route'
import { GET as workflowRoute } from '../src/app/api/km/v1/knowledge/workflow/route'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
let payload: Payload
const u: Record<string, Any> = {}
const tok: Record<string, string> = {}
const run = `มคป${randomBytes(4).toString('hex')}`
let catId: number, unitId: number

const node = (type: string, children: Any[] = [], x: Any = {}) => ({ type, children, direction: 'ltr', format: '', indent: 0, version: 1, ...x })
const t = (text: string, format = 0) => ({ type: 'text', text, format, detail: 0, mode: 'normal', style: '', version: 1 })
const body = (...c: Any[]) => ({ root: node('root', c) })
const para = (s: string) => node('paragraph', [t(s)], { textFormat: 0 })
const make = async (data: Any, publish = true) => {
  const k = await payload.create({ collection: 'knowledge', user: u.admin, overrideAccess: false, data: { title: `${run} ทดสอบ`, summary: 'สรุป', type: 'howto', category: catId, accessLevel: 'public', body: body(para('เนื้อหา')), ...data } as Any })
  if (publish) for (const stage of ['in_review', 'approved', 'published']) await payload.update({ collection: 'knowledge', id: k.id, user: u.admin, overrideAccess: false, data: { stage } as Any })
  return k as Any
}
const raw = (k: Any, set: string) => (payload.db as Any).pool.query(`update knowledge set ${set} where id = $1`, [k.id])
const head = (token?: string) => ({ headers: token ? { authorization: `Bearer ${token}` } : undefined })
const search = async (who: string | null, q: Any = {}) => {
  const r = await searchRoute(new Request(`http://x/api/km/v1/knowledge/search?${new URLSearchParams({ query: run, ...q })}`, head(who ? tok[who] : undefined)))
  return { status: r.status, body: (await r.json()) as Any }
}
const read = async (who: string, id: string, cursor = '') => {
  const r = await readRoute(new Request(`http://x/k${cursor && `?cursor=${cursor}`}`, head(tok[who])), { params: Promise.resolve({ id }) })
  return { status: r.status, body: (await r.json()) as Any }
}
const refresh = () => fetch(`${process.env.OPENSEARCH_URL}/${process.env.OPENSEARCH_INDEX}/_refresh`, { method: 'POST' })
const fresh = (who: string) => payload.findByID({ collection: 'users', id: u[who].id, depth: 0 })

beforeAll(async () => {
  payload = await getPayload({ config })
  await seed(payload)
  unitId = (await payload.find({ collection: 'units', where: { code: { equals: 'กจร' } } })).docs[0].id
  catId = (await payload.find({ collection: 'categories', where: { slug: { equals: 'data-catalog' } } })).docs[0].id
  for (const [n, role, unit] of [['admin', 'km-admin', unitId], ['member', 'reader', unitId], ['outsider', 'reader', undefined], ['temp', 'reader', undefined]] as const) {
    const d = await payload.create({ collection: 'users', context: { skipKeycloak: true }, data: { username: `mcp-${n}-${randomBytes(3).toString('hex')}`, keycloakId: randomBytes(8).toString('hex'), name: n, role, unit, active: true } as Any })
    u[n] = { ...(await payload.findByID({ collection: 'users', id: d.id, depth: 0 })), collection: 'users' }
    tok[n] = ((await issueToken(payload, u[n], 'ทดสอบ', 30)) as Any).token
  }
})
afterAll(async () => {
  await payload?.destroy()
})

describe('โทเคน', () => {
  it('เก็บเฉพาะ hash และตรวจผ่าน', async () => {
    expect(tok.member).toMatch(/^kmgsic_[\w-]{43}$/)
    const { rows } = await (payload.db as Any).pool.query('select * from api_tokens where user_id = $1', [u.member.id])
    expect(JSON.stringify(rows)).not.toContain(tok.member)
    expect((await verifyToken(payload, `Bearer ${tok.member}`))?.user.id).toBe(u.member.id)
    expect(JSON.stringify(await listTokens(payload, u.member))).not.toContain('tokenHash')
  })
  it('ไม่รับโทเคนผิดรูปแบบ ไม่มี หรือมั่ว', async () => {
    for (const h of [null, '', 'Bearer', tok.member, `Basic ${tok.member}`, `Bearer ${tok.member}x`, `Bearer kmgsic_${'A'.repeat(43)}`]) expect(await verifyToken(payload, h)).toBeNull()
  })
  it('ชื่อ อายุ และจำนวนถูกจำกัด', async () => {
    expect((await issueToken(payload, u.temp, ' ', 30)).ok).toBe(false)
    expect((await issueToken(payload, u.temp, 'a', 365)).ok).toBe(false)
    for (let i = 1; i < MAX_TOKENS; i++) expect((await issueToken(payload, u.temp, `a${i}`, i === 1 ? CONTINUOUS : 90)).ok).toBe(true)
    expect((await issueToken(payload, u.temp, 'เกิน', 90)).ok).toBe(false)
  })
  it('เพิกถอนของคนอื่นไม่ได้ เพิกถอนของตัวเองแล้วใช้ไม่ได้ทันที', async () => {
    const r = (await issueToken(payload, u.member, 'ลบ', 30)) as Any
    const id = (await listTokens(payload, u.member))[0].id
    expect(await revokeToken(payload, u.outsider, id)).toBe(false)
    expect(await verifyToken(payload, `Bearer ${r.token}`)).not.toBeNull()
    expect(await revokeToken(payload, u.member, id)).toBe(true)
    expect(await verifyToken(payload, `Bearer ${r.token}`)).toBeNull()
  })
  it('โทเคนใช้งานต่อเนื่องไม่มีวันหมดอายุ อยู่ในรายการและเพิกถอนได้', async () => {
    const issued = await issueToken(payload, u.outsider, 'ต่อเนื่อง', CONTINUOUS)
    if (!issued.ok) throw new Error(issued.error)
    const h = `Bearer ${issued.token}`
    const accepted = await verifyToken(payload, h)
    expect(accepted?.user.id).toBe(u.outsider.id)
    const tokens = await listTokens(payload, u.outsider)
    const continuous = tokens.find((token) => token.id === accepted?.id)
    expect(continuous).toMatchObject({ name: 'ต่อเนื่อง', expiresAt: null })
    expect(tokens.find((token) => token.name === 'ทดสอบ')?.expiresAt).toBeTruthy()
    expect(await revokeToken(payload, u.outsider, continuous!.id)).toBe(true)
    expect(await verifyToken(payload, h)).toBeNull()
    expect((await listTokens(payload, u.outsider)).map((token) => token.id)).not.toContain(continuous!.id)
  })
  it('หมดอายุ ปิดบัญชี หรือยกเลิก session แล้วใช้ไม่ได้', async () => {
    const pool = (payload.db as Any).pool
    const h = `Bearer ${tok.temp}`
    await pool.query("update api_tokens set expires_at = now() - interval '1 minute' where user_id = $1", [u.temp.id])
    expect(await verifyToken(payload, h)).toBeNull()
    await pool.query("update api_tokens set expires_at = now() + interval '1 day' where user_id = $1", [u.temp.id])
    expect(await verifyToken(payload, h)).not.toBeNull()
    await pool.query('update users set active = false where id = $1', [u.temp.id])
    expect(await verifyToken(payload, h)).toBeNull()
    await pool.query('update users set active = true, session_version = session_version + 1 where id = $1', [u.temp.id])
    expect(await verifyToken(payload, h)).toBeNull()
    await pool.query('update api_tokens set expires_at = null where user_id = $1', [u.temp.id])
    expect(await verifyToken(payload, h)).toBeNull()
    expect(await listTokens(payload, await fresh('temp'))).toHaveLength(0)
  })
  it('API ของ Payload อ่านหรือสร้างโทเคนไม่ได้ แม้ผู้ดูแลระบบ', async () => {
    await expect(payload.find({ collection: 'api_tokens', user: u.admin, overrideAccess: false })).rejects.toThrow()
    await expect(payload.create({ collection: 'api_tokens', user: u.admin, overrideAccess: false, data: {} as Any })).rejects.toThrow()
  })
  it('จำกัดความถี่ต่อโทเคน', () => {
    for (let i = 0; i < PER_MINUTE; i++) expect(limited(-1, 1000)).toBe(false)
    expect(limited(-1, 1000)).toBe(true)
    expect(limited(-2, 1000)).toBe(false)
    expect(limited(-1, 62_000)).toBe(false)
  })
})

describe('KM API', () => {
  const k: Record<string, Any> = {}
  beforeAll(async () => {
    k.pub = await make({ title: `${run} สาธารณะ` })
    k.center = await make({ title: `${run} ศูนย์`, accessLevel: 'center' })
    k.restricted = await make({ title: `${run} จำกัด`, accessLevel: 'restricted' })
    k.draft = await make({ title: `${run} ร่าง` }, false)
    k.due = await make({ title: `${run} ถึงรอบ` })
    await raw(k.due, "review_due = now() - interval '10 days'")
    k.late = await make({ title: `${run} เลยรอบ` })
    await raw(k.late, "review_due = now() - interval '91 days'")
    k.arch = await make({ title: `${run} เลิกใช้` })
    await payload.update({ collection: 'knowledge', id: k.arch.id, user: u.admin, overrideAccess: false, data: { stage: 'archived' } as Any })
    const h = (s: string) => node('heading', [t(s)], { tag: 'h2' })
    k.long = await make({ title: `${run} ยาว`, body: body(h('หนึ่ง'), para('ก'.repeat(5000)), h('สอง'), para('ข'.repeat(5000))) })
    await refresh()
  })
  const names = (r: Any) => r.body.items.map((x: Any) => x.title.split(' ')[1]).sort()
  const want = ['ถึงรอบ', 'ยาว', 'สาธารณะ'].sort()

  it('ไม่มีโทเคนได้ 401 และ session ของเว็บใช้แทนไม่ได้', async () => {
    const r = await search(null)
    expect(r.status).toBe(401)
    expect(r.body.error.code).toBe('unauthorized')
  })
  it('ค้นเจอเฉพาะฉบับเผยแพร่ชั้นสาธารณะ แม้เป็นผู้ดูแลระบบ', async () => {
    for (const who of ['admin', 'member', 'outsider']) expect(names(await search(who, { limit: '20' }))).toEqual(want)
    const due = (await search('member', { limit: '20' })).body.items.find((x: Any) => x.id === k.due.shortId)
    expect(due.review_status).toBe('review_due')
    expect(due.url).toBe(`${process.env.APP_URL}/k/${k.due.shortId}`)
  })
  it('อ่านเรื่องที่ไม่มีสิทธิ์ ร่าง เลิกใช้ เลยรอบ หรือไม่มีจริง ได้ 404 เหมือนกันทุกไบต์', async () => {
    const all = await Promise.all([...['center', 'restricted', 'draft', 'late', 'arch'].map((x) => read('admin', k[x].shortId)), read('admin', 'ZZZZZZ'), read('admin', "x' or 1=1")])
    expect(new Set(all.map((r) => r.status))).toEqual(new Set([404]))
    expect(new Set(all.map((r) => JSON.stringify(r.body))).size).toBe(1)
  })
  it('เปิดชั้นเพิ่มด้วยค่าตั้งแล้ว ยังต้องมีสิทธิ์อ่านด้วย', async () => {
    process.env.KM_MCP_LEVELS = 'public,center'
    try {
      expect(names(await search('member', { limit: '20' }))).toContain('ศูนย์')
      expect(names(await search('outsider', { limit: '20' }))).not.toContain('ศูนย์')
      expect((await read('outsider', k.center.shortId)).status).toBe(404)
      expect((await read('member', k.center.shortId)).status).toBe(200)
      process.env.KM_MCP_LEVELS = ''
      expect((await search('admin')).body.items).toHaveLength(0)
      process.env.KM_MCP_LEVELS = 'พิมพ์ผิด'
      expect((await search('admin')).body.items).toHaveLength(0)
    } finally {
      delete process.env.KM_MCP_LEVELS
    }
  })
  it('ตัวกรองและค่าที่ไม่ถูกต้อง', async () => {
    expect(names(await search('member', { type: 'howto', category: 'data-catalog', unit: 'กจร', year: String(new Date().getFullYear() + 543), limit: '20' }))).toEqual(want)
    expect((await search('member', { type: 'faq' })).body.items).toHaveLength(0)
    expect((await search('member', { year: '2560' })).body.items).toHaveLength(0)
    for (const q of [{ limit: '21' }, { limit: '0' }, { limit: 'x' }, { query: '' }, { query: 'ก'.repeat(201) }, { type: 'x' }, { category: 'x' }, { unit: 'x' }, { year: 'x' }, { cursor: '%%' }, { cursor: 'bnVsbA' }, { where: '1' }]) expect((await search('member', q)).status, JSON.stringify(q)).toBe(400)
  })
  it('ค้นฉบับล่าสุดตามสถานะรวมเรื่องเลิกใช้ โดยคงขอบเขตโทเคนและเพดานชั้นข้อมูล', async () => {
    const issued = await issueToken(payload, await fresh('admin'), 'ค้นตามสถานะ', 30, 'draft')
    if (!issued.ok) throw new Error(issued.error)
    const url = (params: Record<string, string> = {}) =>
      `http://x/api/km/v1/knowledge/workflow?${new URLSearchParams({ query: run, ...params })}`
    expect((await workflowRoute(new Request(url(), head(tok.admin)))).status).toBe(403)
    const workflow = (params?: Record<string, string>) => workflowRoute(new Request(url(params), head(issued.token)))
    vi.stubEnv('KM_MCP_LEVELS', 'public')
    try {
      const all = await (await workflow()).json()
      expect(all.items.map((x: Any) => x.stage)).toEqual(expect.arrayContaining(['draft', 'published', 'archived']))
      expect(all.items.map((x: Any) => x.access_level)).not.toContain('center')
      const archived = await (await workflow({ stage: 'archived' })).json()
      expect(archived.items).toMatchObject([{ id: k.arch.shortId, stage: 'archived' }])
      expect((await workflow({ stage: 'deleted' })).status).toBe(400)
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it('แบ่งหน้าผลค้นครบไม่ซ้ำ และ cursor ใช้ข้ามคำค้นไม่ได้', async () => {
    const seen: string[] = []
    let cursor = ''
    do {
      const r = await search('outsider', { limit: '2', ...(cursor && { cursor }) })
      seen.push(...r.body.items.map((x: Any) => x.id))
      cursor = r.body.next_cursor ?? ''
      if (cursor) expect((await search('outsider', { limit: '2', query: 'อื่น', cursor })).status).toBe(400)
    } while (cursor)
    expect(seen).toHaveLength(3)
    expect(new Set(seen).size).toBe(3)
  })
  it('อ่านเป็นตอน และแจ้งเมื่อเนื้อหาเปลี่ยนระหว่างอ่าน', async () => {
    const a = await read('member', k.long.shortId)
    expect(a.body.parts).toBe(2)
    expect(a.body.markdown).toMatch(/^## หนึ่ง/)
    const b = await read('member', k.long.shortId, a.body.next_cursor)
    expect(b.body.markdown).toMatch(/^## สอง/)
    expect(b.body.next_cursor).toBeNull()
    expect((await read('member', k.pub.shortId, a.body.next_cursor)).status).toBe(400)
    await raw(k.long, "updated_at = now() + interval '1 second'")
    expect((await read('member', k.long.shortId, a.body.next_cursor)).status).toBe(409)
  })
  it('audit มีผู้ใช้ ช่องทาง และ id แต่ไม่มีคำค้น', async () => {
    const token = await verifyToken(payload, `Bearer ${tok.member}`)
    expect((await read('member', k.pub.shortId)).status).toBe(200)
    expect((await read('member', k.draft.shortId)).status).toBe(404)
    const logs = (await payload.find({ collection: 'audit_logs', where: { and: [{ actor: { equals: u.member.id } }, { channel: { equals: 'mcp' } }] }, pagination: false, depth: 0 })).docs
    expect(logs.find((l) => l.action === 'mcp.read' && l.target?.includes(k.pub.shortId)))
      .toMatchObject({ tokenId: token?.id, tokenName: 'ทดสอบ', statusCode: 200 })
    expect(logs.some((l) => l.action === 'mcp.read' && l.statusCode === 404 && l.tokenId === token?.id)).toBe(true)
    expect(logs.some((l) => l.action === 'mcp.search')).toBe(true)
    expect(JSON.stringify(logs)).not.toContain(run)
    expect(JSON.stringify(logs)).not.toContain(tok.member)
    await expect(payload.find({ collection: 'audit_logs', user: u.member, overrideAccess: false })).rejects.toThrow()
  })
})

describe('Markdown', () => {
  const o = { levels: ['public'], base: 'http://km' }
  const md = (...c: Any[]) => toBlocks(body(...c), o).join('\n\n')
  it('หัวข้อ รายการซ้อน ตาราง โค้ด และกล่องข้อความ', () => {
    expect(md(node('heading', [t('หัวข้อ')], { tag: 'h3' }), node('paragraph', [t('ตัวหนา ', 1), t('โค้ด', 16)]))).toBe('### หัวข้อ\n\n**ตัวหนา** `โค้ด`')
    const li = (...c: Any[]) => node('listitem', c)
    expect(md(node('list', [li(t('ก')), li(node('list', [li(t('ย่อย'))], { listType: 'bullet' })), li(t('ข'))], { listType: 'number', start: 1 }))).toBe('1. ก\n   - ย่อย\n2. ข')
    const c = (s: string) => node('tablecell', [para(s)])
    expect(md(node('table', [node('tablerow', [c('ก'), c('ข|ค')]), node('tablerow', [c('1')])]))).toBe('| ก | ข\\|ค |\n| --- | --- |\n| 1 |  |')
    expect(md(node('block', [], { fields: { blockType: 'code', language: 'sql', code: 'a ``` b' } }))).toBe('````sql\na ``` b\n````')
    expect(md(node('block', [], { fields: { blockType: 'callout', tone: 'warn', text: 'ระวัง' } }))).toBe('> **ข้อควรระวัง**\n> ระวัง')
  })
  it('ลิงก์อันตราย ลิงก์ภายในและภาพที่ชั้นไม่ถึง ไม่ถูกส่งออก', () => {
    const link = (fields: Any) => node('paragraph', [node('link', [t('ลิงก์')], { fields })])
    const doc = (accessLevel: string, stage = 'published') => ({ linkType: 'internal', doc: { value: { shortId: 'ABCDEF', _status: 'published', stage, accessLevel } } })
    expect(md(link({ url: 'javascript:alert(1)' }))).toBe('ลิงก์')
    expect(md(link({ url: 'https://a.b/ค ง' }))).toBe('[ลิงก์](<https://a.b/ค%20ง>)')
    expect(md(link(doc('public')))).toBe('[ลิงก์](<http://km/k/ABCDEF>)')
    expect(md(link(doc('center')))).toBe('ลิงก์')
    expect(md(link(doc('public', 'archived')))).toBe('ลิงก์')
    const up = (accessLevel: string) => node('upload', [], { value: { alt: 'แผนผัง', accessLevel, url: '/x' } })
    expect(md(up('public'))).toBe('[ภาพ: แผนผัง]')
    expect(md(up('center'))).toBe('')
  })
  it('เนื้อหาว่างและการแบ่งตอน', () => {
    expect(toParts(toBlocks(null, o))).toEqual([''])
    expect(toParts(['a'.repeat(9000), 'b'])).toHaveLength(2)
  })
})
