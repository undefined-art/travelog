import { lite } from './net'
// Landmark / city photos from Wikipedia. One lookup at a time; a smaller picture on a metered or slow connection.
// The answers are kept in memory only: a disk cache would be an unencrypted list of the places you looked up.
const mem = new Map<string, string | null>()
let chain: Promise<unknown> = Promise.resolve()

async function lookup(q: string): Promise<string | null> {
  const px = lite() ? 320 : 720
  const key = `${px}|${q}`
  if (mem.has(key)) return mem.get(key)!
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=${px}&gsrsearch=${encodeURIComponent(q)}`
    const j = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).json() // a hung request must not block the queue
    if (j.error) return null // an error answer is not 'no photo'
    const u: string | null = (Object.values(j.query?.pages ?? {})[0] as any)?.thumbnail?.source ?? null
    mem.set(key, u)
    return u
  } catch { return null } // network trouble is not remembered, so it is retried later
}

export function wikiPhoto(q: string): Promise<string | null> {
  const p = chain.then(() => lookup(q))
  chain = p.catch(() => null)
  return p
}
