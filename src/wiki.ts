import { lite } from './net'
import { lang } from './i18n'
// Landmark / city photos from Wikipedia. One lookup at a time; a smaller picture on a metered or slow connection.
// The answers are kept in memory only: a disk cache would be an unencrypted list of the places you looked up.
// pageimages only returns freely licensed files; most are CC BY-SA, so every photo carries its author, licence and file page.
export interface WikiPhoto { src: string; credit: string; page: string }
const mem = new Map<string, WikiPhoto | null>()
let chain: Promise<unknown> = Promise.resolve()
const api = (l: string) => `https://${l}.wikipedia.org/w/api.php?action=query&format=json&origin=*`
const get = async (l: string, q: string) => (await fetch(api(l) + q, { signal: AbortSignal.timeout(8000) })).json() // a hung request must not block the queue
const text = (html = '') => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''

async function lookup(q: string, l: string): Promise<WikiPhoto | null> {
  const px = lite() ? 320 : 720
  const key = `${l}|${px}|${q}`
  if (mem.has(key)) return mem.get(key)!
  try {
    const j = await get(l, `&generator=search&gsrlimit=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=${px}&gsrsearch=${encodeURIComponent(q)}`)
    if (j.error) return null // an error answer is not 'no photo'
    const pg = Object.values(j.query?.pages ?? {})[0] as any
    let r: WikiPhoto | null = null
    if (pg?.thumbnail?.source && pg.pageimage) {
      const file = 'File:' + pg.pageimage
      const m = (Object.values((await get(l, `&prop=imageinfo&iiprop=extmetadata&iiextmetadatafilter=Artist|LicenseShortName&titles=${encodeURIComponent(file)}`)).query?.pages ?? {})[0] as any)?.imageinfo?.[0]?.extmetadata
      const credit = [text(m?.Artist?.value), text(m?.LicenseShortName?.value)].filter(Boolean).join(' · ') || 'Wikimedia Commons'
      r = { src: pg.thumbnail.source, credit, page: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(file.replace(/ /g, '_')) }
    }
    mem.set(key, r)
    return r
  } catch { return null } // network trouble is not remembered, so it is retried later
}

export function wikiPhoto(q: string): Promise<WikiPhoto | null> {
  // the reader's language first (better matches for local names), English when it has no photo
  const p = chain.then(async () => (lang !== 'en' && (await lookup(q, lang))) || lookup(q, 'en'))
  chain = p.catch(() => null)
  return p
}
