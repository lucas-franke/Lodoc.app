import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { keyLabel } from '@/lib/keyboard'
import { SHORTCUT_GROUPS } from '@/lib/shortcuts'
import { cn } from '@/lib/utils'

/** All keyboard shortcuts in one place (opened with "?" or from the command palette). */
export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="-mr-3 max-h-[60vh] space-y-5 overflow-y-auto pr-3">
          {SHORTCUT_GROUPS.map((g) => (
            <section key={g.title} aria-label={g.title}>
              <h3 className="mb-2 text-xs font-medium text-muted-foreground">{g.title}</h3>
              <ShortcutList items={g.items} />
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** A group's shortcuts: what each does, and its keys as key caps (the dialog above, and Settings) */
export function ShortcutList({ items, className, rowClassName }: { items: [keys: string[], what: string][]; className?: string; rowClassName?: string }) {
  return (
    <dl className={cn('space-y-1.5', className)}>
      {items.map(([keys, what]) => (
        <div key={what} className={cn('flex items-center justify-between gap-4 text-sm', rowClassName)}>
          <dt>{what}</dt>
          <dd className="flex shrink-0 gap-1">
            {keys.map((k) => (
              <kbd key={k} className="min-w-6 rounded border bg-muted px-1.5 py-0.5 text-center font-sans text-xs">
                {keyLabel(k)}
              </kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}
