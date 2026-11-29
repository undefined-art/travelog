import type * as ML from 'maplibre-gl'
import { norm } from './cities'
import { esc } from './dom'
import { toast } from './dialog'
import { ic } from './icons'
import { t, tn } from './i18n'
import { landmark } from './landmarks'
import { fileExt, MAX_PHOTOS, miniMap, POSTCARD_STYLES, postcard, statsCard } from './postcard'
import { saveFile } from './share'
import { report, WORLD_COUNTRIES } from './stats'
import type { Visit } from './types'
import { flagUrl, fullWorld } from './world'
import { byName, flag, flagOf } from './countries'
import { edit } from './editor'
import { focusCountry, refresh, setSel } from './mapview'
import { hydrate, photoSrc, wikiHydrate } from './photos'
import { bindTiles, coords, factRow, hero, lift, longDate, sheet, tiles } from './sheet'
import { slider, sliderUi } from './slider'
import { $, S, blank, byDate, calm, shown } from './state'

// Cards: stats, a year, a country, a spot on the detailed map, one of your places.
// ---------- views ----------
export function statsView() {
  setSel(null); S.year = null; refresh()
  const r = report(S.visits)
  const ys = Object.keys(r.byYear).sort().reverse()
  const top = topCountries(S.visits)
  const m = (cls: string, icon: string, n: string | number, l: string) => `<div class="mt ${cls}"><span class="mi">${ic(icon, 16)}</span><b>${n}</b><span>${l}</span></div>`
  const s = sheet(`<div class="sx-map"><canvas width="1100" height="550" aria-hidden="true"></canvas>
      <div class="sx-cap"><b>${r.countries}</b><span>/ ${WORLD_COUNTRIES} ${tn('country', WORLD_COUNTRIES)}</span><em>${r.pct}% ${t('explored')}</em></div></div>
    ${S.visits.length ? `<div class="mts">${m('a', 'pin', S.visits.length, t('places'))}${m('b', 'globe', r.cities, t('cities'))}${m('c', 'trip', r.km.toLocaleString('en'), t('distance'))}</div>
      <p class="sx-laps">${r.laps} ${t('laps')}</p>` : `<p class="sub">${t('hint')}</p>`}
    ${ys.length ? `<h3>${t('years')}</h3><div class="yrs"><button class="yr on">${t('all')}</button>${ys.map((y) => `<button class="yr" data-y="${y}">${y}</button>`).join('')}</div>` : ''}
    ${top.length ? `<h3>${t('top')}</h3><div class="fl">${top.map(([c, n]) => `<button class="fc" data-c="${esc(c)}">${flag(flagOf(c), 'flag md')}<b>${esc(c)}</b><span>${n} ${tn('place', n)}</span></button>`).join('')}</div>` : ''}
    ${S.visits.length ? `<button class="ghost wide sx-share" id="sh">${ic('share', 18)}${t('share')}</button>` : ''}`, t('stats'))
  s.querySelectorAll<HTMLButtonElement>('[data-y]').forEach((b) => (b.onclick = () => yearView(b.dataset.y!)))
  s.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => (b.onclick = () => focusCountry(b.dataset.c!)))
  if (S.visits.length) $('#sh').onclick = () => shareStats(null)
  // the little world map: drawn from the same outlines as the big one, once they are here
  const cv = s.querySelector<HTMLCanvasElement>('.sx-map canvas')!
  void fullWorld().then((w) => {
    if (!cv.isConnected) return
    miniMap(cv, { feats: w.features, names: w.features.map((f) => f.properties.name), visited: new Set(S.visits.map((v) => v.country)), pins: S.visits.map((v) => [v.lng, v.lat] as [number, number]) })
    cv.classList.add('ready')
  }).catch(() => { /* the numbers still show */ })
}
/** The countries you logged most places in (up to 5). */
function topCountries(vs: Visit[]): [string, number][] {
  const n = new Map<string, number>()
  for (const v of vs) if (v.country) n.set(v.country, (n.get(v.country) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 5)
}

function yearView(y: string) {
  S.year = y; refresh()
  const vs = shown().sort(byDate)
  const r = report(vs)
  const s = sheet(`<h2>${y}</h2><p class="sub">${r.countries} ${tn('country', r.countries)} · ${vs.length} ${tn('place', vs.length)} · ${r.km.toLocaleString('en')} ${t('distance')}</p>
    ${tiles(vs)}
    <div class="row"><button class="ghost" id="sh">${ic('share', 18)}${t('share')}</button><i></i><button class="ghost" id="all">${t('all_years')}</button></div>`, y)
  bindTiles(s)
  $('#sh').onclick = () => shareStats(y)
  $('#all').onclick = statsView
  const b = new S.ml.LngLatBounds()
  vs.forEach((v) => b.extend([v.lng, v.lat]))
  if (vs.length) S.map.fitBounds(b, { padding: { top: 90, left: 40, right: 40, bottom: Math.round(innerHeight * 0.45) }, maxZoom: 5, duration: calm ? 0 : 700 })
}

async function shareStats(y: string | null) {
  const vs = y ? S.visits.filter((v) => v.date.startsWith(y)) : S.visits
  const r = report(vs)
  const world = await fullWorld()
  const blob = await statsCard({
    title: y ?? 'Travelog', sub: `${r.countries}/${WORLD_COUNTRIES} ${tn('country', r.countries)}`, pct: r.pct, pins: vs.map((v) => [v.lng, v.lat] as [number, number]), countries: r.countries, places: vs.length, km: r.km,
    feats: world.features, visited: new Set(vs.map((v) => v.country)), names: world.features.map((f) => f.properties.name), labels: [tn('country', r.countries), tn('place', vs.length), 'km'],
  })
  await saveFile(blob, `travelog-${y ?? 'all'}.${fileExt(blob)}`)
}

export function country(name: string) {
  const c = byName.get(name)
  const vs = S.visits.filter((v) => v.country === name).sort((a, b) => b.date.localeCompare(a.date))
  const sub = vs.length ? `${vs.length} ${tn('place', vs.length)} · ${t('since', { y: vs[vs.length - 1].date.slice(0, 4) })}` : t('not_visited')
  const l = landmark(name)
  const nm = c?.nm
  const s = sheet(`${hero(name, { title: nm?.native ?? name, std: nm && norm(nm.std) !== norm(nm.native) ? nm.std : undefined, lang: nm?.lang, family: nm?.family, spaced: nm?.spaced, sub, q: l.name ? `${l.name} ${name}` : name })}
    ${vs.length ? tiles(vs) : ''}
    <div class="row"><button class="pri wide" id="np">${ic('plus', 18)}${t('add_here')}</button></div>`, nm?.native ?? name)
  bindTiles(s)
  wikiHydrate(s)
  $('#np').onclick = () => edit(blank({ lng: c?.center[0] ?? 0, lat: c?.center[1] ?? 0 }, name), true)
}

/** A landmark or town tapped on the detailed map: what it is, a photo (online), and a way to log it. */
export function spot(f: ML.MapGeoJSONFeature) {
  setSel(null)
  const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates
  const name = String(f.properties!.name)
  const ctry = String(S.map.queryRenderedFeatures(S.map.project([lng, lat]), { layers: ['land'] })[0]?.properties?.name ?? '')
  const isSight = String(f.layer.id).startsWith('om-sight')
  const kind = isSight ? t('lm') : t('k_' + String(f.properties!.class))
  const s = sheet(`${hero(ctry, { title: name, sub: [kind, ctry].filter(Boolean).join(' · '), q: `${name} ${ctry}`, cap: false })}
    <ul class="facts">${factRow(isSight ? 'photo' : 'pin', kind, ctry)}${factRow('globe', coords(lat, lng))}</ul>
    <button class="pri wide" id="np">${ic('plus', 18)}${t('add_here')}</button>`, name)
  wikiHydrate(s)
  lift([lng, lat])
  $('#np').onclick = () => edit({ ...blank({ lng, lat }, ctry), city: name }, true)
}

export function place(v: Visit) {
  setSel(null)
  const hue = landmark(v.country).hue
  const slides = `<div class="slider lead"><div class="slides" tabindex="0" aria-label="${t('photos')}">${v.photos.map((p) => `<img class="art" style="--h:${hue}" data-p="${esc(p)}" alt="">`).join('')}</div>${sliderUi(v.photos.length)}</div>`
  const head = v.photos.length
    ? `${slides}<h2 class="pt">${esc(v.city)}</h2><p class="meta">${flag(flagOf(v.country), 'flag sm')}<span>${esc(v.country)}</span></p>`
    : hero(v.country, { title: v.city, sub: v.country, q: `${v.city} ${v.country}`, cap: false })
  const s = sheet(`${head}
    <div class="acts"><button class="act" id="a-pc">${ic('card', 20)}<span>${t('postcard')}</span></button><button class="act" id="a-map">${ic('pin', 20)}<span>${t('on_map')}</span></button><button class="act" id="ed">${ic('edit', 20)}<span>${t('edit')}</span></button></div>
    <ul class="facts">${v.date ? factRow('cal', longDate(v.date)) : ''}${v.trip ? factRow('trip', v.trip) : ''}${factRow('pin', coords(v.lat, v.lng), v.country)}</ul>
    ${v.note ? `<blockquote class="note">${esc(v.note)}</blockquote>` : ''}
    <div class="pcb" hidden><div class="slider pc"><div class="slides" tabindex="0" aria-label="${t('postcard')}">${POSTCARD_STYLES.map(() => `<div class="pcv busy"><img alt=""><span class="spin"></span></div>`).join('')}</div>
      <div class="pcn"><b>${t('s_' + POSTCARD_STYLES[0])}</b><div class="dots">${'<i></i>'.repeat(POSTCARD_STYLES.length)}</div></div></div>
      <button class="pri wide" id="pcs">${ic('share', 18)}${t('share')}</button></div>`, v.city)
  hydrate(s)
  wikiHydrate(s)
  lift([v.lng, v.lat], 9) // a tapped place opens at city level, where the detailed map takes over
  $('#ed').onclick = () => edit(v, false)
  $('#a-map').onclick = () => S.map.easeTo({ center: [v.lng, v.lat], zoom: Math.max(S.map.getZoom(), 12), duration: calm ? 0 : 700 })
  const stops: (() => void)[] = []
  const ph = s.querySelector<HTMLElement>('.slider.lead')
  if (ph && v.photos.length > 1) stops.push(slider(ph, { full: true }))
  // postcards are made when you open the section: one picture per style, one after the other; the one on screen is the file that gets saved
  const iso = flagOf(v.country), pcb = s.querySelector<HTMLElement>('.pcb')!
  const imgs = [...s.querySelectorAll<HTMLImageElement>('.pcv img')], label = s.querySelector('.pcn b')!
  const blobs: (Blob | undefined)[] = [], urls: string[] = []
  let at = 0, alive = true, started = false
  const start = () => {
    started = true
    stops.push(slider(s.querySelector<HTMLElement>('.slider.pc')!, { on: (i) => { at = i; label.textContent = t('s_' + POSTCARD_STYLES[i]) } }))
    const srcs = Promise.all(v.photos.slice(0, MAX_PHOTOS).map(photoSrc)).then((a) => a.filter((p): p is string => !!p))
    void (async () => {
      for (let i = 0; i < POSTCARD_STYLES.length && alive; i++) {
        try {
          const b = await postcard(v, await srcs, POSTCARD_STYLES[i], iso ? flagUrl(iso, 320) : undefined)
          if (!alive) return
          blobs[i] = b; imgs[i].src = urls[i] = URL.createObjectURL(b); imgs[i].parentElement!.classList.remove('busy')
        } catch { if (alive) { toast(t('a_photo')); return } }
      }
    })()
  }
  $('#a-pc').onclick = () => {
    pcb.hidden = !pcb.hidden
    $('#a-pc').classList.toggle('on', !pcb.hidden)
    if (!pcb.hidden) { if (!started) start(); pcb.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }) }
  }
  $('#pcs').onclick = () => { const b = blobs[at]; if (b) void saveFile(b, `postcard-${v.city.replace(/[^\p{L}\p{N}]+/gu, '-')}-${POSTCARD_STYLES[at]}.${fileExt(b)}`) }
  const prevCleanup = S.cleanup
  S.cleanup = () => { alive = false; urls.forEach((u) => URL.revokeObjectURL(u)); stops.forEach((f) => f()); prevCleanup?.() }
}
