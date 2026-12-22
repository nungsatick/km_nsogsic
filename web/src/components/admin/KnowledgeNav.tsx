'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import React from 'react'
import type { Queue } from '@/lib/queues'

const LIST = '/admin/collections/knowledge'

export function KnowledgeNav({ queues }: { queues: Queue[] }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const filters = new URLSearchParams([...params.entries()].filter(([key]) => key.startsWith('where[')))
  filters.sort()
  const activeFilters = filters.toString()
  const onList = pathname === LIST
  const inKnowledge = onList || pathname.startsWith(LIST + '/')

  return (
    <details className="km-nav__knowledge" open>
      <summary className={`nav__link km-m-knowledge${inKnowledge ? ' km-nav__section--active' : ''}`} aria-label="ความรู้">
        <span>ความรู้</span>
        <span className="km-nav__chevron" aria-hidden="true" />
      </summary>
      <div className="km-nav__children">
        <Link href={LIST} prefetch={false} className="nav__link km-i-knowledge-list" aria-current={onList && !activeFilters ? 'page' : undefined}>
          รายการความรู้
        </Link>
        {queues.length > 0 && (
          <div className="km-nav__queues" role="group" aria-label="งานของฉัน">
            <p className="km-nav__label" aria-hidden="true">งานของฉัน</p>
            {queues.map((q) => {
              const query = new URLSearchParams(q.href.split('?')[1])
              query.sort()
              return (
                <a key={q.key} href={q.href} className={`nav__link km-i-${q.key}`}
                  aria-current={onList && activeFilters === query.toString() ? 'page' : undefined}
                  aria-label={`${q.label} ${q.count} เรื่อง`}>
                  <span>{q.label}</span>
                  {q.count > 0 && <span className={`km-count ${q.tone}`} aria-hidden="true">{q.count}</span>}
                </a>
              )
            })}
          </div>
        )}
      </div>
    </details>
  )
}
