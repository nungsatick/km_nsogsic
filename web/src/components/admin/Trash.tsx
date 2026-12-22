import { Gutter } from '@payloadcms/ui'
import { DefaultTemplate } from '@payloadcms/next/templates'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { canDelete, canWrite, isAdmin, ownUnpublishedDrafts } from '@/access'
import { Icon } from '@/components/Icon'
import { DraftTrashButton } from './DraftTrashButton'

const collections = [
  { slug: 'knowledge', label: 'ความรู้', icon: 'book', unit: 'เรื่อง' },
  { slug: 'media', label: 'ไฟล์', icon: 'file', unit: 'ไฟล์' },
] as const

export async function Trash({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, permissions, visibleEntities, locale } = initPageResult
  const { payload, user } = req
  if (!user) redirect('/auth/login?next=/admin/trash')
  if (!canWrite(user)) notFound()

  const admin = isAdmin(user)
  const own = ownUnpublishedDrafts(user)
  const requestedPage = Number(searchParams?.page)
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const counts = admin && await Promise.all(collections.map(({ slug }) => payload.count({
    collection: slug, trash: true, where: { deletedAt: { exists: true } }, user, overrideAccess: false, req,
  })))
  // แสดงเฉพาะชื่อและวันที่ย้ายของร่างที่ผู้ใช้เป็นเจ้าของ โดยคงการซ่อนเนื้อหาใน API ปกติ
  const drafts = !admin && own && await payload.find({
    collection: 'knowledge', trash: true, draft: true, overrideAccess: true, depth: 0, req,
    select: { title: true, deletedAt: true }, sort: '-deletedAt', limit: 50, page,
    where: { and: [own, { deletedAt: { exists: true } }] },
  })

  return (
    <DefaultTemplate i18n={req.i18n} locale={locale} params={params} payload={payload} permissions={permissions}
      searchParams={searchParams} user={user} visibleEntities={visibleEntities}>
      <Gutter className="km-trash">
        <header className="km-trash__header">
          <h1>ถังขยะ</h1>
          <p>{admin
            ? canDelete(user) ? 'เลือกหมวดเพื่อกู้คืนหรือลบรายการถาวร' : 'เลือกหมวดเพื่อกู้คืนรายการ การลบถาวรต้องใช้บัญชีที่ได้รับสิทธิ์ลบ'
            : 'กู้คืนร่างความรู้ของคุณเพื่อกลับไปเขียนต่อ'}</p>
        </header>
        {counts && <ul className="km-trash__grid">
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
        </ul>}
        {drafts && (
          <>
            {drafts.docs.length ? (
              <ul className="km-trash__drafts">
                {drafts.docs.map((draft) => (
                  <li key={draft.id}>
                    <div>
                      <strong>{draft.title || 'ร่างไม่มีชื่อ'}</strong>
                      {draft.deletedAt && <time dateTime={draft.deletedAt}>{new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(new Date(draft.deletedAt))}</time>}
                    </div>
                    <DraftTrashButton id={draft.id} restore />
                  </li>
                ))}
              </ul>
            ) : <p>{drafts.totalDocs ? 'ไม่มีร่างในหน้านี้' : 'ยังไม่มีร่างของคุณในถังขยะ'}</p>}
            {drafts.totalPages > 1 && (
              <nav className="km-trash__pages" aria-label="หน้ารายการร่างในถังขยะ">
                {drafts.hasPrevPage && <Link href={`/admin/trash?page=${Math.min(page - 1, drafts.totalPages)}`} prefetch={false}>หน้าก่อนหน้า</Link>}
                {drafts.hasNextPage && <Link href={`/admin/trash?page=${page + 1}`} prefetch={false}>หน้าถัดไป</Link>}
              </nav>
            )}
          </>
        )}
      </Gutter>
    </DefaultTemplate>
  )
}
