import type { BeforeListTableServerProps } from 'payload'
import { canDelete, isAdmin } from '@/access'
import { ListFilters } from './ListFilters'

export function MediaListFilters({ user, params }: BeforeListTableServerProps) {
  const segments = params?.segments
  const inTrash = Array.isArray(segments) && segments.at(-1) === 'trash'
  return <ListFilters collection="media" showUnreferenced={!inTrash && isAdmin(user)} canCleanMedia={!inTrash && canDelete(user)} />
}
