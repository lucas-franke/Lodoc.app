import { describe, expect, it, vi } from 'vitest'
import { clearUndos, offerUndo, runUndo } from './activity-undo'

describe('Undo on a line in Activity', () => {
  it('works once', () => {
    const run = vi.fn()
    offerUndo('a', run)
    runUndo('a')
    runUndo('a')
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('takes back only its own line', () => {
    const a = vi.fn()
    const b = vi.fn()
    offerUndo('a', a)
    offerUndo('b', b)
    runUndo('b')
    expect(a).not.toHaveBeenCalled()
    expect(b).toHaveBeenCalledTimes(1)
  })

  it('is gone after everything was replaced', () => {
    const run = vi.fn()
    offerUndo('a', run)
    clearUndos()
    runUndo('a')
    expect(run).not.toHaveBeenCalled()
  })
})
