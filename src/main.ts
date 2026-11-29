import type * as ML from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import './fonts.css'
import './map.css'
import './style.css'
import * as vault from './store'
import { load as loadCities, norm, regionName, search, type City } from './cities'
import { autocomplete, esc, rank } from './dom'
import { askPass, confirmBox, toast } from './dialog'
import { hideDetail, recolor, showDetail } from './detail'
import { createFog } from './fog'
import { ic } from './icons'
import { t, tn } from './i18n'
import { landmark } from './landmarks'
import { countryName, type CName } from './names'
import { fileExt, MAX_PHOTOS, miniMap, POSTCARD_STYLES, postcard, statsCard, type PostcardStyle } from './postcard'
import { saveFile } from './share'
import { onThisDay, report, tripLines, WORLD_COUNTRIES } from './stats'
import { DARK, LIGHT, type Pal } from './theme'
import type { Visit } from './types'
import { wikiPhoto } from './wiki'
import * as errlog from './errlog'
import { onNetChange, slow } from './net'
import { flagUrl, fullWorld, META, visitedPieces, worldUrl, type Meta } from './world'

errlog.install()

// The map library is a big separate chunk: the lock screen paints without it, and it downloads while you type the passphrase.
let maplibregl!: typeof ML
const mapLib = () => import('maplibre-gl')
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const app = $('#app')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const ui = navigator.language
const uiLang = ui.slice(0, 2)
document.documentElement.lang = ui
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode: convenience only */ } },
}

// tappable things on the detailed map: landmarks and towns/cities
const TAP = ['om-sight', 'om-sight-name', 'om-place-city', 'om-place-town', 'om-place-village']

// countries light up under the cursor only while zoomed out (close up you are looking at a city, not choosing a country)
const HOVER_MAX_ZOOM = 5.5

// visited-country glow: stronger with more places, fading out as the detailed map takes over
const VIS: any = ['interpolate', ['linear'], ['coalesce', ['feature-state', 'n'], 0], 0, 0, 1, 0.55, 6, 0.95]

let visits: Visit[] = []
let map: ML.Map
let fog: ReturnType<typeof createFog>
let year: string | null = null
let cleanup: (() => void) | null = null
let opener: Element | null = null
let counts = new Map<string, number>()
let fogTok = 0
let labelPx = 11 // current label font size (px), also used to estimate label boxes
let ready = false // the map style (its world file is a download) has finished loading: style changes before that throw
let selected: string | null = null

