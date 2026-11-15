import 'fake-indexeddb/auto'
import { createStore, set } from 'idb-keyval'
import { describe, expect, it } from 'vitest'
import * as vault from './store'
import type { Visit } from './types'

const v = (o: Partial<Visit> = {}): Visit => ({ id: 'a', lat: 1, lng: 2, country: 'France', city: 'Paris', date: '2024-05-01', note: '', photos: [], updated: 10, ...o })

describe('vault', () => {
  it('create, save, lock/unlock, wrong passphrase, photos stay separate', async () => {
    await vault.create('first-pass-123')
    await expect(vault.create('other-pass-123')).rejects.toThrow('already exists') // a second tab must not overwrite the key
    const pid = await vault.savePhoto('data:image/jpeg;base64,AAAA')
    await vault.save(v({ photos: [pid] }))
    await vault.save(v({ id: 'b', city: 'Lyon' }))
    await expect(vault.unlock('nope-nope-nope')).rejects.toThrow('Wrong passphrase')
    const { visits: back } = await vault.unlock('first-pass-123')
    expect(back.map((x) => x.city).sort()).toEqual(['Lyon', 'Paris'])
    expect(await vault.getPhoto(pid)).toBe('data:image/jpeg;base64,AAAA')
  })

  it('one unreadable record does not lock the vault', async () => {
    await set('v:broken', { iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAA' }, createStore('travelog', 'vault'))
    const { visits, skipped } = await vault.unlock('first-pass-123')
    expect(visits).toHaveLength(2)
    expect(skipped).toBe(1) // reported, not hidden
  })

  it('rekey keeps data readable under the new passphrase only', async () => {
    await vault.rekey('second-pass-456')
    await expect(vault.unlock('first-pass-123')).rejects.toThrow()
    const { visits: back } = await vault.unlock('second-pass-456')
    expect(back).toHaveLength(2)
    expect(await vault.getPhoto(back.find((x) => x.id === 'a')!.photos[0])).toContain('AAAA')
  })

  it('a place saved while rekey runs is not left under the old key', async () => {
    const job = vault.rekey('third-pass-789')
    await vault.save(v({ id: 'late', city: 'Nice' })) // waits for the rekey instead of sealing with the old key
    await job
    const { visits: back } = await vault.unlock('third-pass-789')
    expect(back.map((x) => x.id)).toContain('late')
  })
})

describe('backup file', () => {
  it('is opaque, verifies, and a wrong passphrase fails', async () => {
    const { visits: vs } = await vault.unlock('third-pass-789')
    const text = await vault.exportEnc(vs, 'export-pass')
    expect(text).not.toContain('Paris')
    expect(await vault.checkExport(text, 'export-pass')).toBe(vs.length)
    await expect(vault.checkExport(text, 'bad')).rejects.toThrow()
  })

  it('imports places with their photos into a fresh vault', async () => {
    const { visits: vs } = await vault.unlock('third-pass-789')
    const text = await vault.exportEnc(vs, 'export-pass')
    await vault.wipe()
    await vault.create('fourth-pass-000')
    const got = await vault.importEnc(text, 'export-pass')
    expect(got).toHaveLength(vs.length)
    expect(await vault.getPhoto(got.find((x) => x.id === 'a')!.photos[0])).toContain('AAAA')
  })

  it('a newer local edit survives importing an older backup', async () => {
    const old = await vault.exportEnc([v({ id: 'p1', city: 'Old name', updated: 100 })], 'export-pass')
    await vault.save(v({ id: 'p1', city: 'Edited later', updated: 200 }))
    const got = await vault.importEnc(old, 'export-pass')
    expect(got[0].city).toBe('Edited later')
    expect((await vault.unlock('fourth-pass-000')).visits.find((x) => x.id === 'p1')!.city).toBe('Edited later')
    const newer = await vault.exportEnc([v({ id: 'p1', city: 'Newest', updated: 300 })], 'export-pass')
    expect((await vault.importEnc(newer, 'export-pass'))[0].city).toBe('Newest')
  })

  it('a foreign file keeps usable places, blanks a hostile date, drops unusable ones; verification counts the file', async () => {
    const odd = [v({ id: 'ok' }), { ...v({ id: 'x' }), date: '"><img src=x>' }, { ...v({ id: 'y' }), lat: 'north' }] as any
    const text = await vault.exportEnc(odd, 'export-pass')
    expect(await vault.checkExport(text, 'export-pass')).toBe(3) // the file is whole, whatever its places contain
    const got = await vault.importEnc(text, 'export-pass')
    expect(got.map((x) => x.id).sort()).toEqual(['ok', 'x'])
    expect(got.find((x) => x.id === 'x')!.date).toBe('') // never HTML
  })
})

describe('damaged backup', () => {
  it('a damaged photo block fails the whole import before anything is written', async () => {
    const pid = await vault.savePhoto('data:image/jpeg;base64,ZZZZ')
    const text = await vault.exportEnc([v({ id: 'fresh-1', photos: [pid] })], 'export-pass')
    const o = JSON.parse(text)
    o.photos[0].ct = o.photos[0].ct.slice(0, -8) + 'AAAAAAAA' // tamper with the photo
    const before = (await vault.unlock('fourth-pass-000')).visits.length
    await expect(vault.importEnc(JSON.stringify(o), 'export-pass')).rejects.toThrow()
    const after = (await vault.unlock('fourth-pass-000')).visits
    expect(after).toHaveLength(before)
    expect(after.find((x) => x.id === 'fresh-1')).toBeUndefined()
  })
})

describe('photo cleanup', () => {
  it('removePhotos deletes blobs', async () => {
    const id = await vault.savePhoto('data:x')
    await vault.removePhotos([id])
    expect(await vault.getPhoto(id)).toBeUndefined()
  })
})
