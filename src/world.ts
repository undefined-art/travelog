import data from './data/world-meta.json'
import { simplify } from './geo'
import { lite } from './net'

// The world is prepared at build time (scripts/world.ts). The main thread holds only this small table;
// full outlines are fetched on demand and MapLibre's worker downloads/parses the map data itself.
export interface Meta { n: string; i: number; id: string | null; iso: string | null; c: [number, number]; s: number; b: [[number, number], [number, number]] }
export const META = data as unknown as Meta[]

type Ring = number[][]
/** One polygon of a country, with an outline thinned for far zooms and its bounding box (for skipping off-screen work). */
export interface Piece { bb: [number, number, number, number]; rings: Ring[]; coarse: Ring[] }

const url = (p: string) => new URL(p, document.baseURI).href
export const worldUrl = () => url('world.geojson')
/** Flags come from flagcdn.com (small WebP, widths 20/40/80/160/320). The width is chosen for the use; a metered link gets the smallest one. */
export const flagUrl = (iso: string, w: 40 | 80 | 320 = 80) => `https://flagcdn.com/w${lite() && w === 80 ? 40 : w}/${iso.toLowerCase()}.webp`

const pieces = new Map<string, Piece[]>()
/** Outlines of the countries the fog reveals. The world file is fetched (it is cached by the browser and the service worker),
 *  only these few countries are kept, and the rest is dropped again. */
export async function visitedPieces(names: string[]): Promise<Piece[]> {
  const need = names.filter((n) => !pieces.has(n))
  if (need.length) {
    const world = await fullWorld()
    for (const n of need) {
      const f = world.features.find((x) => x.properties.name === n)
      const polys: Ring[][] = !f ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
      pieces.set(n, polys.map((rings) => {
        const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1])
        return { bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Piece['bb'], rings, coarse: rings.map((g) => simplify(g, 0.18)) }
      }))
    }
  }
  return names.flatMap((n) => pieces.get(n) ?? [])
}

export interface World { features: { properties: { name: string }; geometry: { type: string; coordinates: any } }[] }
/** The whole world file (not kept in memory: callers take what they need). */
export const fullWorld = (): Promise<World> => fetch(worldUrl()).then((r) => r.json())
