import { ChevronDown, FileText, FolderPlus, LayoutDashboard } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { createBoard } from '@/db/boards'
import { createFolder } from '@/db/folders'
import { useListedNotes } from '@/db/lists'
import { sortNotes } from '@/db/notes'
import { openBoard, openFolder, openNote } from '@/hooks/useRoute'
import { holdKeyboard } from '@/lib/keyboard'
import { newFromOwnTemplate } from '@/lib/template-title'
import { createFromTemplate, isTemplate, templateName, TEMPLATES } from '@/lib/templates'

/**
 * "New… ▾" next to "New note" (overview, folder pages): a folder, a board, or a note with a ready-made structure, all
 * in `folderId`. The built-in templates come first, then your own (notes marked "Use as template"). One menu instead
 * of a row of buttons, so the page starts with what's in it.
 */
export function NewMenu({ folderId = null }: { folderId?: string | null }) {
  const notes = useListedNotes()
  const own = useMemo(() => sortNotes((notes ?? []).filter(isTemplate)), [notes])
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          New… <ChevronDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuItem
          onSelect={async () => {
            // The folder's page opens with its name selected; on a phone the keyboard has to be asked for now
            holdKeyboard()
            openFolder(await createFolder('New folder', folderId, true))
          }}
        >
          <FolderPlus /> Folder
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={async () => openBoard(await createBoard(folderId))}>
          <LayoutDashboard /> Board
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Note from a template</DropdownMenuLabel>
        {TEMPLATES.map((t) => (
          <DropdownMenuItem key={t.id} onSelect={async () => openNote(await createFromTemplate(t.id, folderId))}>
            <t.icon /> {t.name}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {own.length ? (
          <>
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Your templates</DropdownMenuLabel>
            {own.map((note) => (
              <DropdownMenuItem key={note.id} onSelect={() => void newFromOwnTemplate(note, folderId)}>
                <FileText /> <span className="truncate">{templateName(note)}</span>
              </DropdownMenuItem>
            ))}
          </>
        ) : (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-muted-foreground">
            Any note can be a template: choose “Use as template” in its menu.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
