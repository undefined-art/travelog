import type { Map } from 'maplibre-gl'
import type { Piece } from './world'

export interface FogColors { veil: string; grain: string; rim: string }

/**
 * Fog of war: an almost opaque veil over the whole map. It really hides what is under it (borders, detail map, labels).
 * Revealed: visited countries (with a thin accent rim), a small clearing around each logged place, and a soft circle
 * around the pointer, so you explore by moving over the map. `onReveal` reports the pointer circle every frame so
 * labels of unexplored countries can appear inside it.
 *
 * Cheap enough for 60 fps: outlines come pre-simplified from the build step, polygons outside the viewport are skipped,
 * the canvas is drawn at CSS-pixel resolution (a quarter of the pixels on a retina screen: the veil is soft anyway),
 * and there is no per-frame blur (the soft edge is a wide low-alpha stroke).
 */
export function createFog(map: Map, host: HTMLElement, colors: FogColors, onReveal: (x: number, y: number, r: number) => void) {
  const c = Object.assign(document.createElement('canvas'), { id: 'fog' })
  host.append(c)
  const x = c.getContext('2d')!
  let items: Piece[] = []
  let places: [number, number][] = []
  let on = true, px = -999, py = -999, r = 0, tr = 0, raf = 0, hold = 0
  let col = colors, grain = makeNoise(x, colors.grain)

  const ask = () => { if (!raf) raf = requestAnimationFrame(frame) }
  function frame() {
    raf = 0
    draw()
    onReveal(px, py, on ? r : 0)
    if (Math.abs(r - tr) > 0.5) { r += (tr - r) * 0.2; ask() } else r = tr
  }

  function draw() {
    c.style.display = on ? '' : 'none'
    if (!on) return
    const w = c.clientWidth, h = c.clientHeight, d = 1
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) }
    x.setTransform(d, 0, 0, d, 0, 0)
    x.globalCompositeOperation = 'source-over'
    x.clearRect(0, 0, w, h)
    x.fillStyle = col.veil; x.fillRect(0, 0, w, h)
    x.fillStyle = grain; x.fillRect(0, 0, w, h)

    x.globalCompositeOperation = 'destination-out'
    const z = map.getZoom()
    const b = map.getBounds()
    const W = b.getWest(), E = b.getEast(), S = b.getSouth(), N = b.getNorth()
    x.beginPath()
    let any = false
    for (const it of items) {
      if (it.bb[2] < W || it.bb[0] > E || it.bb[3] < S || it.bb[1] > N) continue // off screen
      any = true
      for (const ring of z < 4 ? it.coarse : it.rings) {
        const skip = z < 6 && ring.length > 600 ? 2 : 1
        for (let i = 0; i < ring.length; i += skip) {
          const p = map.project([ring[i][0], ring[i][1]])
          i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)
        }
        x.closePath()
      }
    }
    if (any) {
      x.fillStyle = '#000'; x.fill('evenodd')
      x.lineWidth = 8; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.45)'; x.stroke() // soft edge
      x.globalCompositeOperation = 'source-over'
      x.lineWidth = 1.4; x.strokeStyle = col.rim; x.stroke() // thin rim where the explored area ends
      x.globalCompositeOperation = 'destination-out'
    }

    for (const p of places) { // every logged place is revealed, even if its country is not on the map list
      const q = map.project(p)
      if (q.x < -90 || q.y < -90 || q.x > w + 90 || q.y > h + 90) continue
      clearing(q.x, q.y, 70)
    }
    if (r > 1) clearing(px, py, r)
  }

  /** Soft circular hole in the veil. */
  function clearing(cx: number, cy: number, rad: number) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad)
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }

  const point = (e: PointerEvent) => {
    const bx = c.getBoundingClientRect()
    px = e.clientX - bx.left; py = e.clientY - bx.top
    clearTimeout(hold)
    tr = (e.target as Element).closest?.('.glass,.fab') ? 0 : e.pointerType === 'mouse' ? 150 : 120
    ask()
  }
  addEventListener('pointermove', point, { passive: true })
  addEventListener('pointerdown', point, { passive: true })
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') hold = window.setTimeout(() => { tr = 0; ask() }, 1400) }, { passive: true })
  document.addEventListener('pointerleave', () => { tr = 0; ask() })
  map.on('move', () => { if (raf) { cancelAnimationFrame(raf); raf = 0 } frame() }) // same frame as the camera, so the veil never trails the map
  map.on('resize', ask); map.on('load', ask)

  return {
    setVisited(pieces: Piece[]) { items = pieces; ask() },
    setPlaces(p: [number, number][]) { places = p; ask() },
    setOn(v: boolean) { on = v; ask() },
    setColors(v: FogColors) { col = v; grain = makeNoise(x, v.grain); ask() },
  }
}

function makeNoise(x: CanvasRenderingContext2D, rgb: string): CanvasPattern {
  const n = document.createElement('canvas'); n.width = n.height = 128
  const g = n.getContext('2d')!
  g.fillStyle = rgb
  for (let i = 0; i < 500; i++) { g.globalAlpha = Math.random() * 0.07; g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2) }
  return x.createPattern(n, 'repeat')!
}
