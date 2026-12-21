import { CloudOff, ExternalLink, Loader2, RefreshCw, Server, Unplug } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import { SettingRow, SettingsPanel } from '@/components/settings/controls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { renameDevice, useThisDevice } from '@/db/device'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { readBackgroundRuns, type BackgroundRun } from '@/sync/config-store'
import { connectSync, disconnectSync, getSyncConfig, syncNow, syncStatus, type SyncStatus } from '@/sync/runner'

/** Buttons in a row: outlined at 3:1 like every control here */
const OUTLINE = 'border-control-border'

/**
 * Settings › Sync: notes, boards and images shared between devices through a CouchDB server the user runs
 * (at home, on a Raspberry Pi, a NAS or a rented server), in the way Obsidian's LiveSync works. Off until set up.
 */
export function SyncSettings() {
  const status = useSyncExternalStore(syncStatus.subscribe, syncStatus.get)
  const config = getSyncConfig()
  const on = status.phase !== 'off' && !!config?.enabled

  return (
    <div className="space-y-8">
      {on ? <Connected status={status} server={`${config!.url}/${config!.db}`} user={config!.username} /> : <ConnectForm />}

      <SettingsPanel title="How it works">
        <div className="space-y-2 px-4 py-3 text-sm text-muted-foreground">
          <p>
            Lodoc keeps working on this device as before. With a server set up, every change is also sent to your own{' '}
            <a className="underline underline-offset-2" href="https://couchdb.apache.org/" target="_blank" rel="noreferrer">
              CouchDB
            </a>{' '}
            and from there to your other devices, a moment after you make it. Offline, changes wait and go when the
            server can be reached again.
          </p>
          <p>
            When a note was edited on two devices at once, the newer edit is kept and the other one goes into the note's
            history. The server can be at home only (in your network) or reachable from anywhere; either way it needs HTTPS
            and must allow this site (CORS).
          </p>
          <a className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-2" href="./docs/sync/">
            Setting up a server <ExternalLink className="size-3.5" />
          </a>
        </div>
      </SettingsPanel>
    </div>
  )
}

function Connected({ status, server, user }: { status: SyncStatus; server: string; user?: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const [busy, setBusy] = useState(false)
  // Test of syncing while the app is closed: what the service worker did on its own, newest first
  const [runs, setRuns] = useState<BackgroundRun[]>([])
  useEffect(() => {
    const load = () => void readBackgroundRuns().then(setRuns)
    load()
    const timer = window.setInterval(load, 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const state =
    status.phase === 'syncing'
      ? 'Syncing…'
      : status.phase === 'offline'
        ? 'Waiting for the server: changes are sent once it can be reached'
        : status.phase === 'error'
          ? status.error
          : status.lastSync
            ? `Up to date · synced ${formatRelative(status.lastSync, now)}`
            : 'Connected'

  return (
    <SettingsPanel title="Your own server">
      <SettingRow label="Server" hint={user ? `${server} · as ${user}` : server} setting="syncServer">
        <Server className="size-4 text-muted-foreground" aria-hidden />
      </SettingRow>
      <DeviceName />
      <SettingRow
        label="Status"
        hint={
          <span className={cn(status.phase === 'error' && 'text-(--warning)')} data-sync-status role="status">
            {state}
            {!!status.failed?.length && (
              <span className="block text-(--warning)">
                {status.failed.length === 1 ? '1 item' : `${status.failed.length} items`} could not be sent: {status.failed[0].reason}
              </span>
            )}
            {!!status.skipped && (
              <span className="block">
                {status.skipped === 1 ? '1 item comes' : `${status.skipped} items come`} from a newer Lodoc and are left as they are
              </span>
            )}
          </span>
        }
        setting="syncStatus"
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className={OUTLINE} disabled={status.phase === 'syncing'} onClick={() => void syncNow().catch(() => undefined)}>
            <RefreshCw className={cn(status.phase === 'syncing' && 'animate-spin')} /> Sync now
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={OUTLINE}
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void disconnectSync().finally(() => setBusy(false))
            }}
          >
            <Unplug /> Disconnect
          </Button>
        </div>
      </SettingRow>
      <SettingRow
        label="Background (test)"
        hint={
          runs.length ? (
            <span className="block space-y-0.5">
              {runs.slice(0, 5).map((run) => (
                <span key={run.at} className="block">
                  {run.kind === 'sync' ? 'Network came back' : 'Periodic'} · {formatRelative(run.at, now)} ·{' '}
                  {run.ok ? 'server reached' : run.status ? `server answered ${run.status}` : `not reached${run.error ? ` (${run.error})` : ''}`}
                </span>
              ))}
            </span>
          ) : (
            'Nothing yet: Chrome on Android wakes Lodoc now and then while it is closed'
          )
        }
      >
        <span />
      </SettingRow>
    </SettingsPanel>
  )
}

/** This device's name, shown next to what was changed here in Activity on every device */
function DeviceName() {
  const device = useThisDevice()
  // Starts afresh when the name changes elsewhere (another tab)
  return <DeviceNameField key={device.name} saved={device.name} />
}

function DeviceNameField({ saved }: { saved: string }) {
  const [name, setName] = useState(saved)
  const commit = () => {
    if (name.trim()) renameDevice(name)
    else setName(saved)
  }
  return (
    <SettingRow label="This device" hint="Activity on all your devices shows what was changed here under this name" htmlFor="sync-device" setting="syncDevice">
      <Input
        id="sync-device"
        className="sm:w-56"
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setName(saved)
        }}
      />
    </SettingRow>
  )
}

