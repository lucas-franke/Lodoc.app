import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITOR_SETTINGS } from './editor-settings'
import { readProjectFile } from './project-file'

const backup = (settings?: object) =>
  new File([JSON.stringify({ app: 'localnotes', version: 6, exportedAt: 1, folders: [], notes: [], boards: [], assets: [], settings })], 'lodoc.json')

describe('the settings in a backup file', () => {
  it('has the Editor ones, with defaults for what this version does not know', async () => {
    const { settings } = await readProjectFile(backup({ theme: 'dark', editor: { dateFormat: 'DD.MM.YYYY', clock: '36' } }))
    expect(settings).toEqual({ theme: 'dark', appearance: undefined, editor: { ...DEFAULT_EDITOR_SETTINGS, dateFormat: 'DD.MM.YYYY' } })
  })
  it('leaves them as they are with a file from before there were any', async () => {
    expect((await readProjectFile(backup({ theme: 'dark' }))).settings?.editor).toBeUndefined()
    expect((await readProjectFile(backup())).settings).toBeUndefined()
  })
})
