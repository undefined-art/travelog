import data from './data/world-meta.json'
import { simplify } from './geo'
import { lite } from './net'

// Built by scripts/world.ts. Only this small table is bundled; outlines are fetched on demand.
export interface Meta { n: string; i: number; id: string | null; iso: string | null; c: [number, number]; s: number; b: [[number, number], [number, number]] }
export const META = data as unknown as Meta[]

type Ring = number[][]
export interface Piece { bb: [number, number, number, number]; rings: Ring[]; coarse: Ring[] }

const url = (p: string) => new URL(p, document.baseURI).href
export const worldUrl = () => url('world.geojson')
export const flagUrl = (iso: string, w: 40 | 80 | 320 = 80) => `https://flagcdn.com/w${lite() && w === 80 ? 40 : w}/${iso.toLowerCase()}.webp`

const pieces = new Map<string, Piece[]>()
/** Outlines for the given countries only. The world file is cached, so this is cheap after the first call. */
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
export const fullWorld = (): Promise<World> => fetch(worldUrl()).then((r) => r.json())
