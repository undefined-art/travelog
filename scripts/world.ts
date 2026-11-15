// Build step (runs before dev/build/test): turns world-atlas into what the app needs.
//   public/world.geojson        one file for the map (MapLibre's worker downloads it); the fog and the stats picture reuse it
//   public/flags/<iso>.svg      simple flags (no coats of arms: ~150 KB for all countries instead of 1.6 MB)
//   src/data/world-meta.json    name, ISO code, label position and framing box of every country (a few KB)
import { createRequire } from 'node:module'
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { bounds, mainBounds, simplify, unwrap } from '../src/geo.ts'

const require = createRequire(import.meta.url)
const { default: polylabel } = await import('polylabel')
const { feature } = require('topojson-client')
const topo = require('world-atlas/countries-50m.json')
const ids: Record<string, [string, string, string]> = require('../src/data/countries.json')

const ISO_FIX: Record<string, string> = { Kosovo: 'XK' } // features the id table does not know
const r3 = (n: number) => Math.round(n * 1000) / 1000 // ~100 m (label spots, boxes)
const r2 = (n: number) => Math.round(n * 100) / 100 // ~1 km: below the outline simplification (~1.5 km), so it costs nothing visible
type Ring = number[][]
const round = (r: Ring): Ring => r.map((p) => [r2(p[0]), r2(p[1])])

const fc = feature(topo, topo.objects.countries)
const feats = unwrap(fc.features)

const meta: unknown[] = []
const names = new Set<string>()
feats.forEach((f: any, i: number) => {
  const name: string = f.properties.name
  if (names.has(name)) throw new Error('duplicate country name: ' + name) // the app keys countries by name
  names.add(name)
  const id = f.id === undefined ? null : String(f.id).padStart(3, '0')
  const [[x0, y0], [x1, y1]] = mainBounds(f)
  // label spot = the point deepest inside the biggest polygon (the box centre of a crescent like Chile lies in another country)
  const parts: Ring[][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  const box = (p: Ring[]) => { const xs = p[0].map((q) => q[0]), ys = p[0].map((q) => q[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) }
  const main = parts.reduce((a, b) => (box(b) > box(a) ? b : a))
  const [lx, ly] = polylabel(main, 0.05)
  meta.push({ n: name, i, id, iso: (id ? ids[id]?.[0] : undefined) ?? ISO_FIX[name] ?? null, c: [r3(lx), r3(ly)], s: r3(x1 - x0), b: bounds(f).map((p) => p.map(r3)) })

  const polys: Ring[][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  // one simplification (~1.5 km) for map AND fog, so the revealed area's edge matches the map's coastline exactly
  const fine = (g: Ring) => round(simplify(g, 0.015))
  f.geometry.coordinates = f.geometry.type === 'Polygon' ? polys[0].map(fine) : polys.map((p) => p.map(fine))
})

writeFileSync(new URL('../public/world.geojson', import.meta.url), JSON.stringify({
  type: 'FeatureCollection',
  features: feats.map((f: any) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: f.geometry })),
}))
writeFileSync(new URL('../src/data/world-meta.json', import.meta.url), JSON.stringify(meta))

// flags: only the countries we have, next to the app (SVG: the same look on every platform)
rmSync(new URL('../public/flags', import.meta.url), { recursive: true, force: true })
mkdirSync(new URL('../public/flags', import.meta.url), { recursive: true })
let flags = 0
for (const m of meta as { iso: string | null }[]) {
  const f = m.iso && new URL(`../node_modules/country-flag-icons/3x2/${m.iso}.svg`, import.meta.url)
  if (f && existsSync(f)) { copyFileSync(f, new URL(`../public/flags/${m.iso!.toLowerCase()}.svg`, import.meta.url)); flags++ }
}
rmSync(new URL('../public/geo', import.meta.url), { recursive: true, force: true }) // older builds wrote per-country outline files here
console.log(`world: ${feats.length} countries, ${flags} flags`)
