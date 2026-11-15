import { norm } from './cities'

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Autocomplete dropdown for text inputs (cities, countries, trips).
export interface Opt { label: string; sub?: string; value: string; data?: unknown }
export function autocomplete(input: HTMLInputElement, source: (q: string) => Promise<Opt[]> | Opt[], onPick: (o: Opt) => void, minLen = 1) {
  const ul = input.parentElement!.querySelector<HTMLUListElement>('.sug')!
  let items: Opt[] = [], act = -1, tok = 0
  const close = () => { items = []; act = -1; ul.hidden = true; input.setAttribute('aria-expanded', 'false') }
  const paint = () => {
    ul.innerHTML = items.map((o, i) => `<li role="option" data-i="${i}" class="${i === act ? 'on' : ''}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</li>`).join('')
    ul.hidden = !items.length; input.setAttribute('aria-expanded', String(!!items.length))
  }
  const pick = (o: Opt) => { input.value = o.value; onPick(o); close() }
  const update = async () => {
    const my = ++tok
    if (input.value.length < minLen) return close()
    const r = await source(input.value)
    if (my !== tok) return // a newer keystroke superseded this lookup
    items = r; act = -1; paint()
  }
  input.addEventListener('input', update)
  input.addEventListener('focus', update)
  input.addEventListener('blur', close)
  input.addEventListener('keydown', (e) => {
    if (ul.hidden) return
    if (e.key === 'ArrowDown') act = (act + 1) % items.length
    else if (e.key === 'ArrowUp') act = (act - 1 + items.length) % items.length
    else if (e.key === 'Enter' && act >= 0) { e.preventDefault(); return pick(items[act]) }
    else if (e.key === 'Escape') { e.stopPropagation(); return close() }
    else return
    e.preventDefault(); paint()
  })
  ul.onpointerdown = (e) => { // pointerdown beats blur, so the pick survives
    const li = (e.target as HTMLElement).closest('li')
    if (li) { e.preventDefault(); pick(items[+li.dataset.i!]) }
  }
}
export const rank = (list: string[], q: string) => {
  const k = norm(q)
  return [...list.filter((n) => norm(n).startsWith(k)), ...list.filter((n) => !norm(n).startsWith(k) && norm(n).includes(k))].slice(0, 6)
}

