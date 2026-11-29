import { describe, expect, it } from 'vitest'
import { deriveKey, open, rnd, seal } from './crypto'
import { index, parse, search, type City } from './cities'
import { bounds, km, mainBounds, simplify, unwrap } from './geo'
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
  it('a ring that hops across the antimeridian is made continuous, then split into two clean pieces', () => {
    const r = { type: 'Feature', properties: { name: 'R' }, geometry: { type: 'Polygon', coordinates: [[[170, 0], [180, 0], [-170, 0], [-170, 10], [180, 10], [170, 10], [170, 0]]] } } as any
    unwrap([r])
    const rings: number[][][] = r.geometry.coordinates.map((p: number[][][]) => p[0])
    expect(rings).toHaveLength(2)
    for (const ring of rings) for (let i = 1; i < ring.length; i++) expect(Math.abs(ring[i][0] - ring[i - 1][0])).toBeLessThan(30) // no edge across the world
  })
  it('a shape past the date line is split there and its far part lands on the other edge', () => {
    const ring = [[170, 60], [190, 60], [190, 70], [170, 70], [170, 60]]
    const f = { type: 'Feature', properties: { name: 'R' }, geometry: { type: 'Polygon', coordinates: [ring] } } as any
    unwrap([f])
    expect(f.geometry.type).toBe('MultiPolygon')
    const xs = f.geometry.coordinates.map((p: number[][][]) => [Math.min(...p[0].map((c) => c[0])), Math.max(...p[0].map((c) => c[0]))])
    expect(xs).toEqual([[170, 180], [-180, -170]])
    for (const p of f.geometry.coordinates) for (const c of p[0]) expect(Math.abs(c[0])).toBeLessThanOrEqual(180)
  })
  it('Antarctica: pole-cap ring + coast hole becomes one flat polygon without a line across the world', () => {
    const coast = [[-180, -84], [-90, -80], [0, -70], [90, -66], [179, -74], [-180, -84]]
    const f = { type: 'Feature', properties: { name: 'A' }, geometry: { type: 'MultiPolygon', coordinates: [[[[-180, -89.999], [0, -89.999], [179, -89.999], [-180, -89.999]], coast]] } } as any
    unwrap([f])
    const poly = f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates[0]
    expect(poly).toHaveLength(1) // the coast is no longer a hole
    const ring: number[][] = poly[0]
    for (let i = 1; i < ring.length; i++) { // only the bottom (pole) edge may span the world
      const jump = Math.abs(ring[i][0] - ring[i - 1][0]) > 170
      expect(!jump || (ring[i][1] < -89 && ring[i - 1][1] < -89)).toBe(true)
    }
    expect(Math.min(...ring.map((p) => p[0]))).toBe(-180); expect(Math.max(...ring.map((p) => p[0]))).toBe(180)
    expect(Math.max(...ring.map((p) => p[1]))).toBe(-66)
  })
  it('world table from the build step: unique names, sane boxes', () => {
    expect(META.length).toBeGreaterThan(200)
    expect(new Set(META.map((m) => m.n)).size).toBe(META.length)
    const fr = META.find((m) => m.n === 'France')!
    expect(fr.iso).toBe('FR')
    expect(fr.b[0][0]).toBeLessThan(2.35); expect(fr.b[1][0]).toBeGreaterThan(2.35) // Paris longitude inside the framing box
    expect(fr.b[0][1]).toBeLessThan(48.85); expect(fr.b[1][1]).toBeGreaterThan(48.85)
  })
  it('simplify thins a closed ring a lot, keeps it closed and keeps its shape (it once silently did nothing)', () => {
    const ring = Array.from({ length: 400 }, (_, i) => [Math.cos((i / 400) * 2 * Math.PI) * 10 + (i % 2) * 0.001, Math.sin((i / 400) * 2 * Math.PI) * 10])
    ring.push(ring[0])
    const s = simplify(ring, 0.05)
    expect(s.length).toBeLessThan(ring.length / 3)
    expect(s.length).toBeGreaterThan(20)
    expect(s[0]).toEqual(s.at(-1))
    for (const p of s) expect(Math.abs(Math.hypot(p[0], p[1]) - 10)).toBeLessThan(0.1) // still on the circle
  })
  it('the generated world file: all longitudes within +-180, Antarctica is one coast polygon, Chukotka sits on the west edge', () => {
    type G = { features: { properties: { name: string }; geometry: { type: string; coordinates: any } }[] }
    const raw = import.meta.glob<string>('../public/world.geojson', { eager: true, query: '?raw', import: 'default' })['../public/world.geojson']
    const world = JSON.parse(raw) as G
    const polys = (f: G['features'][0]) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][]
    for (const f of world.features) for (const p of polys(f)) for (const r of p) for (const c of r) expect(Math.abs(c[0])).toBeLessThanOrEqual(180)
    const ant = polys(world.features.find((f) => f.properties.name === 'Antarctica')!).reduce((a, b) => (b[0].length > a[0].length ? b : a))
    expect(ant).toHaveLength(1) // no hole
    for (let i = 1; i < ant[0].length; i++) {
      const jump = Math.abs(ant[0][i][0] - ant[0][i - 1][0]) > 170
      expect(!jump || (ant[0][i][1] < -89 && ant[0][i - 1][1] < -89)).toBe(true) // only the pole edge spans the world
    }
    const ru = polys(world.features.find((f) => f.properties.name === 'Russia')!)
    expect(ru.some((p) => Math.min(...p[0].map((c) => c[0])) < -165)).toBe(true) // the far-east tip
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

describe('city list format', () => {
  const pack = (n: number) => Math.round(n).toString(36).padStart(3, '0')
  const line = (name: string, iso: string, lat: number, lng: number) => `${name}|${iso}${pack((lat + 90) * 100)}${pack((lng + 180) * 100)}`
  it('round-trips names (even with odd characters) and coordinates to 0.01 degree', () => {
    const rows = parse([line('Paris', 'FR', 48.85, 2.35), line('São Paulo', 'BR', -23.55, -46.63), line('Nuku\'alofa', 'TO', -21.14, -175.2), line('Tromsø', 'NO', 69.65, 18.96)].join('\n'))
    expect(rows[0].slice(0, 2)).toEqual(['Paris', 'FR']); expect(rows[0][2]).toBeCloseTo(48.85, 2); expect(rows[0][3]).toBeCloseTo(2.35, 2)
    expect(rows[1][0]).toBe('São Paulo'); expect(rows[1][1]).toBe('BR')
    expect(rows[2][2]).toBeCloseTo(-21.14, 2); expect(rows[2][3]).toBeCloseTo(-175.2, 2)
    expect(rows[3][2]).toBeCloseTo(69.65, 2); expect(rows[3][3]).toBeCloseTo(18.96, 2)
  })
  it('the shipped list parses to real coordinates', async () => {
    const mod = await import('./data/cities.csv?raw')
    const rows = parse(mod.default)
    expect(rows.length).toBeGreaterThan(20000)
    const paris = rows.find((r) => r[0] === 'Paris' && r[1] === 'FR')!
    expect(paris[2]).toBeCloseTo(48.85, 1); expect(paris[3]).toBeCloseTo(2.35, 1)
    for (const r of rows) { expect(r[2]).toBeGreaterThanOrEqual(-90); expect(r[2]).toBeLessThanOrEqual(90); expect(r[3]).toBeGreaterThanOrEqual(-180); expect(r[3]).toBeLessThanOrEqual(180) }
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

describe('i18n', () => {
  it('every language has every string', async () => {
    const { missing } = await import('./i18n')
    expect(missing()).toEqual([])
  })
  it('plural forms', async () => {
    const { tn } = await import('./i18n')
    expect([1, 2, 5, 11, 21, 22, 25].map((n) => tn('place', n, 'ru'))).toEqual(['место', 'места', 'мест', 'мест', 'место', 'места', 'мест'])
    expect([1, 2].map((n) => tn('country', n, 'en'))).toEqual(['country', 'countries'])
    expect([0, 1, 2].map((n) => tn('place', n, 'fr'))).toEqual(['lieu', 'lieu', 'lieux'])
    expect(tn('place', 3, 'de')).toBe('Orte')
  })
})
