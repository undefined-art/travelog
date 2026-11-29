import type * as ML from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { load as loadCities, norm } from './cities'
import { esc } from './dom'
import { toast } from './dialog'
import { hideDetail, recolor, showDetail } from './detail'
import { createFog } from './fog'
import { ic } from './icons'
import { t, tn } from './i18n'
import { onThisDay, report, tripLines } from './stats'
import { DARK, LIGHT } from './theme'
import { onNetChange, slow } from './net'
import { visitedPieces, worldUrl } from './world'
import { byName, prepareCountries } from './countries'
import { edit } from './editor'
import { clusterImage, clusterImgs, fogOn, revealLabels, syncLabels } from './labels'
import { doImport, renderMenu } from './menu'
import { closeSheet, hide } from './sheet'
import { $, S, app, blank, calm, ls, mapLib, shown, uiLang } from './state'
import { country, place, spot, statsView } from './views'

// The map screen: shell, layers, theme, refresh, hover, selection and the automatic detailed map.
// tappable things on the detailed map: landmarks and towns/cities
const TAP = ['om-sight', 'om-sight-name', 'om-place-city', 'om-place-town', 'om-place-village']

// countries light up under the cursor only while zoomed out (close up you are looking at a city, not choosing a country)
const HOVER_MAX_ZOOM = 5.5

// visited-country glow: stronger with more places, fading out as the detailed map takes over
const VIS: any = ['interpolate', ['linear'], ['coalesce', ['feature-state', 'n'], 0], 0, 0, 1, 0.55, 6, 0.95]

let fog: ReturnType<typeof createFog>

let fogTok = 0

let ready = false // the map style (its world file is a download) has finished loading: style changes before that throw
let selected: string | null = null

// ---------- theme (dark / light, switchable at runtime) ----------
function paintTheme() {
  document.documentElement.dataset.theme = S.theme
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', S.pal.bg)
}
paintTheme()

function setTheme(next: 'dark' | 'light') {
  S.theme = next; S.pal = next === 'light' ? LIGHT : DARK
  ls.set('theme', next); paintTheme()
  if (ready) applyPalette()
  syncToggles()
}

/** Pushes the current palette into every themed layer, the fog and the detail map. Also runs once when the map has loaded. */
function applyPalette() {
  const p = (id: string, k: string, v: any) => S.map.setPaintProperty(id, k as any, v)
  p('bg', 'background-color', S.pal.bg); p('land', 'fill-color', S.pal.land); p('seen', 'fill-color', S.pal.acc); p('line', 'line-color', S.pal.bg)
  p('routes', 'line-color', S.pal.routes); p('pins-halo', 'circle-color', S.pal.acc); p('pins', 'circle-stroke-color', S.pal.acc)
  for (const id of clusterImgs) S.map.removeImage(id) // redrawn on demand with the new palette
  clusterImgs.clear()
  p('hov-fill', 'fill-color', S.pal.acc); p('hov-line', 'line-color', S.pal.acc);
  for (const id of ['sel-fill', 'sel-glow', 'sel-line']) p(id, id === 'sel-fill' ? 'fill-color' : 'line-color', S.pal.acc)
  fog.setColors({ veil: S.pal.fog, grain: S.pal.mist, rim: S.pal.acc })
  recolor(S.map, S.pal, uiLang, online())
}

