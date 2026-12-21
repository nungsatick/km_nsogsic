'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'

/** ลิงก์เมนูที่บอกหน้าปัจจุบันด้วย aria-current */
export function NavLink({ href, children, prefetch = false, ...rest }: React.ComponentProps<typeof Link> & { href: string }) {
  const path = usePathname()
  return (
    <Link href={href} prefetch={prefetch} aria-current={path === href ? 'page' : undefined} {...rest}>
      {children}
    </Link>
  )
}