// ---------- theme (dark / light, switchable at runtime) ----------
let theme: 'dark' | 'light' = ls.get('theme') === 'light' || (ls.get('theme') !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark'
let pal: Pal = theme === 'light' ? LIGHT : DARK
function paintTheme() {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', pal.bg)
}
paintTheme()

function setTheme(next: 'dark' | 'light') {
  theme = next; pal = next === 'light' ? LIGHT : DARK
  ls.set('theme', next); paintTheme()
  if (ready) applyPalette()
  syncToggles()
}

/** Pushes the current palette into every themed layer, the fog and the detail map. Also runs once when the map has loaded. */
function applyPalette() {
  const p = (id: string, k: string, v: any) => map.setPaintProperty(id, k as any, v)
  p('bg', 'background-color', pal.bg); p('land', 'fill-color', pal.land); p('seen', 'fill-color', pal.acc); p('line', 'line-color', pal.bg)
  p('routes', 'line-color', pal.routes); p('pins-halo', 'circle-color', pal.acc); p('pins', 'circle-stroke-color', pal.acc)
  for (const id of clusterImgs) map.removeImage(id) // redrawn on demand with the new palette
  clusterImgs.clear()
  p('hov-fill', 'fill-color', pal.acc); p('hov-line', 'line-color', pal.acc);
  for (const id of ['sel-fill', 'sel-glow', 'sel-line']) p(id, id === 'sel-fill' ? 'fill-color' : 'line-color', pal.acc)
  fog.setColors({ veil: pal.fog, grain: pal.mist, rim: pal.acc })
  recolor(map, pal, uiLang, online())
}

// ---------- lock ----------
async function boot() {
  mapLib().catch(() => {}) // start fetching the map chunk now
  const fresh = !(await vault.exists())
  app.innerHTML = `<form class="lock"><h1>Travelog</h1><p>${t(fresh ? 'pass_new' : 'pass_enter')}</p>
    <input type="password" id="pw" placeholder="${t('passphrase')}" autocomplete="${fresh ? 'new-password' : 'current-password'}" minlength="${fresh ? 8 : 1}" required autofocus>
    <button class="pri wide">${t(fresh ? 'create' : 'unlock')}</button><p class="err" id="err" role="alert"></p></form>`
  $<HTMLFormElement>('.lock').onsubmit = async (e) => {
    e.preventDefault()
    const pw = $<HTMLInputElement>('#pw').value
    $('#err').textContent = t('unlocking')
    let skipped = 0
    try {
      if (fresh) await vault.create(pw)
      else { const r = await vault.unlock(pw); visits = r.visits; skipped = r.skipped }
    } catch (x) { $('#err').textContent = (x as Error).message === 'Wrong passphrase' ? t('wrong') : (x as Error).message; return }
    navigator.storage?.persist?.() // ask the browser not to evict the vault under storage pressure
    await startSafe()
    if (skipped) toast(t('a_skipped', { n: skipped }))
  }
}

/** The map code is a separate download; if it fails (weak connection) the user gets a retry, not a half-empty screen. */
async function startSafe() {
  try { await start() } catch {
    app.innerHTML = `<div class="lock"><h1>Travelog</h1><p class="err" role="alert">${t('a_mapfail')}</p><button class="pri wide" id="rt">${t('retry')}</button></div>`
    $('#rt').onclick = startSafe
  }
}

// ---------- map shell ----------
async function start() {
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
  maplibregl = await mapLib()
  maplibregl.setWorkerUrl(workerUrl)
  prepareCountries()
  const nul: any = ['==', ['get', 'name'], '']
  // Offline vector basemap from bundled data: zero tile requests, nothing leaks.
  map = new maplibregl.Map({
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
        { id: 'bg', type: 'background', paint: { 'background-color': pal.bg } },
        { id: 'land', type: 'fill', source: 'c', paint: { 'fill-color': pal.land } },
        { id: 'seen', type: 'fill', source: 'c', paint: { 'fill-color': pal.acc, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, VIS, 7, ['*', VIS, 0.12]] } },
        { id: 'line', type: 'line', source: 'c', paint: { 'line-color': pal.bg, 'line-width': 0.6 } },
        { id: 'hov-fill', type: 'fill', source: 'c', filter: nul, paint: { 'fill-color': pal.acc, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.2, HOVER_MAX_ZOOM, 0] } },
        { id: 'hov-line', type: 'line', source: 'c', filter: nul, paint: { 'line-color': pal.acc, 'line-width': 1.6, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.9, HOVER_MAX_ZOOM, 0] } },
        { id: 'sel-fill', type: 'fill', source: 'c', filter: nul, paint: { 'fill-color': pal.acc, 'fill-opacity': 0.2 } },
        { id: 'sel-glow', type: 'line', source: 'c', filter: nul, paint: { 'line-color': pal.acc, 'line-width': 9, 'line-blur': 7, 'line-opacity': 0.55 } },
        { id: 'sel-line', type: 'line', source: 'c', filter: nul, paint: { 'line-color': pal.acc, 'line-width': 2.2 } },
        { id: 'routes', type: 'line', source: 'r', paint: { 'line-color': pal.routes, 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [2, 2] } },
        { id: 'clusters', type: 'symbol', source: 'v', filter: ['has', 'point_count'], layout: { 'icon-image': ['concat', 'cl-', ['to-string', ['get', 'point_count']]], 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
        { id: 'pins-halo', type: 'circle', source: 'v', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 9, 8, 14, 14, 18], 'circle-color': pal.acc, 'circle-opacity': 0.3, 'circle-blur': 0.6 } },
        { id: 'pins', type: 'circle', source: 'v', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 4.5, 8, 6.5, 14, 9], 'circle-color': '#fff', 'circle-stroke-color': pal.acc, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 1, 2.5, 14, 4] } },
      ],
    },
  })
  map.touchZoomRotate.disableRotation()
  // cluster badges are drawn on demand as images (count inside), so no map fonts / network are needed
  map.on('styleimagemissing', (e) => {
    if (!e.id.startsWith('cl-')) return
    map.addImage(e.id, clusterImage(Number(e.id.slice(3))), { pixelRatio: 2 })
    clusterImgs.add(e.id)
  })
  fog = createFog(map, app, { veil: pal.fog, grain: pal.mist, rim: pal.acc }, revealLabels)
  fog.setOn(fogOn())
  let lfLast = 0
  const lf = () => { // label size in 0.5px steps: no per-frame text reflow while zooming
    const v = Math.round(Math.min(15, 8 + map.getZoom() * 1.7) * 2) / 2
    if (v !== lfLast) { lfLast = v; labelPx = v; app.style.setProperty('--lf', `${v}px`) }
  }
  map.on('zoom', lf); lf()

  // while the map moves, glass panels drop their blur: backdrop blur over a live WebGL canvas is the usual 60 fps killer
  // the state is held until the map has been calm for a moment, so a stream of wheel ticks doesn't toggle it back and forth (that was the flicker)
  let calmT = 0, labT = 0
  map.on('movestart', () => { clearTimeout(calmT); if (!app.classList.contains('moving')) app.classList.add('moving') })
  map.on('moveend', () => {
    clearTimeout(calmT); calmT = window.setTimeout(() => app.classList.remove('moving'), 280)
    clearTimeout(labT); labT = window.setTimeout(syncLabels, 140)
  })

  // taps vs drags: a press that moved, or lasted long, is a pan, never a selection
  let down = { x: 0, y: 0, t: 0 }
  map.getCanvas().addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }), { passive: true })
  map.on('click', (e) => {
    const o = e.originalEvent as MouseEvent
    if (Math.hypot(o.clientX - down.x, o.clientY - down.y) > 8 || performance.now() - down.t > 450) return
    const cl = map.queryRenderedFeatures(e.point, { layers: ['clusters'] })[0]
    if (cl) {
      const src = map.getSource('v') as ML.GeoJSONSource
      return void src.getClusterExpansionZoom(cl.properties!.cluster_id).then((zoom) => map.easeTo({ center: (cl.geometry as any).coordinates, zoom: zoom + 0.5, duration: calm ? 0 : 500 }))
    }
    const pin = map.queryRenderedFeatures(e.point, { layers: ['pins'] })[0]
    const v = pin && visits.find((x) => x.id === pin.properties!.id)
    if (v) return place(v)
    const spotF = spotAt(e.point)
    if (spotF) return spot(spotF)
    hide() // empty land or sea: only dismisses; countries open from their name label
  })
  for (const id of TAP) { // pointer cursor over things you can tap
    map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''))
  }
  let idleT = 0
  map.on('idle', () => { clearTimeout(idleT); idleT = window.setTimeout(syncLabels, 100) }) // clusters settle after data changes
  map.on('load', () => { ready = true; applyPalette(); setSel(selected); refresh(); syncDetail() })
  map.on('zoomend', syncDetail)

  // chunked detail loading is MapLibre's tile streaming; this just tells the user while tiles are still arriving
  let loadT = 0
  map.on('dataloading', (e: any) => { if (e.sourceId === 'om' && !loadT) loadT = window.setTimeout(() => { $('#load').hidden = false }, 350) })
  map.on('idle', () => { clearTimeout(loadT); loadT = 0; $('#load').hidden = true })

  // desktop: the country under the cursor lights up, always with its name; only while zoomed out, never while panning
  let hovRaf = 0
  const clearHover = () => { $('#hov').hidden = true; if (ready) setHover('') }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || hovRaf) return
    hovRaf = requestAnimationFrame(() => {
      hovRaf = 0
      if (!ready) return
      if ((e.target as Element).closest?.('.glass,.fab') || map.isMoving() || map.getZoom() >= HOVER_MAX_ZOOM) return clearHover()
      const r = map.getContainer().getBoundingClientRect()
      const land = map.queryRenderedFeatures([e.clientX - r.left, e.clientY - r.top], { layers: ['land'] })[0]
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
  $('#add').onclick = () => edit(blank(map.getCenter()), true)
  const popOpen = (o: boolean) => { $('#pop').hidden = !o; $('#menu').setAttribute('aria-expanded', String(o)) }
  $('#menu').onclick = () => { renderMenu(); popOpen(!!$('#pop').hidden) }
  $('#tg-fog').onclick = () => { const on = ls.get('fog') === '0'; ls.set('fog', on ? '1' : '0'); fog.setOn(on); syncLabels(); syncToggles() }
  $('#tg-theme').onclick = () => setTheme(theme === 'dark' ? 'light' : 'dark')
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

const today = () => new Date().toLocaleDateString('sv') // local YYYY-MM-DD (toISOString is UTC: a day off in the evening or morning)
const blank = (p: { lng: number; lat: number }, c = ''): Visit => ({ id: crypto.randomUUID(), lat: p.lat, lng: p.lng, country: c, city: '', date: today(), note: '', trip: '', photos: [] })
const shown = () => (year ? visits.filter((v) => v.date.startsWith(year!)) : visits)
const byDate = (a: Visit, b: Visit) => a.date.localeCompare(b.date)

const pins = () => ({
  type: 'FeatureCollection' as const,
  features: shown().map((v) => ({ type: 'Feature' as const, properties: { id: v.id }, geometry: { type: 'Point' as const, coordinates: [v.lng, v.lat] } })),
})
/** Places that share a trip are joined in date order. */
const routes = () => ({
  type: 'FeatureCollection' as const,
  features: tripLines(shown()).map((a) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: a.map((v) => [v.lng, v.lat]) } })),
})