// ---------- map shell ----------
export async function start() {
  app.innerHTML = `<div id="map"></div>
    <div class="stack"><button id="stat" class="glass hud"></button><button id="otd" class="glass chip" hidden></button></div>
    <div class="rail"><button id="menu" class="glass fab" aria-label="${t('menu')}" aria-haspopup="true" aria-expanded="false" aria-controls="pop">${ic('dots', 22)}</button>
      <div class="glass tog">
        <button id="tg-fog" title="${t('t_dim')}" aria-label="${t('t_dim')}">${ic('fog')}</button>
        <button id="tg-theme" title="${t('t_theme')}" aria-label="${t('t_theme')}"></button>
      </div></div>
    <div id="pop" class="glass" hidden></div><input type="file" id="imf" accept=".travelog,.json" hidden>
    <button id="add" class="glass" aria-label="${t('add')}"><span class="plus">${ic('plus', 22)}</span><span class="lab">${t('add')}</span></button>
    <div id="load" class="glass" hidden><i class="spin"></i>${t('loading')}</div>
    <div id="hov" hidden></div>
    <p id="attr" hidden><span><a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a></span><button aria-label="© OpenStreetMap" aria-expanded="false">i</button></p>
    <div id="sheet" class="glass" role="dialog" tabindex="-1" inert></div>`

  renderHud() // show the count at once; the map data below takes a moment
  S.ml = await mapLib()
  S.ml.setWorkerUrl(workerUrl)
  prepareCountries()
  const nul: any = ['==', ['get', 'name'], '']
  // Offline vector basemap from bundled data: zero tile requests, nothing leaks.
  S.map = new S.ml.Map({
    container: 'map', attributionControl: false, dragRotate: false, center: [12, 28], zoom: 1.5, minZoom: 1,
    renderWorldCopies: false, fadeDuration: 250,
    style: {
      version: 8,
      sources: {
        c: { type: 'geojson', data: worldUrl(), promoteId: 'name' }, // a URL: the worker downloads and parses it, the main thread never holds a copy
        v: { type: 'geojson', data: pins(), cluster: true, clusterRadius: 38, clusterMaxZoom: 6 },
        r: { type: 'geojson', data: routes() },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': S.pal.bg } },
        { id: 'land', type: 'fill', source: 'c', paint: { 'fill-color': S.pal.land } },
        { id: 'seen', type: 'fill', source: 'c', paint: { 'fill-color': S.pal.acc, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, VIS, 7, ['*', VIS, 0.12]] } },
        { id: 'line', type: 'line', source: 'c', paint: { 'line-color': S.pal.bg, 'line-width': 0.6 } },
        { id: 'hov-fill', type: 'fill', source: 'c', filter: nul, paint: { 'fill-color': S.pal.acc, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.2, HOVER_MAX_ZOOM, 0] } },
        { id: 'hov-line', type: 'line', source: 'c', filter: nul, paint: { 'line-color': S.pal.acc, 'line-width': 1.6, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.9, HOVER_MAX_ZOOM, 0] } },
        { id: 'sel-fill', type: 'fill', source: 'c', filter: nul, paint: { 'fill-color': S.pal.acc, 'fill-opacity': 0.2 } },
        { id: 'sel-glow', type: 'line', source: 'c', filter: nul, paint: { 'line-color': S.pal.acc, 'line-width': 9, 'line-blur': 7, 'line-opacity': 0.55 } },
        { id: 'sel-line', type: 'line', source: 'c', filter: nul, paint: { 'line-color': S.pal.acc, 'line-width': 2.2 } },
        { id: 'routes', type: 'line', source: 'r', paint: { 'line-color': S.pal.routes, 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [2, 2] } },
        { id: 'clusters', type: 'symbol', source: 'v', filter: ['has', 'point_count'], layout: { 'icon-image': ['concat', 'cl-', ['to-string', ['get', 'point_count']]], 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
        { id: 'pins-halo', type: 'circle', source: 'v', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 9, 8, 14, 14, 18], 'circle-color': S.pal.acc, 'circle-opacity': 0.3, 'circle-blur': 0.6 } },
        { id: 'pins', type: 'circle', source: 'v', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 4.5, 8, 6.5, 14, 9], 'circle-color': '#fff', 'circle-stroke-color': S.pal.acc, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 1, 2.5, 14, 4] } },
      ],
    },
  })
  S.map.touchZoomRotate.disableRotation()
  // cluster badges are drawn on demand as images (count inside), so no map fonts / network are needed
  S.map.on('styleimagemissing', (e) => {
    if (!e.id.startsWith('cl-')) return
    S.map.addImage(e.id, clusterImage(Number(e.id.slice(3))), { pixelRatio: 2 })
    clusterImgs.add(e.id)
  })
  fog = createFog(S.map, app, { veil: S.pal.fog, grain: S.pal.mist, rim: S.pal.acc }, revealLabels)
  fog.setOn(fogOn())
  let lfLast = 0
  const lf = () => { // label size in 0.5px steps: no per-frame text reflow while zooming
    const v = Math.round(Math.min(15, 8 + S.map.getZoom() * 1.7) * 2) / 2
    if (v !== lfLast) { lfLast = v; S.labelPx = v; app.style.setProperty('--lf', `${v}px`) }
  }
  S.map.on('zoom', lf); lf()

  // while the map moves, glass panels drop their blur: backdrop blur over a live WebGL canvas is the usual 60 fps killer
  // the state is held until the map has been calm for a moment, so a stream of wheel ticks doesn't toggle it back and forth (that was the flicker)
  let calmT = 0, labT = 0
  S.map.on('movestart', () => { clearTimeout(calmT); if (!app.classList.contains('moving')) app.classList.add('moving') })
  S.map.on('moveend', () => {
    clearTimeout(calmT); calmT = window.setTimeout(() => app.classList.remove('moving'), 280)
    clearTimeout(labT); labT = window.setTimeout(syncLabels, 140)
  })

  // taps vs drags: a press that moved, or lasted long, is a pan, never a selection
  let down = { x: 0, y: 0, t: 0 }
  S.map.getCanvas().addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }), { passive: true })
  S.map.on('click', (e) => {
    const o = e.originalEvent as MouseEvent
    if (Math.hypot(o.clientX - down.x, o.clientY - down.y) > 8 || performance.now() - down.t > 450) return
    const cl = S.map.queryRenderedFeatures(e.point, { layers: ['clusters'] })[0]
    if (cl) {
      const src = S.map.getSource('v') as ML.GeoJSONSource
      return void src.getClusterExpansionZoom(cl.properties!.cluster_id).then((zoom) => S.map.easeTo({ center: (cl.geometry as any).coordinates, zoom: zoom + 0.5, duration: calm ? 0 : 500 }))
    }
    const pin = S.map.queryRenderedFeatures(e.point, { layers: ['pins'] })[0]
    const v = pin && S.visits.find((x) => x.id === pin.properties!.id)
    if (v) return place(v)
    const spotF = spotAt(e.point)
    if (spotF) return spot(spotF)
    hide() // empty land or sea: only dismisses; countries open from their name label
  })
  for (const id of TAP) { // pointer cursor over things you can tap
    S.map.on('mouseenter', id, () => (S.map.getCanvas().style.cursor = 'pointer'))
    S.map.on('mouseleave', id, () => (S.map.getCanvas().style.cursor = ''))
  }
  let idleT = 0
  S.map.on('idle', () => { clearTimeout(idleT); idleT = window.setTimeout(syncLabels, 100) }) // clusters settle after data changes
  S.map.on('load', () => { ready = true; applyPalette(); setSel(selected); refresh(); syncDetail() })
  S.map.on('zoomend', syncDetail)

  // chunked detail loading is MapLibre's tile streaming; this just tells the user while tiles are still arriving
  let loadT = 0
  S.map.on('dataloading', (e: any) => { if (e.sourceId === 'om' && !loadT) loadT = window.setTimeout(() => { $('#load').hidden = false }, 350) })
  S.map.on('idle', () => { clearTimeout(loadT); loadT = 0; $('#load').hidden = true })

  // desktop: the country under the cursor lights up, always with its name; only while zoomed out, never while panning
  let hovRaf = 0
  const clearHover = () => { $('#hov').hidden = true; if (ready) setHover('') }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || hovRaf) return
    hovRaf = requestAnimationFrame(() => {
      hovRaf = 0
      if (!ready) return
      if ((e.target as Element).closest?.('.glass,.fab') || S.map.isMoving() || S.map.getZoom() >= HOVER_MAX_ZOOM) return clearHover()
      const r = S.map.getContainer().getBoundingClientRect()
      const land = S.map.queryRenderedFeatures([e.clientX - r.left, e.clientY - r.top], { layers: ['land'] })[0]
      const name = land ? String(land.properties!.name) : ''
      const nm = byName.get(name)?.nm
      setHover(name)
      const h = $('#hov')
      h.hidden = !name
      if (name) {
        h.innerHTML = `<span>${esc(nm?.native ?? name)}</span>${nm && norm(nm.std) !== norm(nm.native) ? `<small>${esc(nm.std)}</small>` : ''}`
        h.style.transform = `translate(${e.clientX + 16}px,${e.clientY + 16}px)`
      }
    })
  }, { passive: true })
  document.addEventListener('pointerleave', clearHover)

  $('#stat').onclick = statsView
  $('#add').onclick = () => edit(blank(S.map.getCenter()), true)
  const popOpen = (o: boolean) => { $('#pop').hidden = !o; $('#menu').setAttribute('aria-expanded', String(o)) }
  $('#menu').onclick = () => { renderMenu(); popOpen(!!$('#pop').hidden) }
  $('#tg-fog').onclick = () => { const on = ls.get('fog') === '0'; ls.set('fog', on ? '1' : '0'); fog.setOn(on); syncLabels(); syncToggles() }
  $('#tg-theme').onclick = () => setTheme(S.theme === 'dark' ? 'light' : 'dark')
  document.addEventListener('click', (e) => { if (!(e.target as Element).closest('#pop,#menu')) popOpen(false) })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#pop').hidden) { popOpen(false); $('#menu').focus() } else hide() } })
  $<HTMLInputElement>('#imf').onchange = doImport
  // the desktop webview ignores target=_blank: hand credit links to the system browser
  if ((window as any).__TAURI_INTERNALS__) document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[target=_blank]')
    if (a) { e.preventDefault(); void import('@tauri-apps/plugin-opener').then((o) => o.openUrl(a.href)) }
  })
  // map credits stay one tap away (a compact attribution, as OSM allows) instead of a line of text over the map
  $('#attr button').onclick = () => { const o = $('#attr').classList.toggle('open'); $('#attr button').setAttribute('aria-expanded', String(o)) }
  // lock again after 5 minutes in the background: the key lives only in memory, a reload drops it
  let hiddenAt = 0
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now()
    else if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) location.reload()
  })
  // Safari in a tab may erase site data after 7 days without a visit; an app on the Home Screen keeps it. Say so once.
  const nav = navigator as Navigator & { standalone?: boolean }
  if (nav.standalone === false && !(window as any).Capacitor?.isNativePlatform?.() && !ls.get('a2hs')) { ls.set('a2hs', '1'); toast(t('a_a2hs')) }
  // fetch the city list once while there may be a network, so city search also works offline later
  if ('requestIdleCallback' in window) requestIdleCallback(() => void loadCities().catch(() => {})); else setTimeout(() => void loadCities().catch(() => {}), 2000)
  syncToggles()
}

