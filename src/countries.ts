import { esc } from './dom'
import { countryName, type CName } from './names'
import { flagUrl, META, type Meta } from './world'
import { ui } from './state'

// Country list for labels, search and flags (from the bundled world metadata).
// ---------- country labels: native name big, familiar name small; the label is the way into a country ----------
export interface C { name: string; meta: Meta; center: [number, number]; span: number; nm: CName }
export const countries: C[] = []
export const byName = new Map<string, C>()

export const isoName = new Map<string, string>() // ISO2 -> the map's name for that country
export function prepareCountries() {
  countries.push(...META.map((x) => ({ name: x.n, meta: x, center: x.c, span: x.s, nm: countryName(x.id ?? undefined, x.n, ui) })))
  countries.forEach((c) => { byName.set(c.name, c); if (c.meta.iso) isoName.set(c.meta.iso, c.name) })
}

/** Flag of a country by its map name (an SVG that ships with the app: works offline, same look on every platform). */
export const flagOf = (country: string) => byName.get(country)?.meta.iso ?? null
export const flag = (iso: string | null, cls = 'flag') => (iso ? `<img class="${cls}" src="${esc(flagUrl(iso))}" alt="" loading="lazy">` : '')
// a flag that did not load (offline) just disappears instead of showing a broken-image icon
addEventListener('error', (e) => { const i = e.target; if (i instanceof HTMLImageElement && i.classList.contains('flag')) i.style.visibility = 'hidden' }, true)