function refresh() {
  if (!ready) return // style still loading; the load event refreshes
  ;(map.getSource('v') as ML.GeoJSONSource).setData(pins() as any)
  ;(map.getSource('r') as ML.GeoJSONSource).setData(routes() as any)
  map.removeFeatureState({ source: 'c' })
  counts = new Map()
  for (const v of shown()) if (v.country) counts.set(v.country, (counts.get(v.country) ?? 0) + 1)
  for (const [id, c] of counts) map.setFeatureState({ source: 'c', id }, { n: c })
  syncLabels()
  fog.setPlaces(visits.map((v) => [v.lng, v.lat]))
  const my = ++fogTok // only the visited countries' outlines are fetched, and only a still-current answer is used
  visitedPieces([...new Set(visits.map((v) => v.country))].filter((n) => byName.has(n)))
    .then((p) => { if (my === fogTok) fog.setVisited(p) }).catch(() => {})
  renderHud()
  const o = onThisDay(visits)[0]
  $('#otd').hidden = !o
  if (o) { $('#otd').textContent = `${t('otd')} · ${o.city}, ${o.date.slice(0, 4)}`; $('#otd').onclick = () => place(o) }
  const due = visits.length > 0 && Date.now() - Number(ls.get('lastExport') ?? 0) > 30 * 864e5
  const mb = $('#menu')
  mb.classList.toggle('needs-backup', due) // the middle dot of the menu icon turns amber
  mb.setAttribute('aria-label', due ? `${t('menu')}: ${t('due')}` : t('menu'))
}

function renderHud() {
  const r = report(visits)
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
  $('#tg-theme').innerHTML = ic(theme === 'dark' ? 'sun' : 'moon')
  $('#tg-theme').setAttribute('aria-pressed', String(theme === 'light'))
}

// ---------- country labels: native name big, familiar name small; the label is the way into a country ----------
interface C { name: string; meta: Meta; center: [number, number]; span: number; nm: CName }
let countries: C[] = []
const byName = new Map<string, C>()
const clusterImgs = new Set<string>()
/** Badge for a group of places: soft glow, accent disc, white rim, the count. Bigger groups get bigger badges. */
function clusterImage(n: number) {
  const r = 15 + Math.min(11, Math.log2(n + 1) * 3), pad = 9, size = Math.ceil((r + pad) * 2), k = 2
  const c = document.createElement('canvas'); c.width = c.height = size * k
  const x = c.getContext('2d')!
  x.scale(k, k)
  const mid = size / 2
  const g = x.createRadialGradient(mid, mid, r * 0.6, mid, mid, r + pad)
  g.addColorStop(0, `${pal.acc}66`); g.addColorStop(1, `${pal.acc}00`)
  x.fillStyle = g; x.beginPath(); x.arc(mid, mid, r + pad, 0, 7); x.fill()
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6; x.shadowOffsetY = 2
  x.fillStyle = pal.acc; x.beginPath(); x.arc(mid, mid, r, 0, 7); x.fill()
  x.shadowColor = 'transparent'
  x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,.92)'; x.stroke()
  x.fillStyle = pal.dark ? '#1a1100' : '#fff'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.font = `800 ${n > 99 ? 13 : 16}px "Inter Variable",system-ui,sans-serif`
  x.fillText(n > 99 ? '99+' : String(n), mid, mid + 0.5)
  return x.getImageData(0, 0, size * k, size * k)
}
const fogOn = () => ls.get('fog') !== '0'
/** Called by the fog every frame: a hidden country name fades in while the pointer's clearing is over it. */
let revealIdle = true
function revealLabels(x: number, y: number, r: number) {
  if (r < 2 && revealIdle) return // nothing is revealed and nothing was: no work per frame
  revealIdle = r < 2
  for (const [name, e] of marks) {
    if (!e.el.classList.contains('fogged')) { e.el.style.opacity = ''; continue }
    const q = map.project(byName.get(name)!.center)
    e.el.style.opacity = r < 2 ? '' : String(Math.max(0, Math.min(1, (r * 0.95 - Math.hypot(q.x - x, q.y - y)) / (r * 0.4))))
  }
}
const marks = new Map<string, { m: ML.Marker; el: HTMLElement; t: number }>()

const isoName = new Map<string, string>() // ISO2 -> the map's name for that country
function prepareCountries() {
  countries = META.map((x) => ({ name: x.n, meta: x, center: x.c, span: x.s, nm: countryName(x.id ?? undefined, x.n, ui) }))
  countries.forEach((c) => { byName.set(c.name, c); if (c.meta.iso) isoName.set(c.meta.iso, c.name) })
}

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
  return { m: new maplibregl.Marker({ element: el }).setLngLat(c.center).addTo(map), el, t: 0 }
}

