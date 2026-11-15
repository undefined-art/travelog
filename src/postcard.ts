import { landmark } from './landmarks'
import type { Visit } from './types'

export type PostcardStyle = 'classic' | 'polaroid' | 'stamp' | 'film' | 'air'
export const POSTCARD_STYLES: PostcardStyle[] = ['classic', 'polaroid', 'stamp', 'film', 'air']
export const MAX_PHOTOS = 4 // a card shows at most this many pictures; more would only be smaller
const W = 1200, H = 800
type Ctx = CanvasRenderingContext2D
type Rect = [number, number, number, number]
const SANS = 'system-ui,-apple-system,"Segoe UI",sans-serif'

async function img(src: string): Promise<HTMLImageElement> {
  const i = new Image()
  if (/^https?:/.test(src)) i.crossOrigin = 'anonymous' // a remote flag must not taint the canvas, or the card could not be saved
  i.src = src
  await i.decode()
  return i
}

function cover(x: Ctx, i: HTMLImageElement, [rx, ry, rw, rh]: Rect) {
  x.save(); x.beginPath(); x.rect(rx, ry, rw, rh); x.clip()
  const s = Math.max(rw / i.width, rh / i.height)
  x.drawImage(i, rx + (rw - i.width * s) / 2, ry + (rh - i.height * s) / 2, i.width * s, i.height * s)
  x.restore()
}

/** 1 photo fills the area; 2 split it; 3 = one big + two small; 4 = a 2x2 grid. */
function cells([rx, ry, rw, rh]: Rect, n: number, g = 8): Rect[] {
  const hw = (rw - g) / 2, hh = (rh - g) / 2
  if (n <= 1) return [[rx, ry, rw, rh]]
  if (n === 2) return [[rx, ry, hw, rh], [rx + hw + g, ry, hw, rh]]
  if (n === 3) return [[rx, ry, hw, rh], [rx + hw + g, ry, hw, hh], [rx + hw + g, ry + hh + g, hw, hh]]
  return [[rx, ry, hw, hh], [rx + hw + g, ry, hw, hh], [rx, ry + hh + g, hw, hh], [rx + hw + g, ry + hh + g, hw, hh]]
}

/** Your photos (collage if several) or, without any, the country's gradient with its flag. */
async function art(x: Ctx, photos: HTMLImageElement[], flagImg: HTMLImageElement | undefined, v: Visit, r: Rect, gap = 8) {
  if (photos.length) return void cells(r, photos.length, gap).forEach((c, i) => cover(x, photos[i], c))
  const [rx, ry, rw, rh] = r
  const lm = landmark(v.country)
  const g = x.createLinearGradient(rx, ry, rx + rw, ry + rh)
  g.addColorStop(0, `hsl(${lm.hue} 16% 30%)`); g.addColorStop(1, `hsl(${lm.hue} 18% 17%)`)
  x.fillStyle = g; x.fillRect(rx, ry, rw, rh)
  x.save(); x.beginPath(); x.rect(rx, ry, rw, rh); x.clip() // faint contour lines, as in the app's placeholders
  x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = Math.max(1.5, rw / 400)
  const step = rh / 8, amp = step * 0.45
  for (let y = ry; y < ry + rh + step; y += step) { x.beginPath(); x.moveTo(rx, y); for (let k = 1; k <= 4; k++) x.bezierCurveTo(rx + (rw * (k - 0.66)) / 4, y + (k % 2 ? -amp : amp), rx + (rw * (k - 0.33)) / 4, y + (k % 2 ? amp : -amp), rx + (rw * k) / 4, y); x.stroke() }
  x.restore()
  if (flagImg) flagAt(x, flagImg, rx + rw / 2, ry + rh / 2, Math.min(rw * 0.5, rh * 0.75))
}

function flagAt(x: Ctx, f: HTMLImageElement, cx: number, cy: number, w: number, shadow = true) {
  const h = w / 1.5
  x.save()
  if (shadow) { x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = w * 0.14; x.shadowOffsetY = w * 0.05 }
  x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, w * 0.05); x.clip()
  x.drawImage(f, cx - w / 2, cy - h / 2, w, h); x.restore()
  x.save(); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, w * 0.05); x.stroke(); x.restore()
}

/** Sets the font so `text` fits `maxW` (long names shrink instead of running off the card). */
function fit(x: Ctx, text: string, maxW: number, size: number, weight: string | number, family = SANS, style = '') {
  let s = size
  do { x.font = `${style} ${weight} ${s}px ${family}`.trim() } while (x.measureText(text).width > maxW && (s -= 4) > 22)
}

