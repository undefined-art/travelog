import * as vault from './store'
import { load as loadCities, regionName, search, type City } from './cities'
import { autocomplete, esc, rank } from './dom'
import { confirmBox } from './dialog'
import { ic } from './icons'
import { t, tn } from './i18n'
import type { Visit } from './types'
import { countries, isoName } from './countries'
import { refresh, setSel } from './mapview'
import { doExport } from './menu'
import { hydrate, shrink, thumbs } from './photos'
import { hide, sheet } from './sheet'
import { $, S, ls } from './state'
import { place } from './views'

// Add / edit a place.
// ---------- editor ----------
export function edit(v: Visit, isNew: boolean) {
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
  S.cleanup = () => { if (added.length) vault.removePhotos(added) } // unsaved new photos must not linger encrypted on disk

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
  const trips = [...new Set(S.visits.map((x) => x.trip).filter(Boolean) as string[])]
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
    S.cleanup = null
    S.visits = [...S.visits.filter((x) => x.id !== nv.id), nv]
    refresh(); place(nv)
    // the passphrase cannot be recovered, so a backup is the only safety net: offer the first one once, early
    if (isNew && S.visits.length >= 3 && !ls.get('lastExport') && !ls.get('nudged')) {
      ls.set('nudged', '1')
      if (await confirmBox(t('c_backup', { n: S.visits.length, p: tn('place', S.visits.length) }), t('m_export'))) await doExport()
    }
  }
  if (!isNew) $('#dl').onclick = async () => {
    if (!(await confirmBox(t('c_delete'), t('del'), true))) return
    await vault.remove(v.id); await vault.removePhotos(v.photos)
    S.visits = S.visits.filter((x) => x.id !== v.id); refresh(); hide()
  }
  if (isNew) f('city').focus()
}
