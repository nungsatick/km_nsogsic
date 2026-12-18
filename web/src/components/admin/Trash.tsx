import { Gutter } from '@payloadcms/ui'
import { DefaultTemplate } from '@payloadcms/next/templates'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { canDelete, isAdmin } from '@/access'
import { Icon } from '@/components/Icon'

const collections = [
  { slug: 'knowledge', label: 'ความรู้', icon: 'book', unit: 'เรื่อง' },
  { slug: 'media', label: 'ไฟล์', icon: 'file', unit: 'ไฟล์' },
] as const

export async function Trash({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, permissions, visibleEntities, locale } = initPageResult
  const { payload, user } = req
  if (!user) redirect('/auth/login?next=/admin/trash')
  if (!isAdmin(user)) notFound()

  const counts = await Promise.all(collections.map(({ slug }) => payload.count({
    collection: slug, trash: true, where: { deletedAt: { exists: true } }, user, overrideAccess: false, req,
  })))

  return (
    <DefaultTemplate i18n={req.i18n} locale={locale} params={params} payload={payload} permissions={permissions}
      searchParams={searchParams} user={user} visibleEntities={visibleEntities}>
      <Gutter className="km-trash">
        <header className="km-trash__header">
          <h1>ถังขยะ</h1>
          <p>{canDelete(user) ? 'เลือกหมวดเพื่อกู้คืนหรือลบรายการถาวร' : 'เลือกหมวดเพื่อกู้คืนรายการ การลบถาวรต้องใช้บัญชีที่ได้รับสิทธิ์ลบ'}</p>
        </header>
        <ul className="km-trash__grid">
          {collections.map(({ slug, label, icon, unit }, i) => (
            <li key={slug}>
              <Link className="km-trash__card" data-kind={slug} href={`/admin/collections/${slug}/trash`} prefetch={false}>
                <span className="km-trash__icon"><Icon name={icon} size={24} /></span>
                <span className="km-trash__name">{label}</span>
                <span className="km-trash__count"><strong>{counts[i].totalDocs.toLocaleString('th-TH')}</strong> {unit}</span>
                <span className="km-trash__arrow"><Icon name="arrow" size={19} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </Gutter>
    </DefaultTemplate>
  )
}
