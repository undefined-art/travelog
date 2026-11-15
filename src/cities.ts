export type City = [name: string, iso2: string, lat: number, lng: number]
type Row = { c: City; k: string }

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export const index = (cs: City[]): Row[] => cs.map((c) => ({ c, k: norm(c[0]) }))

let rows: Promise<Row[]> | undefined
/** One line per city: `name|` + ISO2 + 3 base36 chars latitude + 3 base36 chars longitude (see scripts/cities.mjs). */
export const parse = (text: string): City[] => text.split('\n').map((l) => {
  const i = l.lastIndexOf('|'), t = l.slice(i + 1)
  return [l.slice(0, i), t.slice(0, 2), parseInt(t.slice(2, 5), 36) / 100 - 90, parseInt(t.slice(5, 8), 36) / 100 - 180]
})
/** Lazy: the city list (a text file, most populous first) is only loaded when someone types in the city field, or while idle. */
export const load = () => (rows ??= import('./data/cities.csv?raw').then((m) => index(parse(m.default))))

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