function ConnectForm() {
  const saved = getSyncConfig()
  const [url, setUrl] = useState(saved?.url ?? '')
  const [db, setDb] = useState(saved?.db ?? 'lodoc')
  const [username, setUsername] = useState(saved?.username ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!/^https?:\/\//i.test(url.trim())) {
      setError('The address starts with https:// (for example https://192.168.1.50)')
      return
    }
    if (location.protocol === 'https:' && /^http:\/\//i.test(url.trim()) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(url.trim())) {
      setError('This page is on HTTPS, so the browser only lets it talk to a server on HTTPS too, also at home. The setup guide shows how your server gets it.')
      return
    }
    setBusy(true)
    setError(null)
    connectSync({ url, db: db || 'lodoc', username: username || undefined, password: password || undefined })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false))
  }

  const field = 'grid gap-1.5'
  return (
    <SettingsPanel title="Your own server" hint="Sync between your devices through a CouchDB you run">
      <form className="grid gap-4 px-4 py-4 sm:grid-cols-2" onSubmit={submit} data-setting="syncServer">
        <div className={cn(field, 'sm:col-span-2')}>
          <Label htmlFor="sync-url">Server address</Label>
          <Input id="sync-url" type="url" inputMode="url" autoComplete="url" placeholder="https://192.168.1.50" value={url} onChange={(e) => setUrl(e.target.value)} required />
        </div>
        <div className={field}>
          <Label htmlFor="sync-db">Database</Label>
          <Input id="sync-db" autoCapitalize="none" spellCheck={false} placeholder="lodoc" value={db} onChange={(e) => setDb(e.target.value.toLowerCase())} />
        </div>
        <div className={field}>
          <Label htmlFor="sync-user">Name</Label>
          <Input id="sync-user" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className={cn(field, 'sm:col-span-2')}>
          <Label htmlFor="sync-password">Password</Label>
          <Input id="sync-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">Kept in this browser, so Lodoc can sync without asking again.</p>
        </div>
        {error && (
          <p className="flex items-start gap-2 text-sm text-(--warning) sm:col-span-2" role="alert">
            <CloudOff className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Server />} Connect and sync
          </Button>
        </div>
      </form>
    </SettingsPanel>
  )
}
