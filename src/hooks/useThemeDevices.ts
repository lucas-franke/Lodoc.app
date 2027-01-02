import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useSyncExternalStore } from 'react'
import { db } from '@/db/db'
import { thisDevice } from '@/db/device'
import type { DeviceRecord } from '@/db/schema'
import { syncStatus } from '@/sync/runner'

/** A device that hasn't said for this long which theme it uses (it does once a week) is probably gone */
const RECENT = 30 * 86_400_000
const NONE: DeviceRecord[] = []

/** While sync is on: the other devices using each own theme, by the theme's id */
export function useThemeDevices(): Map<string, DeviceRecord[]> {
  const on = useSyncExternalStore(syncStatus.subscribe, () => syncStatus.get().phase !== 'off')
  const devices = useLiveQuery(
    () => (on ? db.devices.filter((d) => d.id !== thisDevice().id && Date.now() - d.updatedAt < RECENT).toArray() : NONE),
    [on],
    NONE,
  )
  return useMemo(() => {
    const byTheme = new Map<string, DeviceRecord[]>()
    for (const device of devices) if (device.theme) byTheme.set(device.theme, [...(byTheme.get(device.theme) ?? []), device])
    return byTheme
  }, [devices])
}
