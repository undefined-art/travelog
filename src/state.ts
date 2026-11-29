import type * as ML from 'maplibre-gl'
import { DARK, LIGHT, type Pal } from './theme'
import type { Visit } from './types'

// separate chunk so the lock screen renders without it
export const mapLib = () => import('maplibre-gl')
export const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
export const app = $('#app')
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const ui = navigator.language
export const uiLang = ui.slice(0, 2)
document.documentElement.lang = ui
export const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
}

export const S = {
  visits: [] as Visit[],
  map: undefined as unknown as ML.Map,
  ml: undefined as unknown as typeof ML,
  year: null as string | null,
  cleanup: null as (() => void) | null, // teardown for the open sheet
  counts: new Map<string, number>(),
  labelPx: 11, // label font size, also used for collision boxes
  theme: (ls.get('theme') === 'light' || (ls.get('theme') !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark') as 'dark' | 'light',
  pal: DARK as Pal,
}
S.pal = S.theme === 'light' ? LIGHT : DARK

export const today = () => new Date().toLocaleDateString('sv') // local date; toISOString would give the UTC day
export const blank = (p: { lng: number; lat: number }, c = ''): Visit => ({ id: crypto.randomUUID(), lat: p.lat, lng: p.lng, country: c, city: '', date: today(), note: '', trip: '', photos: [] })
export const shown = () => (S.year ? S.visits.filter((v) => v.date.startsWith(S.year!)) : S.visits)
export const byDate = (a: Visit, b: Visit) => a.date.localeCompare(b.date)