const pins = () => ({
  type: 'FeatureCollection' as const,
  features: shown().map((v) => ({ type: 'Feature' as const, properties: { id: v.id }, geometry: { type: 'Point' as const, coordinates: [v.lng, v.lat] } })),
})
/** Places that share a trip are joined in date order. */
const routes = () => ({
  type: 'FeatureCollection' as const,
  features: tripLines(shown()).map((a) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: a.map((v) => [v.lng, v.lat]) } })),
})

export function refresh() {
  if (!ready) return // style still loading; the load event refreshes
  ;(S.map.getSource('v') as ML.GeoJSONSource).setData(pins() as any)
  ;(S.map.getSource('r') as ML.GeoJSONSource).setData(routes() as any)
  S.map.removeFeatureState({ source: 'c' })
  S.counts = new Map()
  for (const v of shown()) if (v.country) S.counts.set(v.country, (S.counts.get(v.country) ?? 0) + 1)
  for (const [id, c] of S.counts) S.map.setFeatureState({ source: 'c', id }, { n: c })
  syncLabels()
  fog.setPlaces(S.visits.map((v) => [v.lng, v.lat]))
  const my = ++fogTok // only the visited countries' outlines are fetched, and only a still-current answer is used
  visitedPieces([...new Set(S.visits.map((v) => v.country))].filter((n) => byName.has(n)))
    .then((p) => { if (my === fogTok) fog.setVisited(p) }).catch(() => {})
  renderHud()
  const o = onThisDay(S.visits)[0]
  $('#otd').hidden = !o
  if (o) { $('#otd').textContent = `${t('otd')} · ${o.city}, ${o.date.slice(0, 4)}`; $('#otd').onclick = () => place(o) }
  const due = S.visits.length > 0 && Date.now() - Number(ls.get('lastExport') ?? 0) > 30 * 864e5
  const mb = $('#menu')
  mb.classList.toggle('needs-backup', due) // the middle dot of the menu icon turns amber
  mb.setAttribute('aria-label', due ? `${t('menu')}: ${t('due')}` : t('menu'))
}