/** Rough size of a label in px (native name, plus the small familiar name under it). */
function labelSize(c: C) {
  const fs = labelPx, nm = c.nm
  const same = norm(nm.std) === norm(nm.native)
  const w = Math.max(nm.native.length * fs * (nm.spaced ? 0.98 : 0.62), same ? 0 : nm.std.length * fs * 0.37) + 4
  return { w, h: fs * 1.25 + (same ? 0 : fs * 0.8 + 2) }
}

/** Labels only for countries big enough to read. Bigger (and visited) ones are placed first; a label that would be cut off
 *  by the screen edge or would overlap one already placed is left out until there is room (zoom in). */
function syncLabels() {
  const z = map.getZoom(), bb = map.getBounds(), pxPerDeg = (512 * 2 ** z) / 360
  const box = map.getContainer(), W = box.clientWidth, H = box.clientHeight
  const want = new Set<string>()
  // a label hiding under a cluster badge is just noise: skip it until the cluster splits
  const badges = map.getLayer('clusters') ? map.queryRenderedFeatures({ layers: ['clusters'] }).map((f) => map.project((f.geometry as GeoJSON.Point).coordinates as [number, number])) : []
  const weight = (c: C) => (counts.has(c.name) ? 1e4 : 0) + c.span
  const placed: [number, number, number, number][] = []
  const cand = countries.filter((c) => c.span * pxPerDeg >= (counts.has(c.name) ? 45 : 110) && bb.contains(c.center)).sort((a, b) => weight(b) - weight(a))
  for (const c of cand) {
    const v = counts.has(c.name)
    const q = map.project(c.center)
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

// ---------- hover highlight (countries only) ----------
let hovCountry = ''
function setHover(country: string) {
  if (country === hovCountry) return
  hovCountry = country
  const f: any = ['==', ['get', 'name'], country]
  map.setFilter('hov-fill', f); map.setFilter('hov-line', f)
}

/** The town or landmark nearest to a screen point (within ~16 px), if the detailed map is showing any. */
function spotAt(p: { x: number; y: number }) {
  const layers = TAP.filter((id) => map.getLayer(id))
  if (!layers.length) return undefined
  return map.queryRenderedFeatures([[p.x - 16, p.y - 16], [p.x + 16, p.y + 16]], { layers })
    .filter((f) => f.properties?.name)
    .map((f) => { const q = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]); return { f, d: Math.hypot(q.x - p.x, q.y - p.y) } })
    .sort((a, b) => a.d - b.d)[0]?.f
}

function setSel(name: string | null) {
  selected = name
  if (!ready) return // applied on load
  const f: any = ['==', ['get', 'name'], name ?? '']
  for (const id of ['sel-fill', 'sel-glow', 'sel-line']) map.setFilter(id, f)
}

/** Highlight the country, fly so that all of it fits above the card, and only then slide the card in. */
function focusCountry(name: string) {
  const c = byName.get(name)
  if (!c) return
  closeSheet()
  setSel(name)
  let done = false
  const open = () => { if (!done) { done = true; country(name) } }
  map.fitBounds(c.meta.b, { padding: { top: 120, bottom: Math.round(innerHeight * 0.47), left: 28, right: 28 }, maxZoom: 6.5, duration: calm ? 0 : 1000, essential: true })
  map.once('moveend', open)
  setTimeout(open, calm ? 30 : 1400) // already framed: no move, no moveend
}

// ---------- photos (separate encrypted blobs, decrypted on demand) ----------
/** Full photo: only for postcards. Lists use thumbnails. */
const photoSrc = (id: string) => vault.getPhoto(id)
const thumbs = new Map<string, string>()
async function thumbSrc(id: string): Promise<string | undefined> {
  let s = thumbs.get(id)
  if (s) return s
  s = await vault.getThumb(id)
  if (!s) { // photo from before thumbnails existed (or restored from a backup): make one once
    const full = await vault.getPhoto(id)
    if (!full) return
    const img = new Image(); img.src = full; await img.decode()
    s = scaled(img, img.width, img.height, 360, 0.75)
    void vault.saveThumb(id, s)
  }
  thumbs.set(id, s)
  return s
}
const hydrate = (root: ParentNode) => root.querySelectorAll<HTMLImageElement>('img[data-p]').forEach(async (im) => { const s = await thumbSrc(im.dataset.p!); if (s && !im.dataset.full) im.src = s })

/** Landmark / city photos from Wikipedia for the place name you opened (smaller on a metered connection; see net.ts). */
function wikiHydrate(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-q]').forEach(async (el) => {
    const w = await wikiPhoto(el.dataset.q!)
    if (!w || !el.isConnected) return
    el.style.setProperty('--ph', `url("${w.src.replace(/"/g, '%22')}")`); el.classList.add('ph')
    el.insertAdjacentHTML('beforeend', `<a class="credit" href="${esc(w.page)}" target="_blank" rel="noopener noreferrer">${esc(w.credit)}</a>`)
  })
}

