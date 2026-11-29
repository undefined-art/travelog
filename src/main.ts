import './fonts.css'
import './map.css'
import './style.css'
import * as vault from './store'
import { toast } from './dialog'
import { t } from './i18n'
import * as errlog from './errlog'
import { start } from './mapview'
import { $, S, app, mapLib } from './state'

errlog.install()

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
      else { const r = await vault.unlock(pw); S.visits = r.visits; skipped = r.skipped }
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

boot()
