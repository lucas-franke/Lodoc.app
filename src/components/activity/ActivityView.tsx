import { useLiveQuery } from 'dexie-react-hooks'
import { Bot, CircleAlert, CircleCheck, FileText, Folder, History, Info, LayoutGrid, Monitor, RotateCcw, Smartphone, Tablet, Trash2, Undo2, type LucideIcon } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { BackLink } from '@/components/BackLink'
import { Button } from '@/components/ui/button'
import { markActivitySeen } from '@/db/activity'
import { boardTitle } from '@/db/boards'
import { db } from '@/db/db'
import { useThisDevice, type DeviceType } from '@/db/device'
import { noteTitle } from '@/db/notes'
import type { ActivityEntry } from '@/db/schema'
import { useEscapeToLeave } from '@/hooks/useEscapeToLeave'
import { activityHash, type ActivityTab } from '@/hooks/useRoute'
import { runUndo, useUndos } from '@/lib/activity-undo'
import { useEditorSettings } from '@/lib/editor-settings'
import { formatDateTime, formatLongDate, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { syncStatus } from '@/sync/runner'
import { DeletedList, restoreWithMessage } from './DeletedList'

const TABS: { tab: ActivityTab; label: string }[] = [
  { tab: 'all', label: 'All' },
  { tab: 'changes', label: 'Changes' },
  { tab: 'messages', label: 'Messages' },
  { tab: 'trash', label: 'Trash' },
]

const ITEM_ICONS = { note: FileText, folder: Folder, board: LayoutGrid } as const
const DEVICE_ICONS: Record<DeviceType, LucideIcon> = { desktop: Monitor, phone: Smartphone, tablet: Tablet, service: Bot }

type DeviceInfo = { id: string; name: string; type: DeviceType }

/**
 * Activity: a changelog of what happened to the notes (created, renamed, moved, deleted, restored, imported,
 * backed up), every message the app showed (they close by themselves, so this is where to read them again),
 * and the Trash tab. "Back to …" (or Escape) returns to where you came from.
 */
export function ActivityView({ tab }: { tab: ActivityTab }) {
  // The dates here follow a change in Settings, which opens over the page
  useEditorSettings()
  const trashCount = useLiveQuery(() => db.trash.count(), [], 0)
  useEscapeToLeave()
  return (
    <div className="mx-auto w-full max-w-3xl px-6 pt-12 pb-24 max-sm:pt-6 sm:px-12">
      <BackLink />
      <h1 className="font-page text-4xl font-bold tracking-tight max-sm:text-3xl">Activity</h1>
      <nav aria-label="Filter" data-focus-inset className="mt-6 flex gap-1 overflow-x-auto overflow-y-hidden">
        {TABS.map(({ tab: t, label }) => (
          <a
            key={t}
            href={activityHash(t)}
            aria-current={t === tab ? 'page' : undefined}
            className={cn(
              'shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60',
              t === tab && 'border-foreground font-medium text-foreground',
            )}
          >
            {label}
            {t === 'trash' && trashCount > 0 && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{trashCount}</span>}
          </a>
        ))}
      </nav>
      {tab === 'trash' ? <DeletedList /> : <Timeline tab={tab} />}
    </div>
  )
}

const MATCHES: Record<Exclude<ActivityTab, 'trash'>, (e: ActivityEntry) => boolean> = {
  all: () => true,
  changes: (e) => e.kind !== 'message',
  messages: (e) => e.kind === 'message',
}

/** Activity lines, grouped by day, with their items' current names and whether deletions can still be undone */
function useTimeline(tab: Exclude<ActivityTab, 'trash'>) {
  return useLiveQuery(async () => {
    const entries = await db.activity.orderBy('at').reverse().filter(MATCHES[tab]).toArray()
    const ids = (type: string) => [...new Set(entries.flatMap((e) => (e.item?.type === type ? [e.item.id] : [])))]
    const [notes, folders, boards, trash] = await Promise.all([
      db.notes.bulkGet(ids('note')),
      db.folders.bulkGet(ids('folder')),
      db.boards.bulkGet(ids('board')),
      db.trash.bulkGet([...new Set(entries.flatMap((e) => (e.trashId ? [e.trashId] : [])))]),
    ])
    // Current names of the items that still exist
    const names = new Map<string, string>([
      ...notes.flatMap((n) => (n ? [[n.id, noteTitle(n)] as const] : [])),
      ...folders.flatMap((f) => (f ? [[f.id, f.name] as const] : [])),
      ...boards.flatMap((b) => (b ? [[b.id, boardTitle(b)] as const] : [])),
    ])
    const inTrash = new Set(trash.flatMap((t) => (t ? [t.id] : [])))
    // The devices that made lines, each by the name its newest line has (it may have been renamed since)
    const devices = new Map<string, DeviceInfo>()
    for (const e of entries) if (e.device && !devices.has(e.device.id)) devices.set(e.device.id, e.device)
    // For items that are gone: the latest name any line recorded (a note is created untitled, named later)
    const lastKnown = new Map<string, string>()
    for (const e of entries) if (e.item?.title && !lastKnown.has(e.item.id)) lastKnown.set(e.item.id, e.item.title)
    return { entries, names, inTrash, lastKnown, devices }
  }, [tab])
}

function dayLabel(time: number, now: number) {
  const day = new Date(time).toDateString()
  if (day === new Date(now).toDateString()) return 'Today'
  if (day === new Date(now - 24 * 60 * 60 * 1000).toDateString()) return 'Yesterday'
  return formatLongDate(time)
}

function Timeline({ tab }: { tab: Exclude<ActivityTab, 'trash'> }) {
  const data = useTimeline(tab)
  const undos = useUndos()
  const [now] = useState(Date.now)
  // Devices only matter while sync is on: without it this device isn't even looked up
  const syncOn = useSyncExternalStore(syncStatus.subscribe, () => syncStatus.get().phase !== 'off')
  const here = useThisDevice(syncOn)
  const [onlyDevice, setOnlyDevice] = useState<string | null>(null)
  // Opening the page (and anything that arrives while it is open) counts as seen: no more dot in the sidebar
  const newest = data?.entries[0]?.at
  useEffect(() => markActivitySeen(), [newest])
  if (!data) return null
  if (!data.entries.length) {
    return (
      <p className="mt-16 text-center text-sm text-muted-foreground">
        {tab === 'messages' ? 'No messages yet.' : 'Nothing has happened yet.'}
      </p>
    )
  }

  // Devices are named only while sync is on, and only once there is more than one: on a single device it would
  // say the obvious on every line
  const devices = here ? [...data.devices.values()].map((d) => (d.id === here.id ? { ...d, name: here.name, type: here.type } : d)) : []
  const showDevices = !!here && (devices.length > 1 || devices.some((d) => d.id !== here.id))
  const deviceOf = (entry: ActivityEntry) => (showDevices && entry.device ? devices.find((d) => d.id === entry.device!.id) : undefined)
  const shown = onlyDevice && showDevices ? data.entries.filter((e) => e.device?.id === onlyDevice) : data.entries

  const days: { label: string; entries: ActivityEntry[] }[] = []
  for (const entry of shown) {
    const label = dayLabel(entry.at, now)
    if (days.at(-1)?.label === label) days.at(-1)!.entries.push(entry)
    else days.push({ label, entries: [entry] })
  }

  return (
    <>
      {showDevices && <DeviceFilter devices={devices} here={here!.id} value={onlyDevice} onChange={setOnlyDevice} />}
      <div className="mt-6 space-y-8">
        {!days.length && <p className="mt-16 text-center text-sm text-muted-foreground">Nothing from this device here.</p>}
        {days.map((day) => (
          <section key={day.label} aria-label={day.label}>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{day.label}</h3>
            <ul className="divide-y rounded-lg border bg-background">
              {day.entries.map((entry) => (
                <Line
                  key={entry.id}
                  entry={entry}
                  name={entry.item && data.names.get(entry.item.id)}
                  lastKnown={entry.item && data.lastKnown.get(entry.item.id)}
                  restorable={!!entry.trashId && data.inTrash.has(entry.trashId)}
                  undoable={undos.has(entry.id)}
                  device={deviceOf(entry)}
                  elsewhere={!!here && !!entry.device && entry.device.id !== here.id}
                  here={!!here && entry.device?.id === here.id}
                  now={now}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

function iconOf(entry: ActivityEntry): { Icon: LucideIcon; className?: string } {
  if (entry.kind === 'deleted') return { Icon: Trash2 }
  if (entry.kind === 'message') {
    if (entry.level === 'error') return { Icon: CircleAlert, className: 'text-destructive' }
    return { Icon: entry.level === 'success' ? CircleCheck : Info }
  }
  return { Icon: entry.item ? ITEM_ICONS[entry.item.type] : History }
}

function Line({
  entry,
  name,
  lastKnown,
  restorable,
  undoable,
  device,
  elsewhere,
  here,
  now,
}: {
  entry: ActivityEntry
  /** The item's current name, if it still exists */
  name?: string
  lastKnown?: string
  restorable: boolean
  /** Its message offered Undo, and it hasn't been used yet (until Lodoc is reloaded) */
  undoable: boolean
  /** The device it happened on, when there is more than one to tell apart */
  device?: DeviceInfo
  /** Made on another device (whose trash this one can't see) */
  elsewhere: boolean
  here: boolean
  now: number
}) {
  const { Icon, className } = iconOf(entry)
  const item = entry.item
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Icon aria-hidden className={cn('size-4 shrink-0 text-muted-foreground', className)} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {item &&
            (name !== undefined ? (
              <a href={`#/${item.type}/${encodeURIComponent(item.id)}`} className="font-medium underline-offset-4 hover:underline">
                {name}
              </a>
            ) : (
              // Gone (deleted for good, or a note that was never kept): the name it had
              <span className="font-medium">{item.title || lastKnown || 'Untitled'}</span>
            ))}
          {item && <span className="text-muted-foreground"> · </span>}
          <span className={cn(entry.level === 'error' && 'text-destructive')}>{entry.text}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          <span title={formatDateTime(entry.at)}>{formatRelative(entry.at, now)}</span>
          {device && <DeviceLabel device={device} here={here} />}
          {entry.kind === 'deleted' && entry.trashId && !restorable && !name && (elsewhere ? ` · in the trash of ${device?.name ?? 'another device'}` : ' · no longer in the trash')}
        </p>
      </div>
      {restorable && (
        <Button variant="outline" size="sm" onClick={() => void restoreWithMessage(entry.trashId!)} aria-label={`Restore "${item?.title}"`}>
          <RotateCcw /> Restore
        </Button>
      )}
      {undoable && (
        <Button variant="outline" size="sm" onClick={() => runUndo(entry.id)} aria-label={`Undo: ${entry.text}`}>
          <Undo2 /> Undo
        </Button>
      )}
    </li>
  )
}

/** "Firefox on Windows", with the kind of device as an icon; this device says so */
function DeviceLabel({ device, here }: { device: DeviceInfo; here: boolean }) {
  const Icon = DEVICE_ICONS[device.type] ?? Monitor
  return (
    <>
      <span aria-hidden> · </span>
      <span className={cn('inline-flex items-center gap-1 align-bottom', !here && 'text-foreground/80')} data-activity-device={device.type}>
        <Icon aria-hidden className="size-3" />
        <span>{here ? 'this device' : device.name}</span>
      </span>
    </>
  )
}

/** One device's lines only, or all of them */
function DeviceFilter({ devices, here, value, onChange }: { devices: DeviceInfo[]; here: string; value: string | null; onChange: (id: string | null) => void }) {
  // This device first, then the others by name
  const sorted = [...devices].sort((a, b) => (a.id === here ? -1 : b.id === here ? 1 : a.name.localeCompare(b.name)))
  const chip = (id: string | null, label: string, Icon?: LucideIcon) => (
    <button
      key={id ?? 'all'}
      type="button"
      aria-pressed={value === id}
      onClick={() => onChange(id)}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-control-border px-3 py-1 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60',
        value === id && 'border-foreground bg-foreground text-background hover:text-background',
      )}
    >
      {Icon && <Icon aria-hidden className="size-3.5" />}
      {label}
    </button>
  )
  return (
    <div role="group" aria-label="Devices" className="mt-6 flex flex-wrap gap-2">
      {chip(null, 'All devices')}
      {sorted.map((d) => chip(d.id, d.id === here ? `${d.name} (this device)` : d.name, DEVICE_ICONS[d.type] ?? Monitor))}
    </div>
  )
}
