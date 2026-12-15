import { describe, expect, it } from 'vitest'
import type { Folder } from '@/db/schema'
import { resolveFolderPath, searchFolders } from './folder-tree'

const folder = (id: string, name: string, parentId: string | null = null, order = 0): Folder => ({ id, name, parentId, order, createdAt: 0 })
const folders = [folder('w', 'Work'), folder('p', 'Projects', 'w'), folder('h', 'Home', null, 1), folder('hp', 'projects old', 'h')]

describe('resolveFolderPath', () => {
  it('walks existing folders, case and spaces ignored, and names the rest', () => {
    expect(resolveFolderPath(folders, ' work / projects /New/Sub')).toEqual({
      parentId: 'p',
      existing: [folders[0], folders[1]],
      missing: ['New', 'Sub'],
    })
  })
  it('creates at the top when nothing matches', () => {
    expect(resolveFolderPath(folders, 'Ideas')).toEqual({ parentId: null, existing: [], missing: ['Ideas'] })
  })
  it('finds a folder that already exists', () => {
    expect(resolveFolderPath(folders, 'Work/Projects')?.missing).toEqual([])
  })
  it('refuses empty paths and paths through excluded folders', () => {
    expect(resolveFolderPath(folders, ' / ')).toBeNull()
    expect(resolveFolderPath(folders, 'Work/New', new Set(['w']))).toBeNull()
  })
})

describe('searchFolders', () => {
  it('matches part of the name in tree order', () => {
    expect(searchFolders(folders, 'PROJ').map((r) => r.folder.id)).toEqual(['p', 'hp'])
    expect(searchFolders(folders, '  ')).toEqual([])
  })
})
