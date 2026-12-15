import type { BeforeListTableServerProps, Where } from 'payload'
import { mergeListSearchAndWhere } from 'payload/shared'
import { parse, stringify } from 'qs-esm'
import React from 'react'
import { FILTERS, readWhere, toWhere } from '@/lib/filters'
import { getKnowledgeStageCounts } from '@/lib/queues'
import { ListFilters } from './ListFilters'

export async function KnowledgeListFilters({ collectionConfig, payload, searchParams, user }: BeforeListTableServerProps) {
  if (!user) return <ListFilters collection="knowledge" />

  const query = parse(stringify(searchParams ?? {}), { depth: 10 })
  const { conds, rest } = readWhere(query.where, FILTERS.knowledge)
  const where = mergeListSearchAndWhere({
    collectionConfig,
    search: typeof query.search === 'string' ? query.search : '',
    where: toWhere(conds.filter(([field]) => field !== 'stage'), rest) as Where | undefined,
  })

  try {
    const stages = await getKnowledgeStageCounts(payload, user, where)
    return <ListFilters collection="knowledge" stageCounts={Object.fromEntries(stages.map(({ value, n }) => [value, n]))} />
  } catch (error) {
    if (!(error instanceof Error && error.name === 'QueryError')) {
      payload.logger.error({ err: error, msg: 'Unable to count knowledge by stage' })
    }
    return <ListFilters collection="knowledge" />
  }
}