/** Draws wrapped text; returns the y below the last line. Cuts with an ellipsis after `max` lines. */
function wrap(x: Ctx, text: string, px: number, py: number, maxW: number, lh: number, max: number): number {
  const words = text.split(/\s+/).filter(Boolean)
  let line = '', n = 0
  for (let i = 0; i < words.length; i++) {
    const t = line ? `${line} ${words[i]}` : words[i]
    if (x.measureText(t).width > maxW && line) {
      if (++n === max) { x.fillText(line.replace(/[\s.,;]*$/, '') + '…', px, py); return py + lh }
      x.fillText(line, px, py); py += lh; line = words[i]
    } else line = t
  }
  if (line) { x.fillText(line, px, py); py += lh }
  return py
}

const where = (v: Visit) => [v.country, v.date].filter(Boolean).join(' · ')
const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const blob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), type, q))

/** WebP is ~30% smaller than JPEG and ~85% smaller than PNG for these images. Browsers that cannot encode it hand back PNG: use JPEG then. */
async function encode(c: HTMLCanvasElement): Promise<Blob> {
  const w = await blob(c, 'image/webp', 0.9)
  return w.type === 'image/webp' ? w : blob(c, 'image/jpeg', 0.9)
}
export const fileExt = (b: Blob) => (b.type === 'image/webp' ? 'webp' : 'jpg')

