import { landmark } from './landmarks'
import type { Visit } from './types'

export type PostcardStyle = 'classic' | 'polaroid' | 'stamp'
const W = 1200, H = 800
type Ctx = CanvasRenderingContext2D

async function img(src: string): Promise<HTMLImageElement> {
  const i = new Image()
  i.src = src
  await i.decode()
  return i
}

function cover(x: Ctx, i: HTMLImageElement, rx: number, ry: number, rw: number, rh: number) {
  x.save(); x.beginPath(); x.rect(rx, ry, rw, rh); x.clip()
  const s = Math.max(rw / i.width, rh / i.height)
  x.drawImage(i, rx + (rw - i.width * s) / 2, ry + (rh - i.height * s) / 2, i.width * s, i.height * s)
  x.restore()
}

/** Photo if there is one, otherwise the country's gradient with its flag. */
async function art(x: Ctx, photo: string | undefined, flagSrc: string | undefined, v: Visit, rx: number, ry: number, rw: number, rh: number) {
  if (photo) return cover(x, await img(photo), rx, ry, rw, rh)
  const lm = landmark(v.country)
  const g = x.createLinearGradient(rx, ry, rx + rw, ry + rh)
  g.addColorStop(0, `hsl(${lm.hue} 42% 32%)`); g.addColorStop(1, `hsl(${(lm.hue + 50) % 360} 48% 14%)`)
  x.fillStyle = g; x.fillRect(rx, ry, rw, rh)
  if (!flagSrc) return
  try {
    const f = await img(flagSrc)
    const w = Math.min(rw * 0.5, rh * 0.5 * (4 / 3)), h = w * 0.75
    x.save(); x.beginPath(); x.roundRect(rx + (rw - w) / 2, ry + (rh - h) / 2, w, h, w * 0.04); x.clip()
    x.drawImage(f, rx + (rw - w) / 2, ry + (rh - h) / 2, w, h); x.restore()
  } catch { /* no flag file: the gradient alone is fine */ }
}

const where = (v: Visit) => [v.country, v.date].filter(Boolean).join(' · ')
const png = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'))
const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })

/** Renders a postcard PNG locally in one of three styles. */
export async function postcard(v: Visit, photo: string | undefined, style: PostcardStyle = 'classic', flagSrc?: string): Promise<Blob> {
  const c = canvas(W, H)
  const x = c.getContext('2d')!
  x.textBaseline = 'alphabetic'
  if (style === 'classic') {
    await art(x, photo, flagSrc, v, 0, 0, W, H)
    const sh = x.createLinearGradient(0, H * 0.55, 0, H)
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.78)')
    x.fillStyle = sh; x.fillRect(0, 0, W, H)
    x.strokeStyle = '#fff'; x.lineWidth = 24; x.strokeRect(12, 12, W - 24, H - 24)
    x.fillStyle = '#fff'
    x.font = '800 96px system-ui,sans-serif'; x.fillText(v.city, 70, H - 150)
    x.font = '500 44px system-ui,sans-serif'; x.fillText(where(v), 70, H - 90)
  } else if (style === 'polaroid') {
    const lm = landmark(v.country)
    x.fillStyle = `hsl(${lm.hue} 18% 86%)`; x.fillRect(0, 0, W, H)
    x.save(); x.translate(W / 2, H / 2); x.rotate(-0.045)
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 40; x.shadowOffsetY = 18
    x.fillStyle = '#fbfaf6'; x.fillRect(-340, -350, 680, 720)
    x.shadowColor = 'transparent'
    await art(x, photo, flagSrc, v, -300, -310, 600, 520)
    x.fillStyle = '#2a2a2a'; x.textAlign = 'center'
    x.font = 'italic 600 52px Georgia,serif'; x.fillText(v.city, 0, 290)
    x.font = '400 28px Georgia,serif'; x.fillStyle = '#666'; x.fillText(where(v), 0, 335)
    x.restore()
  } else {
    x.fillStyle = '#1c2230'; x.fillRect(0, 0, W, H)
    const sx = 70, sy = 50, sw = 520, sh2 = 700
    x.fillStyle = '#f6f1e4'; x.fillRect(sx, sy, sw, sh2)
    x.fillStyle = '#1c2230' // perforation = bg-coloured notches
    for (let i = 0; i <= sw; i += 40) for (const yy of [sy, sy + sh2]) { x.beginPath(); x.arc(sx + i, yy, 11, 0, 7); x.fill() }
    for (let i = 0; i <= sh2; i += 40) for (const xx of [sx, sx + sw]) { x.beginPath(); x.arc(xx, sy + i, 11, 0, 7); x.fill() }
    await art(x, photo, flagSrc, v, sx + 34, sy + 34, sw - 68, sh2 - 150)
    x.fillStyle = '#1c2230'; x.font = '700 40px system-ui,sans-serif'; x.textAlign = 'left'
    x.fillText(v.country || v.city, sx + 34, sy + sh2 - 56)
    x.textAlign = 'left'; x.fillStyle = '#fff'
    x.font = '800 110px system-ui,sans-serif'; x.fillText(v.city, 660, 400)
    x.font = '500 40px system-ui,sans-serif'; x.fillStyle = 'rgba(255,255,255,.7)'; x.fillText(where(v), 662, 460)
    x.save(); x.translate(470, 640); x.rotate(-0.2); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 5
    x.beginPath(); x.arc(0, 0, 90, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 74, 0, 7); x.stroke()
    x.fillStyle = 'rgba(255,255,255,.85)'; x.textAlign = 'center'; x.font = '700 22px system-ui,sans-serif'
    x.fillText(v.city.toUpperCase().slice(0, 14), 0, -6); x.font = '500 20px system-ui,sans-serif'; x.fillText(v.date, 0, 24)
    x.beginPath(); x.moveTo(110, -20); x.lineTo(280, -20); x.moveTo(110, 4); x.lineTo(280, 4); x.moveTo(110, 28); x.lineTo(280, 28); x.stroke()
    x.restore()
  }
  return png(c)
}