function renderHud() {
  const r = report(S.visits)
  const C = 2 * Math.PI * 21
  const off = C * (1 - Math.max(r.pct / 100, r.countries ? 0.05 : 0))
  $('#stat').setAttribute('aria-label', `${t('stats')}: ${r.countries} ${tn('country', r.countries)}`)
  $('#stat').innerHTML = `<span class="ring"><svg viewBox="0 0 52 52" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--acc2)"/><stop offset="1" style="stop-color:var(--acc)"/></linearGradient></defs>
    <circle class="trk" cx="26" cy="26" r="21"/><circle class="prg" cx="26" cy="26" r="21" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 26 26)"/></svg>${ic('globe', 18)}</span>
    <span class="ht"><span class="hn"><b>${r.countries}</b>${tn('country', r.countries)}</span><small>${t('hud', { p: r.pct })}</small></span>`
}

function syncToggles() {
  const set = (id: string, on: boolean) => { const b = $(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) }
  set('#tg-fog', fogOn())
  $('#tg-theme').innerHTML = ic(S.theme === 'dark' ? 'sun' : 'moon')
  $('#tg-theme').setAttribute('aria-pressed', String(S.theme === 'light'))
}

// ---------- hover highlight (countries only) ----------
let hovCountry = ''
function setHover(country: string) {
  if (country === hovCountry) return
  hovCountry = country
  const f: any = ['==', ['get', 'name'], country]
  S.map.setFilter('hov-fill', f); S.map.setFilter('hov-line', f)
}

