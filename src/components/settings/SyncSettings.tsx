import { CloudOff, CloudUpload, ExternalLink, History, KeyRound, Loader2, RefreshCw, RotateCcw, Server, Unplug, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SettingRow, SettingsPanel, SwitchRow } from '@/components/settings/controls'
import { describeServerBackup, formatSize, useSyncState } from '@/components/settings/sync-state'
import { checkServerInput } from '@/sync/check-server'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { renameDevice, useThisDevice } from '@/db/device'
import { useNow } from '@/hooks/useNow'
import { formatDateTime, formatRelative } from '@/lib/format'
import { notify } from '@/lib/notify'
import { cn } from '@/lib/utils'
import { readBackgroundRuns, type BackgroundRun } from '@/sync/config-store'
import {
  backUpOnServer,
  connectSync,
  disconnectSync,
  downloadBackupFromServer,
  getSyncConfig,
  listBackupsOnServer,
  setServerBackup,
  syncNow,
  type ConnectStep,
  type SyncStatus,
} from '@/sync/runner'
import { KEEP_SERVER_BACKUPS, type ServerBackup } from '@/sync/server-backup'

/** Buttons in a row: outlined at 3:1 like every control here */
const OUTLINE = 'border-control-border'

/**
 * Settings › Backup & sync, the server part: notes, boards and images shared between devices through a CouchDB the
 * user runs (at home, on a Raspberry Pi, a NAS or a rented server), as Obsidian's LiveSync does, and a backup there
 * every day. Off until set up. `importFile` restores a backup from the server through the usual import.
 */
export function ServerSync({ importFile }: { importFile: (file: File) => Promise<void> }) {
  const { status, config, on, serverBackup } = useSyncState()
  return on ? (
    <>
      <Connected status={status} server={`${config!.url}/${config!.db}`} user={config!.username} />
      <ServerBackups status={status} enabled={serverBackup} importFile={importFile} />
    </>
  ) : (
    <ConnectForm />
  )
}

function Connected({ status, server, user }: { status: SyncStatus; server: string; user?: string }) {
  const now = useNow()
  const [busy, setBusy] = useState(false)
  const [entering, setEntering] = useState(false)
  // What the service worker synced on its own while the app was closed, newest first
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
        ? `Waiting for the server: changes are sent once it can be reached${status.error ? `. ${status.error}` : ''}`
        : status.phase === 'error'
          ? status.error
          : status.lastSync
            ? `Up to date · synced ${formatRelative(status.lastSync, now)}`
            : 'Connected'

  return (
    <SettingsPanel title="Your own server" hint="Your notes on all your devices">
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
          {status.loginFailed && !entering && (
            <Button size="sm" onClick={() => setEntering(true)}>
              <KeyRound /> Enter password
            </Button>
          )}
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
      {entering && <LoginForm onDone={() => setEntering(false)} />}
      <SettingRow
        label="While Lodoc is closed"
        hint={
          runs[0] ? (
            <span className={cn(!runs[0].ok && 'text-(--warning)')}>
              {runs[0].ok
                ? `Synced ${formatRelative(runs[0].at, now)}${runs[0].pulled || runs[0].pushed ? ` · ${runs[0].pulled ?? 0} in, ${runs[0].pushed ?? 0} out` : ''}`
                : `Tried ${formatRelative(runs[0].at, now)}: ${runs[0].error ?? 'did not work'}`}
            </span>
          ) : (
            'Chrome on Android syncs now and then by itself, also with Lodoc closed. When is up to Chrome; elsewhere, Lodoc syncs while it is open.'
          )
        }
      >
        <span />
      </SettingRow>
    </SettingsPanel>
  )
}

/**
 * A new name or password for the server that is set up, after it refused the old one. It is checked before anything is
 * saved, and sync then goes on where it was (disconnecting first would compare everything afresh).
 */
