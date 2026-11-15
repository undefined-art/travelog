import type { Feature, Polygon, MultiPolygon } from 'geojson'

type Country = Feature<Polygon | MultiPolygon, { name: string }>

/** Rings that hop across the antimeridian (Russia, Fiji in world-atlas) get continuous longitudes,
 *  otherwise they render as a full-width band. Rings that don't close after unwrapping (Antarctica) stay as is. */
export function unwrap(feats: Country[]): Country[] {
  const fix = (r: number[][]) => {
    let off = 0
    const out = r.map((c, k) => {
      if (k) { const d = c[0] - r[k - 1][0]; if (d > 180) off -= 360; else if (d < -180) off += 360 }
      return [c[0] + off, c[1]]
    })
    return off === 0 ? out : r
  }
  for (const f of feats) {
    const g = f.geometry
    if (g.type === 'Polygon') g.coordinates = g.coordinates.map(fix)
    else g.coordinates = g.coordinates.map((poly) => poly.map(fix))
  }
  return feats
}

type Box = [[number, number], [number, number]]
const polysOf = (f: Country) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
const boxOf = (p: number[][][]): Box => {
  const xs = p[0].map((c) => c[0]), ys = p[0].map((c) => c[1])
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
}
const area = (b: Box) => (b[1][0] - b[0][0]) * (b[1][1] - b[0][1])

/** Bbox of the country's biggest polygon: where to put its label. */
export function mainBounds(f: Country): Box {
  let best: Box = [[0, 0], [0, 0]], a = -1
  for (const p of polysOf(f)) { const b = boxOf(p); if (area(b) > a) { a = area(b); best = b } }
  return best
}

/** Everything that should fit on screen when the country is focused: the main body plus nearby islands/exclaves,
 *  but not far-flung overseas territories (they would zoom France out to the whole world). */
export function bounds(f: Country): Box {
  const m = mainBounds(f)
  const cx = (m[0][0] + m[1][0]) / 2, cy = (m[0][1] + m[1][1]) / 2
  const reach = Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]) * 0.9 + 3
  const out: Box = [[...m[0]], [...m[1]]]
  for (const p of polysOf(f)) {
    const b = boxOf(p)
    if (Math.hypot((b[0][0] + b[1][0]) / 2 - cx, (b[0][1] + b[1][1]) / 2 - cy) > reach) continue
    out[0][0] = Math.min(out[0][0], b[0][0]); out[0][1] = Math.min(out[0][1], b[0][1])
    out[1][0] = Math.max(out[1][0], b[1][0]); out[1][1] = Math.max(out[1][1], b[1][1])
  }
  return out
}

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
