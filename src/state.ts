import type * as ML from 'maplibre-gl'
import { DARK, LIGHT, type Pal } from './theme'
import type { Visit } from './types'

// Shared app state and small helpers. Everything that more than one screen reads or changes lives in `S`.
// The map library is a big separate chunk: the lock screen paints without it, and it downloads while you type the passphrase.
export const mapLib = () => import('maplibre-gl')
export const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
export const app = $('#app')
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const ui = navigator.language
export const uiLang = ui.slice(0, 2)
document.documentElement.lang = ui
export const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode: convenience only */ } },
}

export const S = {
  visits: [] as Visit[],
  map: undefined as unknown as ML.Map,
  ml: undefined as unknown as typeof ML, // the map library, loaded after the lock screen
  year: null as string | null, // the year the map is filtered to
  cleanup: null as (() => void) | null, // stops whatever the open sheet started
  counts: new Map<string, number>(), // places per country in view
  labelPx: 11, // current label font size (px), also used to estimate label boxes
  theme: (ls.get('theme') === 'light' || (ls.get('theme') !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark') as 'dark' | 'light',
  pal: DARK as Pal,
}
S.pal = S.theme === 'light' ? LIGHT : DARK

export const today = () => new Date().toLocaleDateString('sv') // local YYYY-MM-DD (toISOString is UTC: a day off in the evening or morning)
export const blank = (p: { lng: number; lat: number }, c = ''): Visit => ({ id: crypto.randomUUID(), lat: p.lat, lng: p.lng, country: c, city: '', date: today(), note: '', trip: '', photos: [] })
export const shown = () => (S.year ? S.visits.filter((v) => v.date.startsWith(S.year!)) : S.visits)
export const byDate = (a: Visit, b: Visit) => a.date.localeCompare(b.date)
