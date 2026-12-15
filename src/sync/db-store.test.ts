import { describe, expect, it } from 'vitest'
import { dbHooks } from './db-store'

describe("Activity's lines from the server", () => {
  const line = { id: 'l1', at: 5, kind: 'change', text: 'Added to', item: { type: 'note', id: 'n1', title: 'Kitchen' }, device: { id: 'capture', name: 'lodoc-capture', type: 'service' } }
  it('are taken with their device; an unknown kind of device counts as a computer', () => {
    expect(dbHooks.validate('activity', line)).toMatchObject(line)
    expect(dbHooks.validate('activity', { ...line, device: { ...line.device, type: 'fridge' } })).toMatchObject({ device: { type: 'desktop' } })
  })
  it('never include messages, which stay on the device that showed them', () => {
    expect(dbHooks.validate('activity', { ...line, kind: 'message' })).toBeNull()
    expect(dbHooks.validate('activity', { ...line, at: 'yesterday' })).toBeNull()
  })
})
