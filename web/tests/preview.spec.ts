import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/(frontend)/preview/unsaved/data/route'
import { RichBody } from '@/components/RichBody'
import { getContext } from '@/lib/data'
import type { Knowledge } from '@/payload-types'

vi.mock('@/lib/data', () => ({ getContext: vi.fn() }))

const origin = 'http://localhost:3100'
const video = 'https://www.youtube.com/watch?v=LqpSv-Ibn8c'
const text = (value: string) => ({ type: 'text', version: 1, text: value, format: 0, detail: 0, mode: 'normal', style: '' })
const link = (url: string) => ({
  type: 'link', version: 3, format: '', indent: 0, direction: null,
  fields: { linkType: 'custom', url, newTab: true },
  children: [text('เปิดวิดีโอบน YouTube')],
})
const body = (...children: Record<string, unknown>[]): NonNullable<Knowledge['body']> => ({
  root: {
    type: 'root', version: 1, format: '', indent: 0, direction: null,
    children: [{ type: 'paragraph', version: 1, format: '', indent: 0, direction: null, children }],
  },
})
const render = (data: NonNullable<Knowledge['body']>) => renderToStaticMarkup(React.createElement(RichBody, { data }))
const request = (snapshot: object, from = origin) => new Request(origin + '/preview/unsaved/data', {
  method: 'POST',
  headers: { Origin: from, 'Content-Type': 'application/json' },
  body: JSON.stringify(snapshot),
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('YouTube ในเนื้อหาความรู้', () => {
  it.each([link(video), text(video)])('แสดงตัวเล่นและลิงก์จากลิงก์เดี่ยว', (node) => {
    const html = render(body(node))
    expect(html).toContain('src="https://www.youtube-nocookie.com/embed/LqpSv-Ibn8c"')
    expect(html).toContain('href="' + video + '"')
  })

  it('คงลิงก์ในประโยคและลิงก์เว็บไซต์อื่น', () => {
    expect(render(body(text('ดูเพิ่มเติมที่ '), link(video)))).not.toContain('<iframe')
    expect(render(body(link('https://gdcatalog.go.th/')))).toContain('href="https://gdcatalog.go.th/"')
    expect(render(body(link('https://www.youtube.com.evil.example/watch?v=LqpSv-Ibn8c')))).not.toContain('<iframe')
  })
})

describe('ดูตัวอย่างก่อนบันทึกผ่าน JSON', () => {
  it('ส่งคืนเนื้อหาที่กำลังเขียนและแสดงตัวเล่นจากวิดีโอ', async () => {
    vi.stubEnv('APP_URL', origin)
    vi.mocked(getContext).mockResolvedValue({
      payload: {}, user: { name: 'ผู้เขียน', role: 'contributor' },
    } as Awaited<ReturnType<typeof getContext>>)
    const response = await POST(request({ title: 'เนื้อหาที่ยังไม่บันทึก', body: body(link(video)) }))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const article = await response.json()
    expect(article.title).toBe('เนื้อหาที่ยังไม่บันทึก')
    expect(render(article.body)).toContain('<iframe')
  })

  it('จำกัดคำขอจากต่างเว็บไซต์และบัญชีที่ไม่มีสิทธิ์เขียน', async () => {
    vi.stubEnv('APP_URL', origin)
    expect((await POST(request({}, 'https://example.org'))).status).toBe(403)
    expect(getContext).not.toHaveBeenCalled()
    vi.mocked(getContext).mockResolvedValue({ payload: {}, user: { role: 'reader' } } as Awaited<ReturnType<typeof getContext>>)
    expect((await POST(request({}))).status).toBe(403)
  })
})