/** Renders a postcard locally (1200x800). Up to MAX_PHOTOS photos are used; with none, the country's colours and flag. */
export async function postcard(v: Visit, photoSrcs: string[], style: PostcardStyle = 'classic', flagSrc?: string): Promise<Blob> {
  const c = canvas(W, H)
  const x = c.getContext('2d')!
  x.textBaseline = 'alphabetic'
  const photos = await Promise.all(photoSrcs.slice(0, MAX_PHOTOS).map(img))
  const flag = flagSrc ? await img(flagSrc).catch(() => undefined) : undefined // no flag file: the colours alone are fine
  const hue = landmark(v.country).hue
  const note = v.note.trim()

  if (style === 'classic') {
    await art(x, photos, flag, v, [0, 0, W, H], 6)
    const sh = x.createLinearGradient(0, H * 0.4, 0, H)
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.82)')
    x.fillStyle = sh; x.fillRect(0, 0, W, H)
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 3; x.strokeRect(30, 30, W - 60, H - 60)
    if (flag && photos.length) flagAt(x, flag, 114, 96, 96)
    x.fillStyle = '#fff'; x.textAlign = 'left'
    fit(x, v.city, W - 140, 104, 800); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 18
    x.fillText(v.city, 70, H - (note ? 170 : 120))
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.85)'
    x.font = `500 38px ${SANS}`; x.fillText(where(v), 72, H - (note ? 118 : 72))
    if (note) { x.fillStyle = 'rgba(255,255,255,.7)'; x.font = `italic 400 28px Georgia,serif`; wrap(x, note, 72, H - 72, W - 150, 34, 1) }
  } else if (style === 'polaroid') {
    const bg = x.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, `hsl(${hue} 26% 82%)`); bg.addColorStop(1, `hsl(${(hue + 30) % 360} 22% 70%)`)
    x.fillStyle = bg; x.fillRect(0, 0, W, H)
    x.fillStyle = 'rgba(255,255,255,.18)' // paper grain
    for (let i = 0; i < 700; i++) x.fillRect((i * 7919) % W, (i * 104729) % H, 2, 2)
    const n = Math.max(1, Math.min(3, photos.length))
    const spots = n === 1 ? [{ cx: W / 2, cy: H / 2, r: -0.04, w: 600 }]
      : n === 2 ? [{ cx: 380, cy: 400, r: -0.1, w: 520 }, { cx: 820, cy: 400, r: 0.06, w: 520 }]
      : [{ cx: 270, cy: 420, r: -0.12, w: 440 }, { cx: 930, cy: 410, r: 0.1, w: 440 }, { cx: 600, cy: 400, r: -0.02, w: 500 }]
    for (let k = 0; k < n; k++) {
      const s = spots[k], pw = s.w, ph = pw * 1.22, last = k === n - 1
      x.save(); x.translate(s.cx, s.cy); x.rotate(s.r)
      x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 36; x.shadowOffsetY = 16
      x.fillStyle = '#fcfbf7'; x.fillRect(-pw / 2, -ph / 2, pw, ph)
      x.shadowColor = 'transparent'
      const m = pw * 0.06
      await art(x, photos[k] ? [photos[k]] : [], flag, v, [-pw / 2 + m, -ph / 2 + m, pw - 2 * m, pw - 2 * m])
      if (last) {
        x.fillStyle = '#2a2a2a'; x.textAlign = 'center'
        fit(x, v.city, pw - 2 * m, 50, 600, 'Georgia,serif', 'italic'); x.fillText(v.city, 0, ph / 2 - 62)
        x.font = '400 26px Georgia,serif'; x.fillStyle = '#777'; x.fillText(where(v), 0, ph / 2 - 24)
        x.fillStyle = `hsla(${hue},60%,75%,.75)` // tape
        x.save(); x.translate(0, -ph / 2); x.rotate(0.05); x.fillRect(-60, -16, 120, 38); x.restore()
      }
      x.restore()
    }
  } else if (style === 'stamp') {
    const bg = x.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, `hsl(${hue} 30% 16%)`); bg.addColorStop(1, '#0f131b')
    x.fillStyle = bg; x.fillRect(0, 0, W, H)
    const sx = 70, sy = 50, sw = 520, sh = 700
    x.fillStyle = '#f6f1e4'; x.fillRect(sx, sy, sw, sh)
    x.globalCompositeOperation = 'destination-out' // perforation: real holes, whatever the background is
    for (let i = 0; i <= sw; i += 40) for (const yy of [sy, sy + sh]) { x.beginPath(); x.arc(sx + i, yy, 11, 0, 7); x.fill() }
    for (let i = 0; i <= sh; i += 40) for (const xx of [sx, sx + sw]) { x.beginPath(); x.arc(xx, sy + i, 11, 0, 7); x.fill() }
    x.globalCompositeOperation = 'source-over'
    // the holes are transparent now: paint the background behind them
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = bg; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'
    await art(x, photos, flag, v, [sx + 34, sy + 34, sw - 68, sh - 150], 6)
    x.fillStyle = '#1c2230'; x.textAlign = 'left'
    fit(x, v.country || v.city, sw - 68, 40, 700); x.fillText(v.country || v.city, sx + 34, sy + sh - 56)
    x.fillStyle = '#fff'
    fit(x, v.city, W - 700, 112, 800); x.fillText(v.city, 660, 330)
    x.font = `500 38px ${SANS}`; x.fillStyle = 'rgba(255,255,255,.7)'; x.fillText(where(v), 662, 388)
    if (note) { x.font = 'italic 400 30px Georgia,serif'; x.fillStyle = 'rgba(255,255,255,.8)'; wrap(x, note, 662, 456, W - 720, 40, 4) }
    x.save(); x.translate(900, 650); x.rotate(-0.2); x.strokeStyle = 'rgba(255,255,255,.7)'; x.fillStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 5
    x.beginPath(); x.arc(0, 0, 90, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 74, 0, 7); x.stroke()
    x.textAlign = 'center'; x.font = `700 22px ${SANS}`; x.fillText(v.city.toUpperCase().slice(0, 14), 0, -6)
    x.font = `500 20px ${SANS}`; x.fillText(v.date, 0, 24)
    x.beginPath(); for (const yy of [-20, 4, 28]) { x.moveTo(-290, yy); x.lineTo(-110, yy) } x.stroke()
    x.restore()
  } else if (style === 'film') {
    x.fillStyle = '#0d0e11'; x.fillRect(0, 0, W, H)
    const sy = 70, sh = 470, k = Math.max(1, photos.length), g = 14
    x.fillStyle = '#1b1c21'; x.fillRect(0, sy, W, sh)
    x.fillStyle = '#0d0e11' // sprocket holes
    for (let i = 14; i < W; i += 42) for (const yy of [sy + 14, sy + sh - 34]) { x.beginPath(); x.roundRect(i, yy, 22, 20, 4); x.fill() }
    const fw = (W - 60 - g * (k - 1)) / k
    for (let i = 0; i < k; i++) {
      const r: Rect = [30 + i * (fw + g), sy + 50, fw, sh - 100]
      await art(x, photos[i] ? [photos[i]] : [], flag, v, r)
      x.fillStyle = '#f0a43a'; x.font = `600 16px ${SANS}`; x.textAlign = 'left'
      x.fillText(`${String(i + 1).padStart(2, '0')}A  ▸`, r[0] + 4, sy + sh - 52 + 18)
    }
    x.fillStyle = '#fff'; x.textAlign = 'left'
    fit(x, v.city, W - 140, 92, 800); x.fillText(v.city, 60, 650)
    x.font = `500 36px ${SANS}`; x.fillStyle = 'rgba(255,255,255,.65)'; x.fillText(where(v), 62, 712)
    if (flag) flagAt(x, flag, W - 120, 690, 96)
  } else {
    // air mail: striped border, photo on the left, a stamp, a postmark and the note written on the right
    x.fillStyle = '#f5eedb'; x.fillRect(0, 0, W, H)
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.rect(26, 26, W - 52, H - 52); x.clip('evenodd')
    for (let i = -H, k = 0; i < W + H; i += 44, k++) { x.fillStyle = k % 2 ? '#c8372d' : '#2b4c9b'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 44, 0); x.lineTo(i + 44 - H, H); x.lineTo(i - H, H); x.fill() }
    x.restore()
    x.save(); x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 20; x.shadowOffsetY = 8
    x.fillStyle = '#fff'; x.fillRect(70, 90, 520, 620); x.restore()
    await art(x, photos, flag, v, [86, 106, 488, 588], 6)
    x.fillStyle = '#c8372d'; x.textAlign = 'left'; x.font = `italic 700 26px Georgia,serif`; x.fillText('PAR AVION · AIR MAIL', 650, 120)
    x.strokeStyle = '#2b4c9b'; x.globalAlpha = 0.55; x.lineWidth = 2
    if (flag) { // stamp
      x.save(); x.translate(1010, 100); x.fillStyle = '#fff'; x.fillRect(0, 0, 130, 160); x.restore()
      flagAt(x, flag, 1075, 156, 100, false)
      x.fillStyle = '#2b4c9b'; x.font = `700 18px ${SANS}`; x.textAlign = 'center'; x.fillText(v.country.slice(0, 14).toUpperCase(), 1075, 238); x.textAlign = 'left'
    }
    x.save(); x.translate(950, 255); x.rotate(-0.15); x.strokeStyle = '#2b4c9b'; x.globalAlpha = 0.6; x.lineWidth = 4
    x.beginPath(); x.arc(0, 0, 66, 0, 7); x.stroke(); x.fillStyle = '#2b4c9b'; x.globalAlpha = 0.7; x.textAlign = 'center'
    x.font = `700 17px ${SANS}`; x.fillText(v.city.toUpperCase().slice(0, 12), 0, -4); x.font = `500 15px ${SANS}`; x.fillText(v.date, 0, 18); x.restore()
    x.globalAlpha = 1; x.textAlign = 'left'
    x.fillStyle = '#2a2a2a'; x.font = `italic 600 56px Georgia,serif`
    fit(x, v.city, 520, 56, 600, 'Georgia,serif', 'italic'); x.fillText(v.city, 650, 330)
    x.font = `400 28px Georgia,serif`; x.fillStyle = '#6a6354'; x.fillText(where(v), 652, 378)
    x.strokeStyle = 'rgba(43,76,155,.35)'; x.lineWidth = 2
    for (let yy = 430; yy <= 680; yy += 50) { x.beginPath(); x.moveTo(650, yy); x.lineTo(1130, yy); x.stroke() }
    if (note) { x.fillStyle = '#2b4c9b'; x.font = `italic 400 28px Georgia,serif`; wrap(x, note, 656, 418, 470, 50, 5) }
  }
  return encode(c)
}