function scaled(src: CanvasImageSource, w: number, h: number, max: number, q: number): string {
  const k = Math.min(1, max / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
  const u = c.toDataURL('image/webp', q) // re-encode drops EXIF (GPS etc.); WebP is ~30% smaller than JPEG at the same look
  return u.startsWith('data:image/webp') ? u : c.toDataURL('image/jpeg', q) // browsers without a WebP encoder return PNG for it
}

/** A photo becomes a 1280 px copy to keep and a 360 px thumbnail for lists. */
async function shrink(f: File): Promise<{ full: string; thumb: string } | null> {
  try {
    const b = await createImageBitmap(f)
    const r = { full: scaled(b, b.width, b.height, 1280, 0.8), thumb: scaled(b, b.width, b.height, 360, 0.75) }
    b.close()
    return r
  } catch { toast(t('a_photo')); return null }
}

// ---------- sheet ----------
function sheet(html: string, label = ''): HTMLElement {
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
function runCleanup() { cleanup?.(); cleanup = null }
function closeSheet() {
  runCleanup()
  const s = $('#sheet')
  if (!s.classList.contains('open')) return
  s.classList.remove('open'); s.setAttribute('inert', ''); app.classList.remove('sheet-open')
  if (opener instanceof HTMLElement && document.contains(opener)) opener.focus({ preventScroll: true })
  opener = null
}
function hide() {
  closeSheet()
  setSel(null)
  map.easeTo({ padding: { bottom: 0 }, duration: calm ? 0 : 300 })
  if (year) { year = null; refresh() }
}
const lift = (c?: [number, number], zoom?: number) => map.easeTo({ ...(c && { center: c }), ...(zoom && { zoom: Math.max(map.getZoom(), zoom) }), padding: { bottom: Math.round(innerHeight * 0.34) }, duration: calm ? 0 : 450 })

/** Flag of a country by its map name (an SVG that ships with the app: works offline, same look on every platform). */
const flagOf = (country: string) => byName.get(country)?.meta.iso ?? null
const flag = (iso: string | null, cls = 'flag') => (iso ? `<img class="${cls}" src="${esc(flagUrl(iso))}" alt="" loading="lazy">` : '')
// a flag that did not load (offline) just disappears instead of showing a broken-image icon
addEventListener('error', (e) => { const i = e.target; if (i instanceof HTMLImageElement && i.classList.contains('flag')) i.style.visibility = 'hidden' }, true)
interface HeroOpts { title: string; sub: string; q: string; cap?: boolean; std?: string; lang?: string; family?: string; spaced?: boolean }
/** Card header: the country's own gradient, its flag, and (when allowed) a real photo fading in. */
const hero = (c: string, o: HeroOpts) => {
  const l = landmark(c)
  const st = `${o.family && !o.family.startsWith('"Inter Variable"') ? `font-family:${o.family};` : ''}${o.spaced === false ? 'letter-spacing:0;' : ''}`
  return `<header class="hero art" data-q="${esc(o.q)}" style="--h:${l.hue}">${flag(flagOf(c))}<div class="ht"><h2${o.lang ? ` lang="${o.lang}"` : ''} style="${esc(st)}">${esc(o.title)}</h2>${o.std ? `<p class="std">${esc(o.std)}</p>` : ''}<p>${esc(o.sub)}</p></div></header>`
}
const tile = (v: Visit) => {
  const l = landmark(v.country)
  return `<button class="tile" data-id="${esc(v.id)}"><div class="ti art" style="--h:${l.hue}">${v.photos[0] ? `<img data-p="${esc(v.photos[0])}" alt="">` : ''}${flag(flagOf(v.country), 'flag sm')}</div><b>${esc(v.city)}</b><span>${esc([v.date.slice(0, 4), v.country].filter(Boolean).join(' · '))}</span></button>`
}
const tiles = (vs: Visit[]) => `<div class="slider tl"><div class="slides" tabindex="0" aria-label="${t('places')}">${vs.map(tile).join('')}</div></div>`
const bindTiles = (s: HTMLElement) => {
  const sl = s.querySelector<HTMLElement>('.slider.tl')
  if (sl && sl.querySelectorAll('.tile').length > 1) { const stop = slider(sl); const prev = cleanup; cleanup = () => { stop(); prev?.() } }
  hydrate(s) // tiles only show your own thumbnails or the landmark drawing: no outside lookups for places you did not open
  s.querySelectorAll<HTMLButtonElement>('.tile').forEach((b) => (b.onclick = () => place(visits.find((v) => v.id === b.dataset.id)!)))
}

// ---------- views ----------
function statsView() {
  setSel(null); year = null; refresh()
  const r = report(visits)
  const ys = Object.keys(r.byYear).sort().reverse()
  const top = topCountries(visits)
  const m = (cls: string, icon: string, n: string | number, l: string) => `<div class="mt ${cls}"><span class="mi">${ic(icon, 16)}</span><b>${n}</b><span>${l}</span></div>`
  const s = sheet(`<div class="sx-map"><canvas width="1100" height="550" aria-hidden="true"></canvas>
      <div class="sx-cap"><b>${r.countries}</b><span>/ ${WORLD_COUNTRIES} ${tn('country', WORLD_COUNTRIES)}</span><em>${r.pct}% ${t('explored')}</em></div></div>
    ${visits.length ? `<div class="mts">${m('a', 'pin', visits.length, t('places'))}${m('b', 'globe', r.cities, t('cities'))}${m('c', 'trip', r.km.toLocaleString('en'), t('distance'))}</div>
      <p class="sx-laps">${r.laps} ${t('laps')}</p>` : `<p class="sub">${t('hint')}</p>`}
    ${ys.length ? `<h3>${t('years')}</h3><div class="yrs"><button class="yr on">${t('all')}</button>${ys.map((y) => `<button class="yr" data-y="${y}">${y}</button>`).join('')}</div>` : ''}
    ${top.length ? `<h3>${t('top')}</h3><div class="fl">${top.map(([c, n]) => `<button class="fc" data-c="${esc(c)}">${flag(flagOf(c), 'flag md')}<b>${esc(c)}</b><span>${n} ${tn('place', n)}</span></button>`).join('')}</div>` : ''}
    ${visits.length ? `<button class="ghost wide sx-share" id="sh">${ic('share', 18)}${t('share')}</button>` : ''}`, t('stats'))
  s.querySelectorAll<HTMLButtonElement>('[data-y]').forEach((b) => (b.onclick = () => yearView(b.dataset.y!)))
  s.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => (b.onclick = () => focusCountry(b.dataset.c!)))
  if (visits.length) $('#sh').onclick = () => shareStats(null)
  // the little world map: drawn from the same outlines as the big one, once they are here
  const cv = s.querySelector<HTMLCanvasElement>('.sx-map canvas')!
  void fullWorld().then((w) => {
    if (!cv.isConnected) return
    miniMap(cv, { feats: w.features, names: w.features.map((f) => f.properties.name), visited: new Set(visits.map((v) => v.country)), pins: visits.map((v) => [v.lng, v.lat] as [number, number]) })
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
  year = y; refresh()
  const vs = shown().sort(byDate)
  const r = report(vs)
  const s = sheet(`<h2>${y}</h2><p class="sub">${r.countries} ${tn('country', r.countries)} · ${vs.length} ${tn('place', vs.length)} · ${r.km.toLocaleString('en')} ${t('distance')}</p>
    ${tiles(vs)}
    <div class="row"><button class="ghost" id="sh">${ic('share', 18)}${t('share')}</button><i></i><button class="ghost" id="all">${t('all_years')}</button></div>`, y)
  bindTiles(s)
  $('#sh').onclick = () => shareStats(y)
  $('#all').onclick = statsView
  const b = new maplibregl.LngLatBounds()
  vs.forEach((v) => b.extend([v.lng, v.lat]))
  if (vs.length) map.fitBounds(b, { padding: { top: 90, left: 40, right: 40, bottom: Math.round(innerHeight * 0.45) }, maxZoom: 5, duration: calm ? 0 : 700 })
}

async function shareStats(y: string | null) {
  const vs = y ? visits.filter((v) => v.date.startsWith(y)) : visits
  const r = report(vs)
  const world = await fullWorld()
  const blob = await statsCard({
    title: y ?? 'Travelog', sub: `${r.countries}/${WORLD_COUNTRIES} ${tn('country', r.countries)}`, pct: r.pct, pins: vs.map((v) => [v.lng, v.lat] as [number, number]), countries: r.countries, places: vs.length, km: r.km,
    feats: world.features, visited: new Set(vs.map((v) => v.country)), names: world.features.map((f) => f.properties.name), labels: [tn('country', r.countries), tn('place', vs.length), 'km'],
  })
  await saveFile(blob, `travelog-${y ?? 'all'}.${fileExt(blob)}`)
}

function country(name: string) {
  const c = byName.get(name)
  const vs = visits.filter((v) => v.country === name).sort((a, b) => b.date.localeCompare(a.date))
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
function spot(f: ML.MapGeoJSONFeature) {
  setSel(null)
  const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates
  const name = String(f.properties!.name)
  const ctry = String(map.queryRenderedFeatures(map.project([lng, lat]), { layers: ['land'] })[0]?.properties?.name ?? '')
  const isSight = String(f.layer.id).startsWith('om-sight')
  const kind = isSight ? t('lm') : t('k_' + String(f.properties!.class))
  const s = sheet(`${hero(ctry, { title: name, sub: [kind, ctry].filter(Boolean).join(' · '), q: `${name} ${ctry}`, cap: false })}
    <ul class="facts">${factRow(isSight ? 'photo' : 'pin', kind, ctry)}${factRow('globe', coords(lat, lng))}</ul>
    <button class="pri wide" id="np">${ic('plus', 18)}${t('add_here')}</button>`, name)
  wikiHydrate(s)
  lift([lng, lat])
  $('#np').onclick = () => edit({ ...blank({ lng, lat }, ctry), city: name }, true)
}

/** Dots (hidden for long lists, where the counter is enough) and a counter, for a slider made of `n` slides. */
const sliderUi = (n: number) =>
  n < 2 ? '' : (n > 8 ? `<span class="ct">1/${n}</span>` : `<div class="dots">${'<i></i>'.repeat(n)}</div>`)

/** One row of facts in a place card: an icon, the main text and a quiet second line. */
const factRow = (icon: string, main: string, sub = '') => `<li><span class="fi">${ic(icon, 18)}</span><span class="ft2"><b>${esc(main)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></li>`
const longDate = (d: string) => { const x = new Date(d + 'T00:00:00'); return isNaN(+x) ? d : x.toLocaleDateString(ui, { day: 'numeric', month: 'long', year: 'numeric' }) }
const coords = (lat: number, lng: number) => `${Math.abs(lat).toFixed(3)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lng).toFixed(3)}° ${lng < 0 ? 'W' : 'E'}`

function place(v: Visit) {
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
  $('#a-map').onclick = () => map.easeTo({ center: [v.lng, v.lat], zoom: Math.max(map.getZoom(), 12), duration: calm ? 0 : 700 })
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
  const prevCleanup = cleanup
  cleanup = () => { alive = false; urls.forEach((u) => URL.revokeObjectURL(u)); stops.forEach((f) => f()); prevCleanup?.() }
}

/** Swipe slider on native scroll-snap. `.ct` (counter) and `.dots` follow the scroll; `full` loads the sharp copy of a photo when it comes into view;
 *  `auto` fits the height to the visible page. Returns a function that stops the observers. */
function slider(el: HTMLElement, o: { full?: boolean; auto?: boolean; on?: (i: number) => void } = {}): () => void {
  const sl = el.querySelector<HTMLElement>('.slides')!, ct = el.querySelector('.ct'), dots = [...el.querySelectorAll('.dots i')]
  const n = sl.children.length
  // distance between two slides (a full width, or less where the next card peeks in)
  const step = () => (sl.children[1] ? (sl.children[1] as HTMLElement).offsetLeft - (sl.children[0] as HTMLElement).offsetLeft : sl.clientWidth) || 1
  let io: IntersectionObserver | undefined
  if (o.full) {
    const seen = new Set<string>()
    io = new IntersectionObserver((es) => es.forEach(async (e) => {
      const im = e.target as HTMLImageElement
      if (!e.isIntersecting || seen.has(im.dataset.p!)) return
      seen.add(im.dataset.p!)
      const f = await photoSrc(im.dataset.p!)
      if (f && im.isConnected) { im.dataset.full = '1'; im.src = f }
    }), { root: sl, threshold: 0.6 })
    sl.querySelectorAll('img').forEach((i) => io!.observe(i))
  }
  const sync = () => {
    const i = Math.max(0, Math.min(n - 1, Math.round(sl.scrollLeft / step())))
    if (ct) ct.textContent = `${i + 1}/${n}`
    dots.forEach((d, k) => d.classList.toggle('on', k === i))
    el.querySelector<HTMLButtonElement>('.prev')?.toggleAttribute('disabled', i === 0)
    el.querySelector<HTMLButtonElement>('.next')?.toggleAttribute('disabled', i === n - 1 || sl.scrollLeft + sl.clientWidth >= sl.scrollWidth - 2)
    if (o.auto) sl.style.height = (sl.children[i] as HTMLElement).offsetHeight + 'px'
    o.on?.(i)
  }
  sl.addEventListener('scroll', sync, { passive: true })
  // mouse users: arrow buttons and drag (a mouse cannot swipe, and a vertical wheel does not scroll sideways)
  const go = (d: number) => sl.scrollTo({ left: (Math.round(sl.scrollLeft / step()) + d) * step(), behavior: calm ? 'auto' : 'smooth' })
  if (n > 1) {
    el.insertAdjacentHTML('beforeend', `<button type="button" class="nav prev" aria-label="←">${ic('chevl', 18)}</button><button type="button" class="nav next" aria-label="→">${ic('chevr', 18)}</button>`)
    el.querySelector<HTMLElement>('.prev')!.onclick = () => go(-1)
    el.querySelector<HTMLElement>('.next')!.onclick = () => go(1)
  }
  dots.forEach((d, k) => ((d as HTMLElement).onclick = () => sl.scrollTo({ left: k * step(), behavior: calm ? 'auto' : 'smooth' })))
  let x0 = 0, s0 = 0, drag = false, moved = false
  sl.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) { x0 = e.clientX; s0 = sl.scrollLeft; drag = true; moved = false } })
  sl.addEventListener('pointermove', (e) => {
    if (!drag) return
    if (!moved && Math.abs(e.clientX - x0) > 5) { moved = true; sl.classList.add('drag'); sl.setPointerCapture(e.pointerId) }
    if (moved) sl.scrollLeft = s0 - (e.clientX - x0)
  })
  const end = () => { if (!drag) return; drag = false; if (moved) { sl.classList.remove('drag'); go(0) } }
  sl.addEventListener('pointerup', end); sl.addEventListener('pointercancel', end)
  sl.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }, true) // a drag must not open the tile it ended on
  sl.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') sl.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * step(), behavior: calm ? 'auto' : 'smooth' }) })
  sync()
  return () => io?.disconnect()
}

