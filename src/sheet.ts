import { esc } from './dom'
import { ic } from './icons'
import { t } from './i18n'
import { landmark } from './landmarks'
import type { Visit } from './types'
import { flag, flagOf } from './countries'
import { refresh, setSel } from './mapview'
import { hydrate } from './photos'
import { slider } from './slider'
import { $, S, app, calm, ui } from './state'
import { place } from './views'

// The bottom sheet every card opens in, and the building blocks of cards.
let opener: Element | null = null

// ---------- sheet ----------
export function sheet(html: string, label = ''): HTMLElement {
  runCleanup()
  const s = $('#sheet')
  if (!s.classList.contains('open')) opener = document.activeElement
  s.innerHTML = `<button class="close" aria-label="${t('close')}">${ic('x', 16)}</button>${html}`
  s.setAttribute('aria-label', label)
  s.querySelector<HTMLElement>('.close')!.onclick = hide
  s.removeAttribute('inert'); s.classList.add('open'); app.classList.add('sheet-open')
  s.scrollTop = 0
  s.focus({ preventScroll: true })
  return s
}
function runCleanup() { S.cleanup?.(); S.cleanup = null }
export function closeSheet() {
  runCleanup()
  const s = $('#sheet')
  if (!s.classList.contains('open')) return
  s.classList.remove('open'); s.setAttribute('inert', ''); app.classList.remove('sheet-open')
  if (opener instanceof HTMLElement && document.contains(opener)) opener.focus({ preventScroll: true })
  opener = null
}
export function hide() {
  closeSheet()
  setSel(null)
  S.map.easeTo({ padding: { bottom: 0 }, duration: calm ? 0 : 300 })
  if (S.year) { S.year = null; refresh() }
}
export const lift = (c?: [number, number], zoom?: number) => S.map.easeTo({ ...(c && { center: c }), ...(zoom && { zoom: Math.max(S.map.getZoom(), zoom) }), padding: { bottom: Math.round(innerHeight * 0.34) }, duration: calm ? 0 : 450 })

interface HeroOpts { title: string; sub: string; q: string; cap?: boolean; std?: string; lang?: string; family?: string; spaced?: boolean }
/** Card header: the country's own gradient, its flag, and (when allowed) a real photo fading in. */
export const hero = (c: string, o: HeroOpts) => {
  const l = landmark(c)
  const st = `${o.family && !o.family.startsWith('"Inter Variable"') ? `font-family:${o.family};` : ''}${o.spaced === false ? 'letter-spacing:0;' : ''}`
  return `<header class="hero art" data-q="${esc(o.q)}" style="--h:${l.hue}">${flag(flagOf(c))}<div class="ht"><h2${o.lang ? ` lang="${o.lang}"` : ''} style="${esc(st)}">${esc(o.title)}</h2>${o.std ? `<p class="std">${esc(o.std)}</p>` : ''}<p>${esc(o.sub)}</p></div></header>`
}
const tile = (v: Visit) => {
  const l = landmark(v.country)
  return `<button class="tile" data-id="${esc(v.id)}"><div class="ti art" style="--h:${l.hue}">${v.photos[0] ? `<img data-p="${esc(v.photos[0])}" alt="">` : ''}${flag(flagOf(v.country), 'flag sm')}</div><b>${esc(v.city)}</b><span>${esc([v.date.slice(0, 4), v.country].filter(Boolean).join(' · '))}</span></button>`
}
export const tiles = (vs: Visit[]) => `<div class="slider tl"><div class="slides" tabindex="0" aria-label="${t('places')}">${vs.map(tile).join('')}</div></div>`
export const bindTiles = (s: HTMLElement) => {
  const sl = s.querySelector<HTMLElement>('.slider.tl')
  if (sl && sl.querySelectorAll('.tile').length > 1) { const stop = slider(sl); const prev = S.cleanup; S.cleanup = () => { stop(); prev?.() } }
  hydrate(s) // tiles only show your own thumbnails or the landmark drawing: no outside lookups for places you did not open
  s.querySelectorAll<HTMLButtonElement>('.tile').forEach((b) => (b.onclick = () => place(S.visits.find((v) => v.id === b.dataset.id)!)))
}

/** One row of facts in a place card: an icon, the main text and a quiet second line. */
export const factRow = (icon: string, main: string, sub = '') => `<li><span class="fi">${ic(icon, 18)}</span><span class="ft2"><b>${esc(main)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></li>`
export const longDate = (d: string) => { const x = new Date(d + 'T00:00:00'); return isNaN(+x) ? d : x.toLocaleDateString(ui, { day: 'numeric', month: 'long', year: 'numeric' }) }
export const coords = (lat: number, lng: number) => `${Math.abs(lat).toFixed(3)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lng).toFixed(3)}° ${lng < 0 ? 'W' : 'E'}`
