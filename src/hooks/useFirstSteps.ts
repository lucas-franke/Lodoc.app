import { useLiveQuery } from 'dexie-react-hooks'
import { useTheme } from 'next-themes'
import { useEffect, useSyncExternalStore } from 'react'
import { db } from '@/db/db'
import { isListed } from '@/db/notes'
import type { StoredBlock } from '@/db/schema'
import { useAppearance } from '@/hooks/useAppearance'
import { DEFAULT_APPEARANCE } from '@/lib/appearance'
import { useAutoBackup } from '@/lib/auto-backup'
import { firstStepsStore, markStep, STEPS, type StepId } from '@/lib/first-steps'
import { getLastExport } from '@/lib/project-file'
import { useAppEvent } from '@/lib/app-events'
import { syncStatus } from '@/sync/runner'

const GUIDE_KEY = 'localnotes:guideNote'

/** Any block that isn't a plain paragraph (a heading, a list, a checklist, a quote, an image…), at any depth */
function hasShape(blocks: StoredBlock[]): boolean {
  return blocks.some((b) => b.type !== 'paragraph' || (Array.isArray(b.children) && hasShape(b.children as StoredBlock[])))
}

/**
 * Where the first steps stand (lib/first-steps.ts). A step found done is remembered, so it stays ticked off (a deleted
 * note doesn't take it back) and the notes are no longer read for it.
 */
export function useFirstSteps() {
  const stored = useSyncExternalStore(firstStepsStore.subscribe, firstStepsStore.get)
  const has = (id: StepId) => stored.done.includes(id)
  const needNotes = !stored.hidden && (!has('write') || !has('shape'))
  const needBoards = !stored.hidden && !has('board')

  // Your own notes: not the scratchpad, not the guide (written by Lodoc)
  const notes = useLiveQuery(
    async () => {
      if (!needNotes) return null
      let guide: string | null = null
      try {
        guide = localStorage.getItem(GUIDE_KEY)
      } catch {
        // no guide to leave out
      }
      const own = (await db.notes.filter(isListed).toArray()).filter((n) => n.id !== guide)
      const written = own.filter((n) => n.title.trim() !== '' || n.content.some((b) => b.type !== 'paragraph' || JSON.stringify(b.content ?? '').length > 4))
      return { write: written.length > 0, shape: written.some((n) => hasShape(n.content)) }
    },
    [needNotes],
    null,
  )
  const boards = useLiveQuery(() => (needBoards ? db.boards.count() : 0), [needBoards], 0)

  const a = useAppearance()
  const { theme } = useTheme()
  const lookChanged = a.own !== null || a.style !== DEFAULT_APPEARANCE.style || a.tint !== DEFAULT_APPEARANCE.tint || (theme !== undefined && theme !== 'system')
  const auto = useAutoBackup()
  const onServer = useSyncExternalStore(syncStatus.subscribe, () => !!syncStatus.get().backup?.last)

  // What can be read off is remembered as soon as it is seen
  useEffect(() => {
    if (stored.hidden) return
    if (notes?.write) markStep('write')
    if (notes?.shape) markStep('shape')
    if (boards > 0) markStep('board')
    if (lookChanged) markStep('look')
    if (auto.status !== 'off' || getLastExport() !== null || onServer) markStep('backup')
  }, [stored.hidden, notes, boards, lookChanged, auto.status, onServer])
  useAppEvent('backup-exported', backupDone)

  const steps = STEPS.map((step) => ({ ...step, done: has(step.id) }))
  const doneCount = steps.filter((s) => s.done).length
  return {
    steps,
    doneCount,
    allDone: doneCount === steps.length,
    hidden: !!stored.hidden,
    pillClosed: !!stored.pillClosed,
    collapsed: !!stored.collapsed,
  }
}

function backupDone() {
  markStep('backup')
}
