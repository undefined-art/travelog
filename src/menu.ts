import * as vault from './store'
import { esc } from './dom'
import { askPass, confirmBox, toast } from './dialog'
import { ic } from './icons'
import { t } from './i18n'
import { saveFile } from './share'
import * as errlog from './errlog'
import { refresh } from './mapview'
import { sheet } from './sheet'
import { $, S, ls, today } from './state'

// The settings menu (the things you rarely need), about & licences, backup export and import.
// ---------- settings menu (the things you rarely need) ----------
export function renderMenu() {
  const due = S.visits.length > 0 && Date.now() - Number(ls.get('lastExport') ?? 0) > 30 * 864e5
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

export async function doExport() {
  const pass = await askPass({ title: t('p_export'), again: true, min: 8 }) // a backup leaves the device: it needs a real passphrase too
  if (!pass) return
  try {
    const text = await vault.exportEnc(S.visits, pass)
    // read the whole backup back (places and every photo) before trusting it
    if ((await vault.checkExport(text, pass).catch(() => -1)) !== S.visits.length) return void toast(t('a_verify'))
    await saveFile(new Blob([text], { type: 'application/json' }), `travelog-${today()}.travelog`)
    ls.set('lastExport', String(Date.now())); refresh()
    toast(t('a_exported', { n: S.visits.length }))
  } catch { toast(t('a_exportfail')) }
}

export async function doImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const pass = await askPass({ title: t('p_import') })
  if (!pass) return
  try {
    const incoming = await vault.importEnc(await file.text(), pass)
    const ids = new Set(incoming.map((v) => v.id))
    S.visits = [...S.visits.filter((v) => !ids.has(v.id)), ...incoming]
    refresh(); toast(t('a_imported', { n: incoming.length }))
  } catch { toast(t('a_badfile')) }
}