function LoginForm({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState(getSyncConfig()?.username ?? '')
  const [password, setPassword] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cancel = useRef<AbortController | null>(null)
  useEffect(() => () => cancel.current?.abort(), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const saved = getSyncConfig()
    if (!saved) return
    const controller = new AbortController()
    cancel.current = controller
    setError(null)
    setChecking(true)
    connectSync({ url: saved.url, db: saved.db, username: username || undefined, password: password || undefined }, { signal: controller.signal })
      .then(onDone)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => setChecking(false))
  }

  return (
    <form className="grid gap-4 px-4 py-4 roomy:px-5 sm:grid-cols-2" onSubmit={submit} data-sync-login>
      <fieldset disabled={checking} className="contents">
        <div className="grid gap-1.5">
          <Label htmlFor="sync-new-user">Name</Label>
          <Input id="sync-new-user" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="sync-new-password">Password</Label>
          <Input id="sync-new-password" type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      </fieldset>
      {error && (
        <p className="flex items-start gap-2 text-sm text-(--warning) sm:col-span-2" role="alert">
          <CloudOff className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={checking}>
          {checking ? <Loader2 className="animate-spin" /> : <KeyRound />} Save and sync
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** The daily backups on the server: on or off, the latest one, and the list to restore from */
function ServerBackups({ status, enabled, importFile }: { status: SyncStatus; enabled: boolean; importFile: (file: File) => Promise<void> }) {
  const now = useNow()
  const backup = status.backup ?? {}
  const [list, setList] = useState<ServerBackup[] | null>(null)
  const [loading, setLoading] = useState<string | null>(null)

  const showList = () => {
    setLoading('list')
    listBackupsOnServer()
      .then(setList)
      .catch((error: unknown) => notify(error instanceof Error ? error.message : String(error), { level: 'error' }))
      .finally(() => setLoading(null))
  }
  const restore = async (item: ServerBackup) => {
    setLoading(item.id)
    try {
      await importFile(await downloadBackupFromServer(item))
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { level: 'error' })
    } finally {
      setLoading(null)
    }
  }

  return (
    <SettingsPanel title="Backups on your server" hint="Sync mirrors every change, deletions too. A backup a day lets you go back.">
      <SwitchRow
        id="server-backup"
        label="Back up every day"
        hint={`Once a day, by whichever device syncs first. The newest ${KEEP_SERVER_BACKUPS} are kept.`}
        checked={enabled}
        onChange={setServerBackup}
        setting="serverBackup"
      />
      <SettingRow
        label="Latest backup"
        hint={
          <span className={cn(backup.error && 'text-(--warning)')} data-server-backup-status role="status">
            {backup.busy
              ? 'Backing up…'
              : backup.error
                ? `Could not back up: ${backup.error}`
                : backup.last
                  ? describeServerBackup(backup.last, now)
                  : enabled
                    ? 'Comes with the next sync'
                    : 'None yet'}
          </span>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className={OUTLINE}
            disabled={backup.busy}
            onClick={() =>
              void backUpOnServer({ force: true }).then(
                () => {
                  notify('Backed up on your server', { level: 'success' })
                  // The new backup shows in an open list
                  if (list) void listBackupsOnServer().then(setList, () => undefined)
                },
                () => undefined,
              )
            }
          >
            {backup.busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} Back up now
          </Button>
          {list ? (
            <Button variant="ghost" size="sm" onClick={() => setList(null)}>
              <X /> Hide backups
            </Button>
          ) : (
            <Button variant="outline" size="sm" className={OUTLINE} disabled={loading === 'list'} onClick={showList}>
              {loading === 'list' ? <Loader2 className="animate-spin" /> : <History />} Show backups
            </Button>
          )}
        </div>
      </SettingRow>
      {list &&
        (list.length ? (
          list.map((item) => (
            <SettingRow
              key={item.id}
              label={formatDateTime(item.createdAt || Date.parse(item.day))}
              hint={[item.device && `by ${item.device}`, formatSize(item.size)].filter(Boolean).join(' · ')}
            >
              <Button variant="outline" size="sm" className={OUTLINE} disabled={!!loading} onClick={() => void restore(item)}>
                {loading === item.id ? <Loader2 className="animate-spin" /> : <RotateCcw />} Restore…
              </Button>
            </SettingRow>
          ))
        ) : (
          <SettingRow label="No backups on the server yet" hint="The first one is made with the next sync.">
            {null}
          </SettingRow>
        ))}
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

const STEP_TEXT: Record<ConnectStep, string> = { reach: 'Reaching the server…', login: 'Checking the name and password…' }
/** After this long reaching the server, the most likely reasons are shown */
const SLOW_HINT = 5000

function ConnectForm() {
  const saved = getSyncConfig()
  const [url, setUrl] = useState(saved?.url ?? '')
  const [db, setDb] = useState(saved?.db ?? 'lodoc')
  const [username, setUsername] = useState(saved?.username ?? '')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<ConnectStep | null>(null)
  // The step that has been running a while (set by a timer)
  const [slowStep, setSlowStep] = useState<ConnectStep | null>(null)
  const slow = step === 'reach' && slowStep === 'reach'
  const [error, setError] = useState<string | null>(null)
  const cancel = useRef<AbortController | null>(null)

  // Reaching the server takes long: say why that may be (mostly the browser's question about the local network)
  useEffect(() => {
    if (!step) return
    const timer = window.setTimeout(() => setSlowStep(step), SLOW_HINT)
    return () => window.clearTimeout(timer)
  }, [step])
  useEffect(() => () => cancel.current?.abort(), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const problem = checkServerInput(url, db)
    if (problem) {
      setError(problem)
      return
    }
    const controller = new AbortController()
    cancel.current = controller
    setError(null)
    setSlowStep(null)
    setStep('reach')
    connectSync({ url, db: db || 'lodoc', username: username || undefined, password: password || undefined }, { signal: controller.signal, onStep: setStep })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (cancel.current === controller) cancel.current = null
        setStep(null)
      })
  }

  const field = 'grid gap-1.5'
  return (
    <SettingsPanel title="Your own server" hint="Your notes on all your devices, and a backup there every day">
      <form className="grid gap-4 px-4 py-4 roomy:px-5 sm:grid-cols-2" onSubmit={submit} data-setting="syncServer">
        <p className="text-sm text-muted-foreground sm:col-span-2">
          With a{' '}
          <a className="underline underline-offset-2" href="https://couchdb.apache.org/" target="_blank" rel="noreferrer">
            CouchDB
          </a>{' '}
          of your own (at home or rented), every change goes there and on to your other devices, and Lodoc keeps a backup
          there each day, so no folder on this device is needed.{' '}
          <a className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-2" href="./docs/sync/">
            Setting up a server <ExternalLink className="size-3.5" />
          </a>
        </p>
        <fieldset disabled={!!step} className="contents">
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
        </fieldset>
        {error && (
          <p className="flex items-start gap-2 text-sm text-(--warning) sm:col-span-2" role="alert">
            <CloudOff className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
        {step && (
          <div className="space-y-1 text-sm sm:col-span-2" role="status" data-connect-step={step}>
            <p className="flex items-center gap-2">
              <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden /> {STEP_TEXT[step]}
            </p>
            {slow && (
              <p className="text-xs text-muted-foreground">
                Taking a while. Did the browser ask about access to devices on your local network? Allow it; the question
                can hide behind the address bar. Lodoc gives up after 20 seconds without an answer.
              </p>
            )}
          </div>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={!!step}>
            {step ? <Loader2 className="animate-spin" /> : <Server />} Connect and sync
          </Button>
          {step && (
            <Button type="button" variant="ghost" size="sm" onClick={() => cancel.current?.abort()}>
              <X /> Cancel
            </Button>
          )}
        </div>
      </form>
    </SettingsPanel>
  )
}