export interface StatsCardInput {
  title: string; sub: string; countries: number; places: number; km: number
  feats: { geometry: { type: string; coordinates: any } }[]; visited: Set<string>; names: string[]; labels: [string, string, string]
}

/** 1080x1350 share image: mini world map with visited countries lit, plus the headline numbers. */
export async function statsCard(s: StatsCardInput): Promise<Blob> {
  const w = 1080, h = 1350, c = canvas(w, h), x = c.getContext('2d')!
  x.fillStyle = '#0b0d10'; x.fillRect(0, 0, w, h)
  const g = x.createRadialGradient(w / 2, 520, 50, w / 2, 520, 700)
  g.addColorStop(0, 'rgba(255,180,84,.14)'); g.addColorStop(1, 'rgba(255,180,84,0)')
  x.fillStyle = g; x.fillRect(0, 0, w, h)
  const mx = 40, my = 250, mw = w - 80, mh = 560 // equirectangular, lat 84..-58
  x.save(); x.beginPath(); x.rect(mx, my, mw, mh); x.clip()
  s.feats.forEach((f, i) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    x.fillStyle = s.visited.has(s.names[i]) ? '#ffb454' : '#1d222b'
    x.beginPath()
    for (const p of polys) for (const ring of p) {
      ring.forEach((pt: number[], k: number) => {
        const X = mx + ((pt[0] + 180) / 360) * mw, Y = my + ((84 - pt[1]) / 142) * mh
        k ? x.lineTo(X, Y) : x.moveTo(X, Y)
      })
      x.closePath()
    }
    x.fill('evenodd')
  })
  x.restore()
  x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'
  x.font = '800 96px system-ui,sans-serif'; x.fillText(s.title, 60, 150)
  x.font = '500 38px system-ui,sans-serif'; x.fillStyle = 'rgba(255,255,255,.6)'; x.fillText(s.sub, 62, 205)
  const cols: [number, string][] = [[s.countries, s.labels[0]], [s.places, s.labels[1]], [s.km, s.labels[2]]]
  cols.forEach(([n, l], i) => {
    const cx = 60 + i * 340
    x.fillStyle = '#ffb454'; x.font = '800 130px system-ui,sans-serif'; x.fillText(n.toLocaleString('en'), cx, 1010)
    x.fillStyle = 'rgba(255,255,255,.65)'; x.font = '500 36px system-ui,sans-serif'; x.fillText(l, cx + 4, 1070)
  })
  x.fillStyle = 'rgba(255,255,255,.35)'; x.font = '600 32px system-ui,sans-serif'; x.fillText('Travelog', 60, 1280)
  return png(c)
}
