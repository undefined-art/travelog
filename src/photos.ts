import * as vault from './store'
import { esc } from './dom'
import { toast } from './dialog'
import { t } from './i18n'
import { wikiPhoto } from './wiki'

export const photoSrc = (id: string) => vault.getPhoto(id)
export const thumbs = new Map<string, string>()
async function thumbSrc(id: string): Promise<string | undefined> {
  let s = thumbs.get(id)
  if (s) return s
  s = await vault.getThumb(id)
  if (!s) { // older photos and restored backups have no thumbnail yet
    const full = await vault.getPhoto(id)
    if (!full) return
    const img = new Image(); img.src = full; await img.decode()
    s = scaled(img, img.width, img.height, 360, 0.75)
    void vault.saveThumb(id, s)
  }
  thumbs.set(id, s)
  return s
}
export const hydrate = (root: ParentNode) => root.querySelectorAll<HTMLImageElement>('img[data-p]').forEach(async (im) => { const s = await thumbSrc(im.dataset.p!); if (s && !im.dataset.full) im.src = s })

export function wikiHydrate(root: ParentNode) {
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
  const u = c.toDataURL('image/webp', q) // re-encoding also strips EXIF (GPS)
  return u.startsWith('data:image/webp') ? u : c.toDataURL('image/jpeg', q) // without a WebP encoder this returns PNG
}

export async function shrink(f: File): Promise<{ full: string; thumb: string } | null> {
  try {
    const b = await createImageBitmap(f)
    const r = { full: scaled(b, b.width, b.height, 1280, 0.8), thumb: scaled(b, b.width, b.height, 360, 0.75) }
    b.close()
    return r
  } catch { toast(t('a_photo')); return null }
}
