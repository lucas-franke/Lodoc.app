import { describe, expect, it } from 'vitest'
import { dailyNoteDay, embedsToMarkdown, folderName, isTemplateFile, linkFinder, linkWikiText, looksLikeVault, readVaultSettings, spellOutFormats, titleAndBody } from './vault'

const settings = (files: Record<string, unknown>) =>
  readVaultSettings(new Map(Object.entries(files).map(([path, json]) => [path, typeof json === 'string' ? json : JSON.stringify(json)])))

describe('readVaultSettings', () => {
  it('finds the template folders and the daily notes', () => {
    const vault = settings({
      'Vault/.obsidian/templates.json': { folder: '91 Vorlagen', dateFormat: 'DD.MM.YYYY' },
      'Vault/.obsidian/plugins/templater-obsidian/data.json': { templates_folder: 'Templater' },
      'Vault/.obsidian/daily-notes.json': { folder: 'Tagebuch', template: '91 Vorlagen/Tag.md' },
    })!
    expect(vault.templateFolders).toEqual(['Vault/91 Vorlagen', 'Vault/Templater'])
    expect(vault.daily).toEqual({ folder: 'Vault/Tagebuch', format: 'YYYY-MM-DD', template: 'Vault/91 Vorlagen/Tag' })
    expect(isTemplateFile('Vault/91 Vorlagen/sub/Rezept.md', null, vault)).toBe(true)
    expect(isTemplateFile('Vault/01 Kochen/Pho.md', null, vault)).toBe(false)
    expect(dailyNoteDay('Vault/Tagebuch/2026-12-05.md', vault)).toBe('2026-12-05')
    expect(dailyNoteDay('Vault/Other/2026-12-05.md', vault)).toBeNull()
    expect(spellOutFormats('{{date}} {{time}} {{date:YYYY}}', vault)).toBe('{{date:DD.MM.YYYY}} {{time}} {{date:YYYY}}')
  })

  it('copes with a vault without folder, damaged settings and no vault at all', () => {
    expect(settings({ '.obsidian/templates.json': { folder: 'T' } })!.templateFolders).toEqual(['T'])
    expect(settings({ 'V/.obsidian/templates.json': '{oops', 'V/.obsidian/app.json': '' })!.templateFolders).toEqual([])
    expect(settings({})).toBeNull()
  })

  it('falls back to the folder’s name or a "# {{title}}" heading', () => {
    expect(isTemplateFile('V/91 Vorlagen/Rezept.md', null, null)).toBe(true)
    expect(isTemplateFile('V/Misc/Rezept.md', '{{title}}', null)).toBe(true)
    expect(isTemplateFile('V/Misc/Rezept.md', 'Rezept', null)).toBe(false)
  })
})

describe('titleAndBody', () => {
  it('takes the file name in a vault and keeps a heading that says something else', () => {
    expect(titleAndBody('# {{title}}\nText', 'Vorlage Rezept.md', true)).toEqual({ title: 'Vorlage Rezept', body: '# {{title}}\nText' })
    expect(titleAndBody('# {{title}}\nText', 'Title.md', true).title).toBe('Title')
    expect(titleAndBody('# Pho: das Original\nText', 'Pho das Original.md', true)).toEqual({ title: 'Pho: das Original', body: 'Text' })
  })

  it('takes the heading elsewhere, as before', () => {
    expect(titleAndBody('# Introduction\nText', '01-intro.md', false)).toEqual({ title: 'Introduction', body: 'Text' })
    expect(titleAndBody('Text', 'Plain.md', false)).toEqual({ title: 'Plain', body: 'Text' })
    const notion = `A page ${'0a'.repeat(16)}.md`
    expect(titleAndBody('# A page with a long name\n', notion, true).title).toBe('A page with a long name')
  })
})

it('looksLikeVault: links by file name, but not a download from Lodoc', () => {
  expect(looksLikeVault([{ path: 'a/Pho.md', text: '# Vietnamese soup' }, { path: 'a/List.md', text: '[[Pho]]' }])).toBe(true)
  expect(looksLikeVault([{ path: 'a/Pho (2).md', text: '# Pho\n[[List]]' }, { path: 'a/List.md', text: '# List\n[[Pho]]' }])).toBe(false)
  expect(looksLikeVault([{ path: 'a/test.md', text: '```\n[[test]]\n```' }])).toBe(false)
})

it('folderName keeps dots', () => {
  expect(folderName('Release v1.2')).toBe('Release v1.2')
})

it('embedsToMarkdown', () => {
  expect(embedsToMarkdown('![[my photo.png|300]] ![[Pho|soup]] ![[doc.pdf]]')).toBe('![](my%20photo.png) [[Pho|soup]] [[doc.pdf]]')
})

describe('links', () => {
  const notes = [
    { id: 'heading', path: 'V/A/Soup.md', title: 'Soup', heading: 'Pho' },
    { id: 'deep', path: 'V/A/B/Pho.md', title: 'Pho', heading: null },
    { id: 'top', path: 'V/Pho.md', title: 'Pho', heading: null },
    { id: 'nfd', path: 'V/Hühner.md', title: 'Hühner', heading: null },
    { id: 'tpl', path: 'V/T/Rezept.md', title: 'Rezept', heading: '{{title}}' },
  ]
  const find = linkFinder(notes)
  const id = (target: string, from = 'V/Start.md') => find.byName(target, from)?.id

  it('go by file name before heading, the nearest first', () => {
    expect(id('pho')).toBe('top')
    expect(id('Pho', 'V/A/B/Other.md')).toBe('deep')
    expect(id('A/B/Pho')).toBe('deep')
    expect(id('B/Pho.md')).toBe('deep')
    expect(id('Hühner'.normalize('NFC'))).toBe('nfd')
    expect(id('{{title}}')).toBeUndefined()
    expect(find.byPath('../Pho.md', 'V/A/Soup.md')?.id).toBe('top')
  })

  it('keep their own text and what is around them', () => {
    const item = { type: 'text', text: 'See [[Pho#Broth|the soup]] and [[Nothing]].', styles: { bold: true } }
    expect(linkWikiText(item, (t) => find.byName(t, 'V/Start.md'))).toEqual([
      { ...item, text: 'See ' },
      { type: 'noteLink', props: { noteId: 'top', title: 'Pho', alias: 'the soup' } },
      { ...item, text: ' and [[Nothing]].' },
    ])
    const code = { type: 'text', text: '[[Pho]]', styles: { code: true } }
    expect(linkWikiText(code, () => notes[0])).toEqual([code])
  })
})
