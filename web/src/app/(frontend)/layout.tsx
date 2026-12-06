import type { Metadata } from 'next'
import { IBM_Plex_Sans_Thai, Poppins, Prompt, Raleway } from 'next/font/google'
import { cookies } from 'next/headers'
import Link from 'next/link'
import React from 'react'
import { Icon, Logo } from '@/components/Icon'
import { NavLink } from '@/components/NavLink'
import { ThemeToggle, type Theme } from '@/components/ThemeToggle'
import { getContext } from '@/lib/data'
import './styles.css'

const head = Prompt({ subsets: ['thai', 'latin'], weight: ['500', '600', '700'], variable: '--font-head' })
const body = IBM_Plex_Sans_Thai({ subsets: ['thai', 'latin'], weight: ['400', '600'], variable: '--font-body' })

// อักษรไทยไม่มีหัวทั้งหมด: หัวข้อ Prompt เนื้อความ IBM Plex Sans Thai
const headLatin = Raleway({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-head-latin' })
const nav = Poppins({ subsets: ['latin'], weight: ['400', '600'], variable: '--font-nav' })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'http://localhost:3100'),
  title: { default: 'GSIC Knowledge Hub', template: '%s · GSIC Knowledge Hub' },
  description: 'คลังความรู้ ศูนย์สารสนเทศยุทธศาสตร์ภาครัฐ',
  icons: '/icon.svg',
  openGraph: { images: ['/images/brand/og-background.webp'] },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const saved = (await cookies()).get('km_theme')?.value
  const theme: Theme = saved === 'light' || saved === 'dark' ? saved : 'system'
  const { user } = await getContext()
  const writer = user && user.role !== 'reader'
  return (
    <html lang="th" data-theme={theme === 'system' ? undefined : theme} className={[head, body, headLatin, nav].map((f) => f.variable).join(' ')} suppressHydrationWarning>
      <body>
        <a className="skip" href="#main">ข้ามไปเนื้อหา</a>
        <header className="top">
          <Link href="/" className="brand">
            <Logo />
            <span><b>GSIC Knowledge Hub</b><small>คลังความรู้ ศูนย์สารสนเทศยุทธศาสตร์ภาครัฐ</small></span>
          </Link>
          <nav aria-label="เมนูหลัก" className="desk">
            <NavLink href="/">หน้าแรก</NavLink>
            <NavLink href="/search">ค้นหา</NavLink>
            {writer && <NavLink href="/admin" prefetch={false}>หลังบ้าน</NavLink>}
          </nav>
          <div className="right">
            <ThemeToggle initial={theme} />
            {user ? (
              <NavLink href="/me" className="button ghost desk">{user.name}</NavLink>
            ) : (
              <a href="/auth/login" className="button desk">เข้าสู่ระบบ</a>
            )}
          </div>
        </header>
        <div id="main">{children}</div>
        <footer>
          <p>ศูนย์สารสนเทศยุทธศาสตร์ภาครัฐ สำนักงานสถิติแห่งชาติ</p>
          <p className="credit">แนวธีมจาก FolioOne โดย <a href="https://bootstrapmade.com/" rel="noopener">BootstrapMade</a></p>
        </footer>
        <nav aria-label="เมนูมือถือ" className="tabs">
          <NavLink href="/"><Icon name="home" />หน้าแรก</NavLink>
          <NavLink href="/search"><Icon name="search" />ค้นหา</NavLink>
          {writer && <NavLink href="/admin" prefetch={false}><Icon name="edit" />หลังบ้าน</NavLink>}
          {user ? <NavLink href="/me"><Icon name="user" />โปรไฟล์</NavLink> : <a href="/auth/login"><Icon name="user" />เข้าสู่ระบบ</a>}
        </nav>
      </body>
    </html>
  )
}