// ---------- editor ----------
function edit(v: Visit, isNew: boolean) {
  setSel(null)
  let { lat, lng } = v
  let photos = [...v.photos]
  const added: string[] = []
  const s = sheet(`<form class="f" autocomplete="off"><h2 class="ft">${t(isNew ? 'new_place' : 'edit_place')}</h2>
    <div class="group">
      <label class="fld">${ic('pin')}<input name="city" placeholder="${t('city')}" value="${esc(v.city)}" required role="combobox" aria-expanded="false"><ul class="sug" role="listbox" hidden></ul></label>
      <label class="fld">${ic('globe')}<input name="country" placeholder="${t('country_f')}" value="${esc(v.country)}"><ul class="sug" role="listbox" hidden></ul></label>
      <label class="fld">${ic('cal')}<input name="date" type="date" required value="${esc(v.date)}" aria-label="${t('date')}"></label>
      <label class="fld">${ic('trip')}<input name="trip" placeholder="${t('trip')}" value="${esc(v.trip ?? '')}"><ul class="sug" role="listbox" hidden></ul></label>
    </div>
    <textarea name="note" rows="3" placeholder="${t('memory')}">${esc(v.note)}</textarea>
    <div class="strip"><label class="add" tabindex="0">${ic('photo', 22)}<span>${t('photos')}</span><input type="file" name="files" accept="image/*" multiple hidden></label><span class="thumbs"></span></div>
    <button class="pri wide">${t('save')}</button>${isNew ? '' : `<button type="button" class="link danger" id="dl">${ic('trash', 16)}${t('del')}</button>`}</form>`, t(isNew ? 'new_place' : 'edit_place'))
  const form = s.querySelector('form')!
  const f = (n: string) => form.elements.namedItem(n) as HTMLInputElement
  const th = s.querySelector<HTMLElement>('.thumbs')!
  cleanup = () => { if (added.length) vault.removePhotos(added) } // unsaved new photos must not linger encrypted on disk

  const draw = () => {
    th.innerHTML = photos.map((p, i) => `<button type="button" class="x" data-i="${i}" aria-label="${t('del')}"><img data-p="${esc(p)}" alt=""></button>`).join('')
    th.querySelectorAll<HTMLButtonElement>('.x').forEach((b) => (b.onclick = () => { photos.splice(+b.dataset.i!, 1); draw() }))
    hydrate(th)
  }
  draw()
  f('files').onchange = async () => {
    for (const file of Array.from(f('files').files ?? [])) {
      const p = await shrink(file)
      if (!p) continue
      const id = await vault.savePhoto(p.full, undefined, p.thumb)
      thumbs.set(id, p.thumb); photos.push(id); added.push(id)
    }
    f('files').value = ''; draw()
  }

  autocomplete(f('city'), async (q) => search(await loadCities(), q).map((r) => ({ label: r[0], sub: regionName(r[1]), value: r[0], data: r })), (o) => {
    const r = o.data as City
    f('country').value = isoName.get(r[1]) ?? regionName(r[1]); typedCountry = false
    lat = r[2]; lng = r[3] // the pin snaps to the chosen city
  })
  const names = countries.map((x) => x.name)
  let typedCountry = false // true once the user types in the field (a country filled by picking a city is trusted)
  f('country').addEventListener('input', () => { typedCountry = true; f('country').setCustomValidity('') })
  autocomplete(f('country'), (q) => rank(names, q).map((n) => ({ label: n, value: n })), () => { typedCountry = false })
  const trips = [...new Set(visits.map((x) => x.trip).filter(Boolean) as string[])]
  autocomplete(f('trip'), (q) => (q ? rank(trips, q) : trips.slice(0, 6)).map((n) => ({ label: n, value: n })), () => {}, 0)

  form.onsubmit = async (e) => {
    e.preventDefault()
    // a typed country must be one the map knows ("USA" would count as a second country and never be revealed)
    let country = f('country').value.trim()
    if (typedCountry && country && !names.includes(country)) {
      const hit = rank(names, country)
      if (hit.length === 1) country = hit[0]
      else { f('country').setCustomValidity(t('bad_country')); f('country').reportValidity(); return }
    }
    const nv: Visit = { ...v, lat, lng, city: f('city').value.trim(), country, date: f('date').value, trip: f('trip').value.trim(), note: (form.elements.namedItem('note') as HTMLTextAreaElement).value, photos, updated: Date.now() }
    await vault.save(nv)
    await vault.removePhotos([...v.photos, ...added].filter((p) => !photos.includes(p))) // photos dropped in this edit, including ones added and removed again before saving
    cleanup = null
    visits = [...visits.filter((x) => x.id !== nv.id), nv]
    refresh(); place(nv)
    // the passphrase cannot be recovered, so a backup is the only safety net: offer the first one once, early
    if (isNew && visits.length >= 3 && !ls.get('lastExport') && !ls.get('nudged')) {
      ls.set('nudged', '1')
      if (await confirmBox(t('c_backup', { n: visits.length, p: tn('place', visits.length) }), t('m_export'))) await doExport()
    }
  }
  if (!isNew) $('#dl').onclick = async () => {
    if (!(await confirmBox(t('c_delete'), t('del'), true))) return
    await vault.remove(v.id); await vault.removePhotos(v.photos)
    visits = visits.filter((x) => x.id !== v.id); refresh(); hide()
  }
  if (isNew) f('city').focus()
}

