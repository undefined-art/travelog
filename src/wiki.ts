import { lite } from './net'
import { lang } from './i18n'
// Place photos from Wikipedia, one request at a time.
// Cached in memory only: a disk cache would leak which places the user looked at.
// pageimages only returns free images; most are CC BY-SA, hence the credit.
export interface WikiPhoto { src: string; credit: string; page: string }
const mem = new Map<string, WikiPhoto | null>()
let chain: Promise<unknown> = Promise.resolve()
const api = (l: string) => `https://${l}.wikipedia.org/w/api.php?action=query&format=json&origin=*`
const get = async (l: string, q: string) => (await fetch(api(l) + q, { signal: AbortSignal.timeout(8000) })).json()
const text = (html = '') => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''

async function lookup(q: string, l: string): Promise<WikiPhoto | null> {
  const px = lite() ? 320 : 720
  const key = `${l}|${px}|${q}`
  if (mem.has(key)) return mem.get(key)!
  try {
    const j = await get(l, `&generator=search&gsrlimit=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=${px}&gsrsearch=${encodeURIComponent(q)}`)
    if (j.error) return null // don't cache API errors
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
  } catch { return null } // or network errors
}

export function wikiPhoto(q: string): Promise<WikiPhoto | null> {
  // try the UI language first, then English
  const p = chain.then(async () => (lang !== 'en' && (await lookup(q, lang))) || lookup(q, 'en'))
  chain = p.catch(() => null)
  return p
}
