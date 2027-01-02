import { EmbedTab, FilePanel, useBlockNoteEditor, useComponentsContext, useDictionary, type FilePanelProps } from '@blocknote/react'
import { isImageFile } from '@/db/assets'
import { Input } from '@/components/ui/input'
import { insertImages } from './insert-images'
import type { Editor } from './slash-items'

/** BlockNote's panel for an image, video or file without one yet; for images it takes several files at once */
export function NoteFilePanel({ blockId }: FilePanelProps) {
  const editor = useBlockNoteEditor() as unknown as Editor
  const dictionary = useDictionary()
  const Components = useComponentsContext()!
  if (editor.getBlock(blockId)?.type !== 'image') return <FilePanel blockId={blockId} />
  return (
    <FilePanel
      blockId={blockId}
      tabs={[
        {
          name: dictionary.file_panel.upload.title,
          tabPanel: (
            <Components.FilePanel.TabPanel className="bn-tab-panel">
              <Input
                type="file"
                accept="image/*"
                multiple
                aria-label="Images"
                data-test="upload-input"
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])].filter(isImageFile)
                  const block = editor.getBlock(blockId)
                  if (files.length && block) insertImages(editor, files, block)
                }}
              />
            </Components.FilePanel.TabPanel>
          ),
        },
        { name: dictionary.file_panel.embed.title, tabPanel: <EmbedTab blockId={blockId} /> },
      ]}
    />
  )
}
