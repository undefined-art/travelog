// Build step (runs before dev/build/test): turns world-atlas into what the app needs, so the app never parses the world itself.
//   public/world.geojson        one file for the map; MapLibre's worker downloads and parses it, the main thread never does
//   public/geo/<i>.json         one country's outlines + pre-simplified outlines for the fog (loaded only for visited countries)
//   src/data/world-meta.json    name, ISO code, label position and framing box of every country (a few KB)
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { bounds, mainBounds, unwrap } from '../src/geo.ts'

const require = createRequire(import.meta.url)
const { default: polylabel } = await import('polylabel')
const { feature } = require('topojson-client')
const topo = require('world-atlas/countries-50m.json')
const ids: Record<string, [string, string, string]> = require('../src/data/countries.json')

const ISO_FIX: Record<string, string> = { Kosovo: 'XK' } // features the id table does not know
const r3 = (n: number) => Math.round(n * 1000) / 1000 // ~100 m: plenty for outlines that fade out before street zoom
type Ring = number[][]
const round = (r: Ring): Ring => r.map((p) => [r3(p[0]), r3(p[1])])

/** Douglas-Peucker: drops points that deviate less than `tol` degrees from the line. */
function simplify(r: Ring, tol: number): Ring {
  if (r.length < 8) return r
  const keep = new Uint8Array(r.length)
  keep[0] = keep[r.length - 1] = 1
  const last = r.length - 1
  const stack: [number, number][] = []
  if (r[0][0] === r[last][0] && r[0][1] === r[last][1]) { // closed ring: the first segment would have zero length, so split at the farthest vertex
    let far = 1, fd = 0
    for (let i = 1; i < last; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > fd) { fd = d; far = i } }
    keep[far] = 1; stack.push([0, far], [far, last])
  } else stack.push([0, last])
  while (stack.length) {
    const [a, b] = stack.pop()!
    let max = 0, at = -1
    const [x1, y1] = r[a], [x2, y2] = r[b]
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1e-9
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * r[i][0] - dx * r[i][1] + x2 * y1 - y2 * x1) / len
      if (d > max) { max = d; at = i }
    }
    if (max > tol && at > 0) { keep[at] = 1; stack.push([a, at], [at, b]) }
  }
  const out = r.filter((_, i) => keep[i])
  return out.length >= 4 ? out : r
}

const fc = feature(topo, topo.objects.countries)
const feats = unwrap(fc.features)

const pieces: unknown[] = []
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
  // one simplification (~1 km) for map AND fog, so the revealed area's edge matches the map's coastline exactly
  const fine = (g: Ring) => round(simplify(g, 0.01))
  f.geometry.coordinates = f.geometry.type === 'Polygon' ? polys[0].map(fine) : polys.map((p) => p.map(fine))
  const items = polys.map((rings) => {
    const outer = rings[0]
    const xs = outer.map((p) => p[0]), ys = outer.map((p) => p[1])
    return { bb: [r3(Math.min(...xs)), r3(Math.min(...ys)), r3(Math.max(...xs)), r3(Math.max(...ys))], rings: rings.map(fine), coarse: rings.map((g) => round(simplify(g, 0.18))) }
  })
  pieces.push(items)
})

const worldJson = JSON.stringify({
  type: 'FeatureCollection',
  features: feats.map((f: any) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: f.geometry })),
})
// The outline files live under a folder named after the data's hash: a service worker that cached an older
// build can never hand the new app an outline from a different world (indexes and shapes may have changed).
const v = createHash('sha1').update(worldJson).digest('hex').slice(0, 8)
rmSync(new URL('../public/geo', import.meta.url), { recursive: true, force: true })
mkdirSync(new URL(`../public/geo/${v}`, import.meta.url), { recursive: true })
pieces.forEach((items, i) => writeFileSync(new URL(`../public/geo/${v}/${i}.json`, import.meta.url), JSON.stringify(items)))
writeFileSync(new URL('../public/world.geojson', import.meta.url), worldJson)
writeFileSync(new URL('../src/data/world-meta.json', import.meta.url), JSON.stringify({ v, list: meta }))

// flags: only the countries we have, copied next to the app (SVG, so they look the same on every platform)
rmSync(new URL('../public/flags', import.meta.url), { recursive: true, force: true })
mkdirSync(new URL('../public/flags', import.meta.url), { recursive: true })
let flags = 0
for (const m of meta as { iso: string | null }[]) {
  const f = m.iso && new URL(`../node_modules/flag-icons/flags/4x3/${m.iso.toLowerCase()}.svg`, import.meta.url)
  if (f && existsSync(f)) { copyFileSync(f, new URL(`../public/flags/${m.iso!.toLowerCase()}.svg`, import.meta.url)); flags++ }
}
console.log(`world: ${feats.length} countries, data ${v}, ${flags} flags`)
