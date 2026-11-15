import data from './data/world-meta.json'

// The world is prepared at build time (scripts/world.ts). The main thread holds only this small table;
// full outlines are fetched on demand and MapLibre's worker downloads/parses the map data itself.
export interface Meta { n: string; i: number; id: string | null; iso: string | null; c: [number, number]; s: number; b: [[number, number], [number, number]] }
export const META = data.list as unknown as Meta[]
const GEO_V = data.v // version folder of the per-country outline files

type Ring = number[][]
/** One polygon of a country, with an outline thinned for far zooms and its bounding box (for skipping off-screen work). */
export interface Piece { bb: [number, number, number, number]; rings: Ring[]; coarse: Ring[] }

const url = (p: string) => new URL(p, document.baseURI).href
export const worldUrl = () => url('world.geojson')
export const flagUrl = (iso: string) => url(`flags/${iso.toLowerCase()}.svg`)

const geo = new Map<number, Promise<Piece[]>>()
/** Outlines of one country; only visited countries are ever loaded (for the fog). */
export function countryGeo(i: number): Promise<Piece[]> {
  let p = geo.get(i)
  if (!p) {
    // if the file was never fetched while online, the pre-installed world file still has the country, so offline works too
    p = fetch(url(`geo/${GEO_V}/${i}.json`)).then((r) => { if (!r.ok) throw new Error('geo ' + i); return r.json() }).catch(() => fromWorld(i))
    p.catch(() => geo.delete(i)) // still nothing: try again next time
    geo.set(i, p)
  }
  return p
}

const thin = (r: Ring, max = 160): Ring => { const k = Math.ceil(r.length / max); return k <= 1 ? r : r.filter((_, j) => j % k === 0) }
async function fromWorld(i: number): Promise<Piece[]> {
  const f = (await fullWorld()).features.find((x) => x.properties.name === META[i].n)
  if (!f) return []
  const polys: Ring[][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  return polys.map((rings) => {
    const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1])
    return { bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Piece['bb'], rings, coarse: rings.map((g) => thin(g)) }
  })
}

export interface World { features: { properties: { name: string }; geometry: { type: string; coordinates: any } }[] }
let world: Promise<World> | undefined
/** The whole world, only for the stats picture. */
export const fullWorld = (): Promise<World> => (world ??= fetch(worldUrl()).then((r) => r.json()))
