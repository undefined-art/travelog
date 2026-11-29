import { ic } from './icons'
import { photoSrc } from './photos'
import { calm } from './state'

// Swipe slider used by photo strips, place tiles and postcards.
/** Dots (hidden for long lists, where the counter is enough) and a counter, for a slider made of `n` slides. */
export const sliderUi = (n: number) =>
  n < 2 ? '' : (n > 8 ? `<span class="ct">1/${n}</span>` : `<div class="dots">${'<i></i>'.repeat(n)}</div>`)

/** Swipe slider on native scroll-snap. `.ct` (counter) and `.dots` follow the scroll; `full` loads the sharp copy of a photo when it comes into view;
 *  `auto` fits the height to the visible page. Returns a function that stops the observers. */
export function slider(el: HTMLElement, o: { full?: boolean; auto?: boolean; on?: (i: number) => void } = {}): () => void {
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
