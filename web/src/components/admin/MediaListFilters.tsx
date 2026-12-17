import type { BeforeListTableServerProps } from 'payload'
import { canDelete, isAdmin } from '@/access'
import { ListFilters } from './ListFilters'

export function MediaListFilters({ user }: BeforeListTableServerProps) {
  return <ListFilters collection="media" showUnreferenced={isAdmin(user)} canCleanMedia={canDelete(user)} />
}
