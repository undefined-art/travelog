import type * as ML from 'maplibre-gl'
import { norm } from './cities'
import { esc } from './dom'
import { C, byName, countries } from './countries'
import { focusCountry } from './mapview'
import { S, ls } from './state'

// Country labels on the map (native name big, familiar name small; the label is the way into a country) and cluster badges.
export const clusterImgs = new Set<string>()

/** Badge for a group of places: soft glow, accent disc, white rim, the count. Bigger groups get bigger badges. */
export function clusterImage(n: number) {
  const r = 15 + Math.min(11, Math.log2(n + 1) * 3), pad = 9, size = Math.ceil((r + pad) * 2), k = 2
  const c = document.createElement('canvas'); c.width = c.height = size * k
  const x = c.getContext('2d')!
  x.scale(k, k)
  const mid = size / 2
  const g = x.createRadialGradient(mid, mid, r * 0.6, mid, mid, r + pad)
  g.addColorStop(0, `${S.pal.acc}66`); g.addColorStop(1, `${S.pal.acc}00`)
  x.fillStyle = g; x.beginPath(); x.arc(mid, mid, r + pad, 0, 7); x.fill()
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6; x.shadowOffsetY = 2
  x.fillStyle = S.pal.acc; x.beginPath(); x.arc(mid, mid, r, 0, 7); x.fill()
  x.shadowColor = 'transparent'
  x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,.92)'; x.stroke()
  x.fillStyle = S.pal.dark ? '#1a1100' : '#fff'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.font = `800 ${n > 99 ? 13 : 16}px "Inter Variable",system-ui,sans-serif`
  x.fillText(n > 99 ? '99+' : String(n), mid, mid + 0.5)
  return x.getImageData(0, 0, size * k, size * k)
}
export const fogOn = () => ls.get('fog') !== '0'
/** Called by the fog every frame: a hidden country name fades in while the pointer's clearing is over it. */
let revealIdle = true
export function revealLabels(x: number, y: number, r: number) {
  if (r < 2 && revealIdle) return // nothing is revealed and nothing was: no work per frame
  revealIdle = r < 2
  for (const [name, e] of marks) {
    if (!e.el.classList.contains('fogged')) { e.el.style.opacity = ''; continue }
    const q = S.map.project(byName.get(name)!.center)
    e.el.style.opacity = r < 2 ? '' : String(Math.max(0, Math.min(1, (r * 0.95 - Math.hypot(q.x - x, q.y - y)) / (r * 0.4))))
  }
}
const marks = new Map<string, { m: ML.Marker; el: HTMLElement; t: number }>()

function onTap(el: HTMLElement, fn: () => void) {
  let d: { x: number; y: number; t: number } | null = null
  el.addEventListener('pointerdown', (e) => (d = { x: e.clientX, y: e.clientY, t: performance.now() }), { passive: true })
  el.addEventListener('pointerup', (e) => { if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && performance.now() - d.t < 450) fn(); d = null })
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } })
}

function makeLabel(c: C) {
  const { nm } = c
  const el = document.createElement('div')
  el.className = 'lbl'
  el.tabIndex = 0
  el.setAttribute('role', 'button')
  el.setAttribute('aria-label', nm.std)
  const same = norm(nm.std) === norm(nm.native)
  el.innerHTML = `<span class="nm${nm.spaced ? ' sp' : ''}"${nm.lang ? ` lang="${nm.lang}"` : ''} style="${esc(`font-family:${nm.family}`)}">${esc(nm.native)}</span>${same ? '' : `<small>${esc(nm.std)}</small>`}`
  onTap(el, () => focusCountry(c.name))
  return { m: new S.ml.Marker({ element: el }).setLngLat(c.center).addTo(S.map), el, t: 0 }
}

/** Rough size of a label in px (native name, plus the small familiar name under it). */
function labelSize(c: C) {
  const fs = S.labelPx, nm = c.nm
  const same = norm(nm.std) === norm(nm.native)
  const w = Math.max(nm.native.length * fs * (nm.spaced ? 0.98 : 0.62), same ? 0 : nm.std.length * fs * 0.37) + 4
  return { w, h: fs * 1.25 + (same ? 0 : fs * 0.8 + 2) }
}

/** Labels only for countries big enough to read. Bigger (and visited) ones are placed first; a label that would be cut off
 *  by the screen edge or would overlap one already placed is left out until there is room (zoom in). */
export function syncLabels() {
  const z = S.map.getZoom(), bb = S.map.getBounds(), pxPerDeg = (512 * 2 ** z) / 360
  const box = S.map.getContainer(), W = box.clientWidth, H = box.clientHeight
  const want = new Set<string>()
  // a label hiding under a cluster badge is just noise: skip it until the cluster splits
  const badges = S.map.getLayer('clusters') ? S.map.queryRenderedFeatures({ layers: ['clusters'] }).map((f) => S.map.project((f.geometry as GeoJSON.Point).coordinates as [number, number])) : []
  const weight = (c: C) => (S.counts.has(c.name) ? 1e4 : 0) + c.span
  const placed: [number, number, number, number][] = []
  const cand = countries.filter((c) => c.span * pxPerDeg >= (S.counts.has(c.name) ? 45 : 110) && bb.contains(c.center)).sort((a, b) => weight(b) - weight(a))
  for (const c of cand) {
    const v = S.counts.has(c.name)
    const q = S.map.project(c.center)
    if (badges.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < 40)) continue
    const { w, h } = labelSize(c)
    const r: [number, number, number, number] = [q.x - w / 2, q.y - h / 2, q.x + w / 2, q.y + h / 2]
    if (r[0] < 8 || r[1] < 72 || r[2] > W - 8 || r[3] > H - 8) continue // would be cut off by the edge (72 px keeps clear of the top panels)
    if (placed.some((p) => r[0] < p[2] + 6 && r[2] > p[0] - 6 && r[1] < p[3] + 4 && r[3] > p[1] - 4)) continue
    placed.push(r)
    want.add(c.name)
    let e = marks.get(c.name)
    if (!e) { e = makeLabel(c); marks.set(c.name, e) }
    if (e.t) { clearTimeout(e.t); e.t = 0; e.el.classList.remove('out') } // came back before it finished fading out
    e.el.classList.toggle('v', v); e.el.classList.toggle('dim', !v)
    e.el.classList.toggle('fogged', fogOn() && !v) // names of unexplored countries are hidden too, until the pointer reveals them
  }
  for (const [k, e] of marks) {
    if (want.has(k) || e.t) continue
    e.el.classList.add('out') // fade out instead of popping out of existence
    e.t = window.setTimeout(() => { e.m.remove(); marks.delete(k) }, 260)
  }
}
