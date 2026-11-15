import { esc } from './dom'
import { t } from './i18n'

// In-app replacements for alert/confirm/prompt: webviews and embedded browsers do not support them
// (prompt() throws, confirm() returns false), and prompt() would also show a passphrase in clear text.
let box: HTMLElement | null = null

function open(html: string): HTMLElement {
  box?.remove()
  const w = document.createElement('div')
  w.id = 'dlg'
  w.innerHTML = `<div class="dlg-back"></div><form class="glass dlg-card" role="dialog" aria-modal="true">${html}</form>`
  document.body.append(w)
  document.getElementById('app')?.setAttribute('inert', '') // Tab must not reach the map controls behind the backdrop
  box = w
  return w
}
const close = () => { box?.remove(); box = null; document.getElementById('app')?.removeAttribute('inert') }

function wire(w: HTMLElement, done: (ok: boolean) => void, submit: () => void) {
  w.querySelector<HTMLElement>('.dlg-back')!.onclick = () => done(false)
  w.querySelector<HTMLElement>('[data-x]')!.onclick = () => done(false)
  w.querySelector('form')!.onsubmit = (e) => { e.preventDefault(); submit() }
  w.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false) } })
}

export function confirmBox(msg: string, okLabel: string, danger = false): Promise<boolean> {
  return new Promise((res) => {
    const w = open(`<p>${esc(msg)}</p><div class="row"><button type="button" class="ghost" data-x>${t('cancel')}</button><i></i><button class="pri${danger ? ' dng' : ''}" data-ok>${esc(okLabel)}</button></div>`)
    const done = (v: boolean) => { close(); res(v) }
    wire(w, done, () => done(true))
    w.querySelector<HTMLElement>('[data-ok]')!.focus()
  })
}

/** Masked passphrase prompt. `again` asks twice (a typo must not lock the vault or make a backup unreadable); `min` enforces a length. */
export function askPass(o: { title: string; again?: boolean; min?: number }): Promise<string | null> {
  return new Promise((res) => {
    const w = open(`<p>${esc(o.title)}</p>
      <input type="password" name="a" placeholder="${t('passphrase')}" autocomplete="${o.again ? 'new-password' : 'current-password'}" required>
      ${o.again ? `<input type="password" name="b" placeholder="${t('p_again')}" autocomplete="new-password" required>` : ''}
      <p class="err" role="alert"></p>
      <div class="row"><button type="button" class="ghost" data-x>${t('cancel')}</button><i></i><button class="pri">OK</button></div>`)
    const done = (v: string | null) => { close(); res(v) }
    const f = w.querySelector('form')!
    const val = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | null)?.value ?? ''
    wire(w, () => done(null), () => {
      const err = (m: string) => { w.querySelector('.err')!.textContent = m }
      if (o.min && val('a').length < o.min) return err(t('a_short'))
      if (o.again && val('a') !== val('b')) return err(t('a_mismatch'))
      done(val('a'))
    })
    ;(f.elements.namedItem('a') as HTMLInputElement).focus()
  })
}

let timer = 0
/** Short message at the bottom; stays longer for longer texts. */
export function toast(msg: string) {
  let el = document.getElementById('toast')
  if (!el) { el = Object.assign(document.createElement('div'), { id: 'toast', className: 'glass' }); el.setAttribute('role', 'status'); document.body.append(el) }
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(timer)
  timer = window.setTimeout(() => el!.classList.remove('show'), 3500 + msg.length * 40)
}