export interface MapInput {
  feats: { geometry: { type: string; coordinates: any } }[]; visited: Set<string>; names: string[]; pins: [number, number][]
}

/** The world (equirectangular, lat 84..-58) with visited countries lit and the places pinned, inside a rounded rectangle. */
function drawMap(x: Ctx, s: MapInput, mx: number, my: number, mw: number, mh: number, r: number, bg = 'rgba(255,255,255,.03)') {
  const px = (lng: number) => mx + ((lng + 180) / 360) * mw, py = (lat: number) => my + ((84 - lat) / 142) * mh
  x.save(); x.beginPath(); x.roundRect(mx, my, mw, mh, r); x.clip()
  x.fillStyle = bg; x.fillRect(mx, my, mw, mh)
  x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 1 // graticule
  for (let lng = -150; lng < 180; lng += 30) { x.beginPath(); x.moveTo(px(lng), my); x.lineTo(px(lng), my + mh); x.stroke() }
  for (let lat = -30; lat < 84; lat += 30) { x.beginPath(); x.moveTo(mx, py(lat)); x.lineTo(mx + mw, py(lat)); x.stroke() }
  const draw = (lit: boolean) => s.feats.forEach((f, i) => {
    if (s.visited.has(s.names[i]) !== lit) return
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    x.beginPath()
    for (const p of polys) for (const ring of p) { ring.forEach((pt: number[], k: number) => (k ? x.lineTo(px(pt[0]), py(pt[1])) : x.moveTo(px(pt[0]), py(pt[1])))); x.closePath() }
    x.fill('evenodd')
  })
  x.fillStyle = '#2a303b'; draw(false)
  x.shadowColor = 'rgba(255,180,84,.55)'; x.shadowBlur = mw / 60; x.fillStyle = '#ffb454'; draw(true); x.shadowBlur = 0
  const u = mw / 200
  for (const [lng, lat] of s.pins) { x.fillStyle = '#fff'; x.beginPath(); x.arc(px(lng), py(lat), u, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,180,84,.9)'; x.lineWidth = u * 0.4; x.beginPath(); x.arc(px(lng), py(lat), u * 1.8, 0, 7); x.stroke() }
  x.restore()
}

/** Draws the small map shown in the stats card into an existing canvas. */
export function miniMap(c: HTMLCanvasElement, s: MapInput) {
  const x = c.getContext('2d')!
  x.clearRect(0, 0, c.width, c.height)
  drawMap(x, s, 0, 0, c.width, c.height, 0, 'rgba(0,0,0,0)')
}

export interface StatsCardInput extends MapInput {
  title: string; sub: string; countries: number; places: number; km: number; pct: number
  labels: [string, string, string]
}

/** 1080x1350 share image: a map with visited countries lit and your places pinned, the headline numbers and a progress bar. */
export async function statsCard(s: StatsCardInput): Promise<Blob> {
  const w = 1080, h = 1350, c = canvas(w, h), x = c.getContext('2d')!
  const bg = x.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#10141b'); bg.addColorStop(1, '#07090c')
  x.fillStyle = bg; x.fillRect(0, 0, w, h)
  const glow = x.createRadialGradient(w / 2, 540, 40, w / 2, 540, 720)
  glow.addColorStop(0, 'rgba(255,180,84,.18)'); glow.addColorStop(1, 'rgba(255,180,84,0)')
  x.fillStyle = glow; x.fillRect(0, 0, w, h)
  x.textBaseline = 'alphabetic'
  x.fillStyle = '#ffb454'; x.beginPath(); x.arc(70, 92, 9, 0, 7); x.fill()
  x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `700 30px ${SANS}`; x.fillText('Travelog', 92, 103)
  x.fillStyle = '#fff'; fit(x, s.title, w - 120, 120, 800); x.fillText(s.title, 60, 230)
  x.font = `500 38px ${SANS}`; x.fillStyle = 'rgba(255,255,255,.6)'; x.fillText(s.sub, 62, 285)

  drawMap(x, s, 40, 330, w - 80, 520, 34)

  const cols: [number, string][] = [[s.countries, s.labels[0]], [s.places, s.labels[1]], [s.km, s.labels[2]]]
  const cw = (w - 80 - 40) / 3
  cols.forEach(([n, l], i) => {
    const cx = 40 + i * (cw + 20)
    x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect(cx, 890, cw, 210, 28); x.fill()
    x.fillStyle = '#ffb454'; fit(x, n.toLocaleString('en'), cw - 40, 82, 800); x.fillText(n.toLocaleString('en'), cx + 22, 1000)
    x.fillStyle = 'rgba(255,255,255,.65)'; fit(x, l, cw - 40, 30, 500); x.fillText(l, cx + 24, 1056)
  })
  x.fillStyle = 'rgba(255,255,255,.1)'; x.beginPath(); x.roundRect(40, 1150, w - 80, 14, 7); x.fill()
  x.fillStyle = '#ffb454'; x.beginPath(); x.roundRect(40, 1150, Math.max(14, (w - 80) * Math.min(1, s.pct / 100)), 14, 7); x.fill()
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = `600 30px ${SANS}`; x.fillText(`${s.pct}%`, 40, 1218)
  return encode(c)
}
