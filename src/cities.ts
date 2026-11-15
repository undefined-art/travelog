export type City = [name: string, iso2: string, lat: number, lng: number]
type Row = { c: City; k: string }

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export const index = (cs: City[]): Row[] => cs.map((c) => ({ c, k: norm(c[0]) }))

let rows: Promise<Row[]> | undefined
/** Lazy: the 280 KB dataset is only loaded when someone types in the city field. */
export const load = () => (rows ??= import('./data/cities.json').then((m) => index(m.default as City[])))

/** Prefix matches first, then substring matches; input is pre-sorted by population. */
export function search(rs: Row[], q: string, limit = 6): City[] {
  const k = norm(q.trim())
  if (!k) return []
  const starts: City[] = [], inside: City[] = []
  for (const r of rs) {
    const i = r.k.indexOf(k)
    if (i === 0) { if (starts.push(r.c) >= limit) break } else if (i > 0 && inside.length < limit) inside.push(r.c)
  }
  return [...starts, ...inside].slice(0, limit)
}

const region = new Intl.DisplayNames(['en'], { type: 'region' })
export const regionName = (iso2: string) => { try { return region.of(iso2) ?? iso2 } catch { return iso2 } }