/** The town or landmark nearest to a screen point (within ~16 px), if the detailed map is showing any. */
function spotAt(p: { x: number; y: number }) {
  const layers = TAP.filter((id) => S.map.getLayer(id))
  if (!layers.length) return undefined
  return S.map.queryRenderedFeatures([[p.x - 16, p.y - 16], [p.x + 16, p.y + 16]], { layers })
    .filter((f) => f.properties?.name)
    .map((f) => { const q = S.map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]); return { f, d: Math.hypot(q.x - p.x, q.y - p.y) } })
    .sort((a, b) => a.d - b.d)[0]?.f
}

export function setSel(name: string | null) {
  selected = name
  if (!ready) return // applied on load
  const f: any = ['==', ['get', 'name'], name ?? '']
  for (const id of ['sel-fill', 'sel-glow', 'sel-line']) S.map.setFilter(id, f)
}

/** Highlight the country, fly so that all of it fits above the card, and only then slide the card in. */
export function focusCountry(name: string) {
  const c = byName.get(name)
  if (!c) return
  closeSheet()
  setSel(name)
  let done = false
  const open = () => { if (!done) { done = true; country(name) } }
  S.map.fitBounds(c.meta.b, { padding: { top: 120, bottom: Math.round(innerHeight * 0.47), left: 28, right: 28 }, maxZoom: 6.5, duration: calm ? 0 : 1000, essential: true })
  S.map.once('moveend', open)
  setTimeout(open, calm ? 30 : 1400) // already framed: no move, no moveend
}

// ---------- detailed map ----------
// Automatic. The bundled map is fully offline; the detailed map (OpenFreeMap tiles) is added once you zoom in far enough, while the connection
// is up and not slow, and removed again when it drops (re-checked whenever the connection changes).
const online = () => !slow()
let detailOn = false
function syncDetail() {
  if (!ready) return
  if (online()) { if (!detailOn && S.map.getZoom() >= 4.8) { detailOn = true; showDetail(S.map, S.pal, uiLang) } }
  else if (detailOn) { detailOn = false; hideDetail(S.map, S.pal) }
  $('#attr').hidden = !detailOn // OSM data on screen must be credited (ODbL)
}
onNetChange(syncDetail)