// ---------- settings menu (the things you rarely need) ----------
function renderMenu() {
  const due = visits.length > 0 && Date.now() - Number(ls.get('lastExport') ?? 0) > 30 * 864e5
  const item = (id: string, icon: string, label: string, extra = '', cls = '') => `<button id="${id}" class="${cls}">${ic(icon)}<span class="lb">${label}</span>${extra}</button>`
  $('#pop').innerHTML = item('ex', 'download', t('m_export'), due ? `<span class="due" title="${t('due')}" aria-label="${t('due')}">${ic('alert', 14)}</span>` : '') + item('im', 'upload', t('m_import')) + item('ky', 'key', t('m_pass')) +
    item('lk', 'lock', t('m_lock')) + item('ab', 'alert', t('m_about')) + (errlog.entries().length ? item('er', 'alert', t('m_errors')) : '') + item('wp', 'trash', t('m_erase'), '', 'danger')
  $('#ex').onclick = doExport
  $('#im').onclick = () => $('#imf').click()
  $('#ky').onclick = async () => {
    const p = await askPass({ title: t('p_new'), again: true, min: 8 })
    if (!p) return
    await vault.rekey(p); toast(t('a_changed'))
  }
  $('#lk').onclick = () => location.reload() // drops the in-memory key
  $('#ab').onclick = about
  if ($('#er')) $('#er').onclick = async () => {
    try { await navigator.clipboard.writeText(errlog.report(__VERSION__)); errlog.clearLog(); toast(t('a_copied')) } catch { toast(t('a_nocopy')) }
  }
  $('#wp').onclick = async () => { if (await confirmBox(t('c_erase'), t('m_erase'), true)) { await vault.wipe(); location.reload() } }
  $('#pop').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { $('#pop').hidden = true; $('#menu').setAttribute('aria-expanded', 'false') })) // the menu closes when you pick something
}

