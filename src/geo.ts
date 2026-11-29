import type { Feature, Polygon, MultiPolygon } from 'geojson'

type Country = Feature<Polygon | MultiPolygon, { name: string }>

/**
 * world-atlas stores Antarctica as a pole ring with the coast as a hole, which renders as a band across a flat map.
 * Rebuild it as a single polygon: the coast from -180 to 180, then along the pole back.
 */
function fixPoleCap(rings: number[][][]): number[][][] {
  const [cap, coast] = rings
  if (rings.length !== 2 || !cap.every((p) => p[1] === cap[0][1])) return rings
  const path = coast.slice(0, -1)
  const a = path[0], b = path[path.length - 1], pole = -89.999
  return [[[-180, pole], ...(a[0] > -180 ? [[-180, a[1]]] : []), ...path, ...(b[0] < 180 ? [[180, b[1]]] : []), [180, pole], [-180, pole]]]
}

/** Clips a closed ring at x = `line` (one Sutherland-Hodgman pass). */
function clipRing(r: number[][], line: number, keep: 'lt' | 'gt'): number[][] {
  const inside = (p: number[]) => (keep === 'lt' ? p[0] <= line : p[0] >= line)
  const out: number[][] = []
  for (let i = 0; i < r.length - 1; i++) {
    const a = r[i], b = r[i + 1]
    if (inside(a)) out.push(a)
    if (inside(a) !== inside(b)) out.push([line, a[1] + ((line - a[0]) / (b[0] - a[0])) * (b[1] - a[1])])
  }
  if (out.length) out.push(out[0])
  return out.length >= 4 ? out : []
}

/** Moves the part of a shape past +-180 (Chukotka, Fiji) to the other edge, since world copies are off. */
function splitDateline(poly: number[][][]): number[][][][] {
  const xs = poly[0].map((p) => p[0])
  const lo = Math.min(...xs), hi = Math.max(...xs)
  if (hi <= 180 && lo >= -180) return [poly]
  const part = (line: number, keep: 'lt' | 'gt', shift: number) => {
    const rings = poly.map((r) => clipRing(r, line, keep).map((p) => [p[0] + shift, p[1]])).filter((r) => r.length)
    return rings.length && poly[0] && clipRing(poly[0], line, keep).length ? [rings] : []
  }
  if (hi > 180) return [...part(180, 'lt', 0), ...part(180, 'gt', -360)]
  return [...part(-180, 'gt', 0), ...part(-180, 'lt', 360)]
}

/** Makes world-atlas geometry safe for a flat map: Antarctica, antimeridian crossings, shapes past +-180. */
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
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flatMap((poly) => splitDateline(fixPoleCap(poly).map(fix)))
    f.geometry = polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys }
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

/** Bbox of the largest polygon, used for label placement. */
export function mainBounds(f: Country): Box {
  let best: Box = [[0, 0], [0, 0]], a = -1
  for (const p of polysOf(f)) { const b = boxOf(p); if (area(b) > a) { a = area(b); best = b } }
  return best
}

/** Bounds to fit when focusing a country. Skips distant overseas territories so France doesn't zoom out to the world. */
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

/** Douglas-Peucker with tolerance in degrees. Keeps rings closed. */
export function simplify(r: number[][], tol: number): number[][] {
  if (r.length < 8) return r
  const keep = new Uint8Array(r.length)
  keep[0] = keep[r.length - 1] = 1
  const last = r.length - 1
  const stack: [number, number][] = []
  if (r[0][0] === r[last][0] && r[0][1] === r[last][1]) { // closed ring: split at the farthest vertex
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

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
