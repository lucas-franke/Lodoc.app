import { nanoid } from 'nanoid'
import { useSyncExternalStore } from 'react'

// This device, as Activity names it: an id that never changes and a name the person can change (Settings › Backup & sync).
// Every Activity line carries the device it was made on, so with sync the log shows which device changed what.

export type DeviceType = 'desktop' | 'phone' | 'tablet' | 'service'

export interface Device {
  id: string
  name: string
  type: DeviceType
}

const KEY = 'lodoc:device'
const MAX_NAME = 60

/** A name for a browser that hasn't got one yet: "Firefox on Windows", "Safari on iPhone" */
export function guessDevice(ua: string, touchPoints = 0): Pick<Device, 'name' | 'type'> {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\/|FxiOS/.test(ua)
        ? 'Firefox'
        : /Chrome\/|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser'
  let os = 'this device'
  let type: DeviceType = 'desktop'
  if (/iPhone/.test(ua)) [os, type] = ['iPhone', 'phone']
  // iPads ask for the desktop site and say they are a Mac; only the touch screen tells them apart
  else if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) [os, type] = ['iPad', 'tablet']
  else if (/Android/.test(ua)) [os, type] = ['Android', /Mobile/.test(ua) ? 'phone' : 'tablet']
  else if (/Windows/.test(ua)) os = 'Windows'
  else if (/CrOS/.test(ua)) os = 'ChromeOS'
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'Mac'
  else if (/Linux/.test(ua)) os = 'Linux'
  return { name: `${browser} on ${os}`, type }
}

const isType = (value: unknown): value is DeviceType => value === 'desktop' || value === 'phone' || value === 'tablet' || value === 'service'

function load(): Device {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Device> | null
    if (saved && typeof saved.id === 'string' && saved.id && typeof saved.name === 'string') {
      return { id: saved.id, name: saved.name, type: isType(saved.type) ? saved.type : 'desktop' }
    }
  } catch {
    // made anew below
  }
  const guessed = typeof navigator === 'undefined' ? { name: 'This device', type: 'desktop' as const } : guessDevice(navigator.userAgent, navigator.maxTouchPoints)
  const device = { id: nanoid(), ...guessed }
  save(device)
  return device
}

function save(device: Device) {
  try {
    localStorage.setItem(KEY, JSON.stringify(device))
  } catch {
    // kept for this visit only
  }
}

let current: Device | undefined
const listeners = new Set<() => void>()

export function thisDevice(): Device {
  current ??= load()
  return current
}

/** A new name for this device; its lines already in Activity show it too (they are matched by the device's id) */
export function renameDevice(name: string) {
  const trimmed = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
  if (!trimmed || trimmed === thisDevice().name) return
  current = { ...thisDevice(), name: trimmed }
  save(current)
  listeners.forEach((l) => l())
}

/** Hears when this device gets another name */
export const onDeviceRenamed = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const none = () => () => undefined
const nothing = () => null

/** This device, kept up to date with renames; null (and nothing read) when `enabled` is false */
export function useThisDevice(enabled?: true): Device
export function useThisDevice(enabled: boolean): Device | null
export function useThisDevice(enabled = true): Device | null {
  return useSyncExternalStore(enabled ? onDeviceRenamed : none, enabled ? thisDevice : nothing)
}