// Data and code credits the licences require (ODbL for OSM, CC BY for GeoNames, CC BY-SA for photos, which are credited on each photo).
const CREDITS: [string, string, string][] = [
  ['OpenStreetMap', '© OpenStreetMap contributors, ODbL', 'https://www.openstreetmap.org/copyright'],
  ['OpenMapTiles', '© OpenMapTiles, CC BY 4.0', 'https://www.openmaptiles.org/'],
  ['OpenFreeMap', 'Map tiles', 'https://openfreemap.org'],
  ['Natural Earth', 'Country outlines, public domain', 'https://www.naturalearthdata.com'],
  ['GeoNames', 'City list, CC BY 4.0', 'https://www.geonames.org'],
  ['Wikipedia / Wikimedia Commons', 'Place photos, credited on each photo', 'https://commons.wikimedia.org'],
  ['flagcdn.com', 'Flags', 'https://flagcdn.com'],
  ['MapLibre GL JS', 'BSD-3-Clause', 'https://maplibre.org'],
  ['hash-wasm', 'MIT', 'https://github.com/Daninet/hash-wasm'],
  ['idb-keyval', 'Apache-2.0', 'https://github.com/jakearchibald/idb-keyval'],
  ['Inter', 'SIL Open Font License 1.1', 'https://rsms.me/inter/'],
  ['Capacitor, Tauri', 'MIT', 'https://capacitorjs.com'],
]
function about() {
  const link = (h: string, x: string) => `<a href="${h}" target="_blank" rel="noopener noreferrer">${esc(x)}</a>`
  sheet(`<h2 class="pt">Travelog ${esc(__VERSION__)}</h2><p class="meta"><span>${t('about_priv')}</span></p>
    <h3>${t('credits')}</h3><ul class="facts">${CREDITS.map(([n, d, h]) => `<li><span class="ft2"><b>${link(h, n)}</b><small>${esc(d)}</small></span></li>`).join('')}</ul>`, t('m_about'))
}

async function doExport() {
  const pass = await askPass({ title: t('p_export'), again: true, min: 8 }) // a backup leaves the device: it needs a real passphrase too
  if (!pass) return
  try {
    const text = await vault.exportEnc(visits, pass)
    // read the whole backup back (places and every photo) before trusting it
    if ((await vault.checkExport(text, pass).catch(() => -1)) !== visits.length) return void toast(t('a_verify'))
    await saveFile(new Blob([text], { type: 'application/json' }), `travelog-${today()}.travelog`)
    ls.set('lastExport', String(Date.now())); refresh()
    toast(t('a_exported', { n: visits.length }))
  } catch { toast(t('a_exportfail')) }
}

async function doImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const pass = await askPass({ title: t('p_import') })
  if (!pass) return
  try {
    const incoming = await vault.importEnc(await file.text(), pass)
    const ids = new Set(incoming.map((v) => v.id))
    visits = [...visits.filter((v) => !ids.has(v.id)), ...incoming]
    refresh(); toast(t('a_imported', { n: incoming.length }))
  } catch { toast(t('a_badfile')) }
}

// ---------- detailed map ----------
// Automatic. The bundled map is fully offline; the detailed map (OpenFreeMap tiles) is added once you zoom in far enough, while the connection
// is up and not slow, and removed again when it drops (re-checked whenever the connection changes).
const online = () => !slow()
let detailOn = false
function syncDetail() {
  if (!ready) return
  if (online()) { if (!detailOn && map.getZoom() >= 4.8) { detailOn = true; showDetail(map, pal, uiLang) } }
  else if (detailOn) { detailOn = false; hideDetail(map, pal) }
  $('#attr').hidden = !detailOn // OSM data on screen must be credited (ODbL)
}
onNetChange(syncDetail)

boot()
