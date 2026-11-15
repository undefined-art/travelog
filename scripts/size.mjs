// Prints what the build weighs, by part (raw and gzip). Run after `npm run build`: node scripts/size.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const kind = (rel) => {
  const f = rel.split('/').pop()
  if (rel.startsWith('flags/')) return 'flags'
  if (rel.startsWith('geo/')) return 'geo outlines'
  if (rel === 'world.geojson') return 'world.geojson'
  if (f.startsWith('maplibre-gl-worker')) return 'maplibre worker'
  if (/^maplibre-gl-.*\.js$/.test(f)) return 'maplibre js'
  if (/^maplibre-gl-.*\.css$/.test(f)) return 'maplibre css'
  if (f.startsWith('cities-')) return 'cities list'
  if (f.endsWith('.woff2')) return 'fonts'
  if (/^index-.*\.js$/.test(f)) return 'app js'
  if (/^index-.*\.css$/.test(f)) return 'app css'
  if (f.startsWith('kdf.worker')) return 'kdf worker'
  return 'other (service worker, manifest, small chunks)'
}
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
const parts = {}
for (const p of walk('dist')) {
  const k = kind(relative('dist', p)), buf = readFileSync(p)
  const a = (parts[k] ??= { n: 0, raw: 0, gz: 0 })
  a.n++; a.raw += buf.length; a.gz += gzipSync(buf).length
}
const kb = (n) => String(Math.round(n / 1024)).padStart(7)
let R = 0, G = 0
console.log('part'.padEnd(46) + 'files'.padStart(6) + '  raw KB' + ' gzip KB')
for (const [k, a] of Object.entries(parts).sort((x, y) => y[1].raw - x[1].raw)) { console.log(k.padEnd(46) + String(a.n).padStart(6) + kb(a.raw) + kb(a.gz)); R += a.raw; G += a.gz }
console.log('TOTAL'.padEnd(46) + ''.padStart(6) + kb(R) + kb(G))
const first = ['app js', 'app css', 'maplibre js', 'maplibre css', 'maplibre worker', 'kdf worker', 'world.geojson'].map((k) => parts[k] ?? { raw: 0, gz: 0 })
console.log(`first load to a working map: ${Math.round(first.reduce((s, a) => s + a.raw, 0) / 1024)} KB raw, ${Math.round(first.reduce((s, a) => s + a.gz, 0) / 1024)} KB gzip`)
