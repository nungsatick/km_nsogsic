/** เว็บที่แสดงเป็นกรอบในหน้าความรู้ได้ เว็บอื่นแสดงเป็นการ์ดลิงก์ */
const FRAMES: RegExp[] = [/(^|\.)nso\.go\.th$/, /(^|\.)gdcatalog\.go\.th$/, /^app\.powerbi\.com$/]
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/

export function parseEmbed(raw: unknown, ownHost = ''): { host: string; href: string; frame: string | null } | null {
  let u: URL
  try {
    u = new URL(String(raw).trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password) return null
  const host = u.hostname.toLowerCase()
  let frame: string | null = null
  if (/^(www\.|m\.)?youtube\.com$|^youtu\.be$/.test(host)) {
    const id = host === 'youtu.be' ? u.pathname.slice(1) : (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? '')
    if (YOUTUBE_ID.test(id)) frame = `https://www.youtube-nocookie.com/embed/${id}`
  } else if (host !== ownHost && FRAMES.some((r) => r.test(host))) frame = u.href // เว็บของตัวเองไม่ใส่กรอบ เพราะจะหลุดจาก sandbox
  return { host, href: u.href, frame }
}
