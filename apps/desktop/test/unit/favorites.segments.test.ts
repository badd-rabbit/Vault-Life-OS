import { describe, expect, it } from 'vitest'
import { segmentFavorites } from '../../src/renderer/src/features/favorites/favorites-segments'

describe('favorites segments (P4-T6)', () => {
  it('splits favorites into folders, credentials, and notes', () => {
    const result = segmentFavorites(
      [
        { id: 'f1', kind: 'password', isFavorite: true, colorToken: null, displayName: 'PW' },
        { id: 'f2', kind: 'note', isFavorite: false, colorToken: null, displayName: 'N' },
        { id: 'f3', kind: 'note', isFavorite: true, colorToken: 'blue', displayName: 'Notes' }
      ],
      [
        { id: 'v1', type: 'password_login', title: 'A', tags: [], folderId: null, isFavorite: true, createdAt: '', updatedAt: '' },
        { id: 'v2', type: 'payment_card', title: 'Card', tags: [], folderId: null, isFavorite: true, createdAt: '', updatedAt: '' },
        { id: 'v3', type: 'identity', title: 'ID', tags: [], folderId: null, isFavorite: false, createdAt: '', updatedAt: '' },
        { id: 'v4', type: 'secure_note', title: 'Note', tags: [], folderId: null, isFavorite: true, createdAt: '', updatedAt: '' }
      ]
    )

    expect(result.folders.map((f) => f.id)).toEqual(['f1', 'f3'])
    expect(result.credentials.map((v) => v.id)).toEqual(['v1', 'v2'])
    expect(result.notes.map((v) => v.id)).toEqual(['v4'])
  })
})