import { notFound } from 'next/navigation'
import React from 'react'
import { hasRole } from '@/access'
import { getContext } from '@/lib/data'
import { UnsavedArticle } from './frame'

export const metadata = { title: 'ตัวอย่างก่อนบันทึก', robots: { index: false, follow: false } }

export default async function UnsavedPreviewPage() {
  const { user } = await getContext()
  if (!hasRole(user, 'contributor', 'reviewer', 'km-team')) notFound()
  return <UnsavedArticle />
}
