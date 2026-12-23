import { useEffect, useState, type ComponentProps } from 'react'
import { loadedEditor, loadEditor } from './load-editor'
import type { NoteEditor } from './NoteEditor'

/**
 * NoteEditor, whose code arrives separately (load-editor.ts). Kept in state rather than rendered through
 * lazy/Suspense: once Suspense has shown its placeholder, React waits about 300 ms before it shows the content, which
 * made the first note after starting slow to open even with everything there. Use it with `key={note.id}`, too.
 */
export function LazyNoteEditor(props: ComponentProps<typeof NoteEditor>) {
  const [Editor, setEditor] = useState(loadedEditor)
  useEffect(() => {
    if (Editor) return
    let gone = false
    void loadEditor().then(
      (component) => !gone && setEditor(() => component),
      () => undefined,
    )
    return () => void (gone = true)
  }, [Editor])
  return Editor && <Editor {...props} />
}
