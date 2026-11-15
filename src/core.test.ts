import { describe, expect, it } from 'vitest'
import { deriveKey, open, rnd, seal } from './crypto'
import { index, search, type City } from './cities'
import { bounds, km, mainBounds, unwrap } from './geo'
import { META } from './world'
import { countryName } from './names'
import { onThisDay, report, tripLines } from './stats'
import type { Visit } from './types'

const sq = { type: 'Feature', properties: { name: 'Sq' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] } } as any
const v = (o: Partial<Visit>): Visit => ({ id: 'x', lat: 0, lng: 0, country: 'A', city: 'c', date: '2024-05-01', note: '', photos: [], ...o })

describe('crypto', () => {
  it('roundtrips and rejects a wrong key', async () => {
    const salt = rnd(16)
    const k = await deriveKey('pw', salt)
    const s = await seal(k, 'hello')
    expect(await open(k, s)).toBe('hello')
    await expect(open(await deriveKey('bad', salt), s)).rejects.toThrow()
  })
})

describe('geo', () => {
  it('unwraps antimeridian rings into continuous longitudes', () => {
    const r = { type: 'Feature', properties: { name: 'R' }, geometry: { type: 'Polygon', coordinates: [[[170, 0], [180, 0], [-170, 0], [-170, 10], [180, 10], [170, 10], [170, 0]]] } } as any
    unwrap([r])
    expect(Math.max(...r.geometry.coordinates[0].map((c: number[]) => c[0]))).toBe(190)
    expect(Math.min(...r.geometry.coordinates[0].map((c: number[]) => c[0]))).toBe(170)
  })
  it('world table from the build step: unique names, sane boxes', () => {
    expect(META.length).toBeGreaterThan(200)
    expect(new Set(META.map((m) => m.n)).size).toBe(META.length)
    const fr = META.find((m) => m.n === 'France')!
    expect(fr.iso).toBe('FR')
    expect(fr.b[0][0]).toBeLessThan(2.35); expect(fr.b[1][0]).toBeGreaterThan(2.35) // Paris longitude inside the framing box
    expect(fr.b[0][1]).toBeLessThan(48.85); expect(fr.b[1][1]).toBeGreaterThan(48.85)
  })
  it('build step writes versioned outline files; thinned outlines are much shorter and stay closed', () => {
    type P = { rings: number[][][]; coarse: number[][][]; bb: number[] }
    const files = import.meta.glob<P[]>('../public/geo/*/*.json', { eager: true, import: 'default' })
    const paths = Object.keys(files)
    expect(new Set(paths.map((p) => p.split('/')[3])).size).toBe(1) // exactly one data version on disk
    expect(paths).toHaveLength(META.length)
    const fr = META.find((m) => m.n === 'France')!
    const pieces = files[paths.find((p) => p.endsWith(`/${fr.i}.json`))!]
    const main = pieces.reduce((a, b) => (b.rings[0].length > a.rings[0].length ? b : a))
    expect(main.coarse[0].length).toBeLessThan(main.rings[0].length / 2) // simplification really happened (it once silently did nothing)
    expect(main.coarse[0].length).toBeGreaterThan(20)
    expect(main.rings[0][0]).toEqual(main.rings[0].at(-1)) // closed ring
    expect(main.bb[0]).toBeLessThan(2.35); expect(main.bb[2]).toBeGreaterThan(2.35)
  })
  it('bounds uses the biggest polygon only', () => {
    const f = { type: 'Feature', properties: { name: 'M' }, geometry: { type: 'MultiPolygon', coordinates: [[[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], [[[100, 50], [101, 50], [101, 51], [100, 51], [100, 50]]]] } } as any
    expect(mainBounds(f)).toEqual([[0, 0], [10, 10]])
    expect(bounds(f)).toEqual([[0, 0], [10, 10]]) // far-away polygon ignored
  })
  it('bounds keeps nearby islands', () => {
    const f = { type: 'Feature', properties: { name: 'M' }, geometry: { type: 'MultiPolygon', coordinates: [[[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], [[[12, 2], [14, 2], [14, 4], [12, 4], [12, 2]]]] } } as any
    expect(bounds(f)).toEqual([[0, 0], [14, 10]])
  })
  it('haversine ~ 111km per degree', () => expect(km({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 0))
})

describe('stats', () => {
  it('counts', () => {
    const r = report([v({ id: '1' }), v({ id: '2', city: 'C' }), v({ id: '3', country: 'B', lat: 1, date: '2025-01-01' })])
    expect(r.countries).toBe(2)
    expect(r.cities).toBe(2) // case-insensitive dedupe
    expect(r.byYear).toEqual({ 2024: 2, 2025: 1 })
  })
  it('on this day', () => expect(onThisDay([v({})], new Date(2026, 4, 1, 23, 30))).toHaveLength(1)) // local 23:30, whatever the time zone
})

describe('trips', () => {
  it('groups by trip name, in date order, even for names that are object keys', () => {
    const vs = [v({ id: '1', trip: 'constructor', date: '2024-02-01' }), v({ id: '2', trip: 'constructor', date: '2024-01-01' }), v({ id: '3', trip: '__proto__', date: '2024-01-01' }), v({ id: '4', trip: '__proto__' }), v({ id: '5' })]
    const lines = tripLines(vs)
    expect(lines).toHaveLength(2)
    expect(lines[0].map((x) => x.id)).toEqual(['2', '1'])
  })
})

describe('city search', () => {
  const rs = index([['Paris', 'FR', 48.85, 2.35], ['Parma', 'IT', 44.8, 10.33], ['São Paulo', 'BR', -23.55, -46.63], ['Saint Paris', 'XX', 0, 0]] as City[])
  it('prefix first, accent-insensitive, substring after', () => {
    expect(search(rs, 'par').map((c) => c[0])).toEqual(['Paris', 'Parma', 'Saint Paris'])
    expect(search(rs, 'sao p')[0][0]).toBe('São Paulo')
    expect(search(rs, '  ')).toEqual([])
  })
})

describe('country names', () => {
  it('uses the endonym, script-aware tracking and regional fonts', () => {
    const jp = countryName('392', 'Japan', 'en')
    expect(jp.native).toBe('日本'); expect(jp.std).toBe('Japan'); expect(jp.lang).toBe('ja'); expect(jp.spaced).toBe(false)
    expect(jp.family).toContain('Hiragino')
    const ru = countryName('643', 'Russia', 'en')
    expect(ru.native).toBe('Россия'); expect(ru.spaced).toBe(true)
    expect(countryName('682', 'Saudi Arabia', 'ru').std).toBe('Саудовская Аравия')
    expect(countryName('158', 'Taiwan', 'en').lang).toBe('zh-TW')
    expect(countryName(undefined, 'Kosovo', 'en').native).toBe('Kosovo')
    const by = countryName('112', 'Belarus', 'ru')
    expect(by.native).toBe('Biełaruś'); expect(by.lang).toBe('be-Latn'); expect(by.spaced).toBe(true); expect(by.std).toBe('Беларусь')
  })
})
