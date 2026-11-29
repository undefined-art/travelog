// Generates public/world.geojson and src/data/world-meta.json from world-atlas.
// Runs before dev, build and test.
import { createRequire } from 'node:module'
import { rmSync, writeFileSync } from 'node:fs'
import { bounds, mainBounds, simplify, unwrap } from '../src/geo.ts'

const require = createRequire(import.meta.url)
const { default: polylabel } = await import('polylabel')
const { feature } = require('topojson-client')
const topo = require('world-atlas/countries-50m.json')
const ids: Record<string, [string, string, string]> = require('../src/data/countries.json')

const ISO_FIX: Record<string, string> = { Kosovo: 'XK' }
const r3 = (n: number) => Math.round(n * 1000) / 1000 // ~100 m
const r2 = (n: number) => Math.round(n * 100) / 100 // ~1 km, finer than the simplification
type Ring = number[][]
const round = (r: Ring): Ring => r.map((p) => [r2(p[0]), r2(p[1])])

const fc = feature(topo, topo.objects.countries)
const feats = unwrap(fc.features)

const meta: unknown[] = []
const names = new Set<string>()
feats.forEach((f: any, i: number) => {
  const name: string = f.properties.name
  if (names.has(name)) throw new Error('duplicate country name: ' + name)
  names.add(name)
  const id = f.id === undefined ? null : String(f.id).padStart(3, '0')
  const [[x0, y0], [x1, y1]] = mainBounds(f)
  // polylabel, since a bbox centre can fall outside the country
  const parts: Ring[][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  const box = (p: Ring[]) => { const xs = p[0].map((q) => q[0]), ys = p[0].map((q) => q[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) }
  const main = parts.reduce((a, b) => (box(b) > box(a) ? b : a))
  const [lx, ly] = polylabel(main, 0.05)
  meta.push({ n: name, i, id, iso: (id ? ids[id]?.[0] : undefined) ?? ISO_FIX[name] ?? null, c: [r3(lx), r3(ly)], s: r3(x1 - x0), b: bounds(f).map((p) => p.map(r3)) })

  const polys: Ring[][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  // same simplification for map and fog so their edges line up
  const fine = (g: Ring) => round(simplify(g, 0.015))
  f.geometry.coordinates = f.geometry.type === 'Polygon' ? polys[0].map(fine) : polys.map((p) => p.map(fine))
})

writeFileSync(new URL('../public/world.geojson', import.meta.url), JSON.stringify({
  type: 'FeatureCollection',
  features: feats.map((f: any) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: f.geometry })),
}))
writeFileSync(new URL('../src/data/world-meta.json', import.meta.url), JSON.stringify(meta))

rmSync(new URL('../public/flags', import.meta.url), { recursive: true, force: true }) // leftovers from older builds
rmSync(new URL('../public/geo', import.meta.url), { recursive: true, force: true })
console.log(`world: ${feats.length} countries`)
