import type { VaultItemType } from './vault'

export const SEARCH_MODULES = ['vault', 'folder', 'task', 'income'] as const
export type SearchModule = (typeof SEARCH_MODULES)[number]

export interface SearchQuery {
  q: string
  modules?: SearchModule[]
  limit?: number
  vaultTypes?: VaultItemType[]
  favoriteOnly?: boolean
}

export interface SearchResultItem {
  id: string
  module: SearchModule
  entityId: string
  type?: string
  title: string
  snippet?: string
  matchedFields: string[]
  isFavorite: boolean
  updatedAt: string
}

export interface SearchResponse {
  items: SearchResultItem[]
  totalByModule: Partial<Record<SearchModule, number>>
}