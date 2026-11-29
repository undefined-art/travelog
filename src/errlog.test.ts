import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearLog, entries, record } from './errlog'

describe('error log', () => {
  beforeEach(() => {
    const m = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) })
  })
  it('keeps only the last 20 entries, message and a short stack', () => {
    for (let i = 0; i < 25; i++) record(new Error('e' + i))
    const l = entries()
    expect(l).toHaveLength(20)
    expect(l[0].msg).toBe('e5')
    expect(l[19].stack!.split('\n').length).toBeLessThanOrEqual(6)
    record('plain string')
    expect(entries().at(-1)!.msg).toBe('plain string')
    clearLog()
    expect(entries()).toEqual([])
  })
})
