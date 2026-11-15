// Landmark / city photos from Wikipedia (opt-in, online). One lookup at a time.
// The answers are kept in memory only: a disk cache would be an unencrypted list of the places you looked up.
const mem = new Map<string, string | null>()
let chain: Promise<unknown> = Promise.resolve()

async function lookup(q: string): Promise<string | null> {
  if (mem.has(q)) return mem.get(q)!
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=720&gsrsearch=${encodeURIComponent(q)}`
    const j = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).json() // a hung request must not block the queue
    if (j.error) return null // an error answer is not 'no photo'
    const u: string | null = (Object.values(j.query?.pages ?? {})[0] as any)?.thumbnail?.source ?? null
    mem.set(q, u)
    return u
  } catch { return null } // network trouble is not remembered, so it is retried later
}

export function wikiPhoto(q: string): Promise<string | null> {
  const p = chain.then(() => lookup(q))
  chain = p.catch(() => null)
  return p
}
