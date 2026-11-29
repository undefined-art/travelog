import { clear, createStore, del, delMany, get, getMany, keys, set, setMany } from 'idb-keyval'
import { b64, deriveKey, open, rnd, seal, unb64, type Sealed } from './crypto'
import type { Visit } from './types'

const db = createStore('travelog', 'vault')
let key: CryptoKey | null = null
// Pending rekey. Writes wait for it so nothing gets sealed with the old key.
let busy: Promise<unknown> = Promise.resolve()

interface Meta { salt: string; check: Sealed }

const newMeta = async (pass: string) => {
  const salt = rnd(16)
  const k = await deriveKey(pass, salt)
  return { k, meta: { salt: b64(salt), check: await seal(k, 'ok') } satisfies Meta }
}

export const exists = async () => !!(await get('meta', db))

export async function create(pass: string) {
  if (await exists()) throw new Error('Vault already exists') // another tab may have created it already
  const { k, meta } = await newMeta(pass)
  key = k
  await set('meta', meta, db)
}

/** `skipped` is the number of records that failed to decrypt. */
export async function unlock(pass: string): Promise<{ visits: Visit[]; skipped: number }> {
  const m = (await get('meta', db)) as Meta
  const k = await deriveKey(pass, unb64(m.salt))
  try { await open(k, m.check) } catch { throw new Error('Wrong passphrase') }
  key = k
  const visits: Visit[] = []
  let skipped = 0
  for (const r of await getMany((await keys(db)).filter((x) => String(x).startsWith('v:')), db)) {
    try { visits.push(JSON.parse(await open(k, r as Sealed))) } catch { skipped++ } // don't let one bad record lock out the rest
  }
  return { visits, skipped }
}

/** Re-encrypts everything under a new passphrase in a single transaction. */
export function rekey(pass: string) {
  const job = busy.then(async () => {
    const { k, meta } = await newMeta(pass)
    const ks = (await keys(db)).filter((x) => x !== 'meta')
    const vals = await getMany(ks, db)
    // leave unreadable records as they are
    const sealed = await Promise.all(vals.map(async (v) => { try { return await seal(k, await open(key!, v as Sealed)) } catch { return null } }))
    await setMany([...ks.flatMap((x, i) => (sealed[i] ? [[x, sealed[i]] as [IDBValidKey, unknown]] : [])), ['meta', meta]], db)
    key = k
  })
  busy = job.catch(() => {})
  return job
}

export const save = async (v: Visit) => { await busy; await set('v:' + v.id, await seal(key!, JSON.stringify(v)), db) }
export const remove = async (id: string) => { await busy; await del('v:' + id, db) }
export const wipe = async () => { await busy; await clear(db) }

async function visitById(id: string): Promise<Visit | undefined> {
  const r = (await get('v:' + id, db)) as Sealed | undefined
  try { return r && JSON.parse(await open(key!, r)) } catch { return undefined }
}

// Photos are separate records so unlocking only decrypts the small visit records.
export async function savePhoto(dataUrl: string, id: string = crypto.randomUUID(), thumb?: string): Promise<string> {
  await busy
  await set('p:' + id, await seal(key!, dataUrl), db)
  if (thumb) await set('t:' + id, await seal(key!, thumb), db)
  return id
}
/** ~360px thumbnail, so lists never decrypt full-size photos. */
export async function getThumb(id: string): Promise<string | undefined> {
  const r = (await get('t:' + id, db)) as Sealed | undefined
  return r && open(key!, r)
}
export async function saveThumb(id: string, thumb: string) { await busy; await set('t:' + id, await seal(key!, thumb), db) }
export async function getPhoto(id: string): Promise<string | undefined> {
  const r = (await get('p:' + id, db)) as Sealed | undefined
  return r && open(key!, r)
}
export const removePhotos = async (ids: string[]) => { await busy; await delMany(ids.flatMap((i) => ['p:' + i, 't:' + i]), db) }

// Each photo is sealed separately so large backups can be built and checked one photo at a time.
interface ExportFile { app: 'travelog'; v: 3; salt: string; visits: Sealed; photos: (Sealed & { id: string })[] }

export async function exportEnc(vs: Visit[], pass: string): Promise<string> {
  const salt = rnd(16)
  const k = await deriveKey(pass, salt)
  const photos: ExportFile['photos'] = []
  for (const id of new Set(vs.flatMap((v) => v.photos))) {
    const p = await getPhoto(id)
    if (p) photos.push({ id, ...(await seal(k, p)) })
  }
  return JSON.stringify({ app: 'travelog', v: 3, salt: b64(salt), visits: await seal(k, JSON.stringify(vs)), photos } satisfies ExportFile)
}

const DATE = /^\d{4}-\d\d-\d\d$/
/** Backups are untrusted input: keep well-formed places only. */
function clean(v: any): Visit | null {
  if (!v || typeof v.id !== 'string' || !Number.isFinite(v.lat) || !Number.isFinite(v.lng)) return null
  const s = (x: unknown) => (typeof x === 'string' ? x : '')
  return { id: v.id, lat: v.lat, lng: v.lng, date: DATE.test(v.date) ? v.date : '', country: s(v.country), city: s(v.city), note: s(v.note), trip: s(v.trip), updated: Number.isFinite(v.updated) ? v.updated : 0, photos: Array.isArray(v.photos) ? v.photos.filter((p: unknown) => typeof p === 'string') : [] }
}

async function openExport(text: string, pass: string) {
  const o = JSON.parse(text) as ExportFile
  if (o.app !== 'travelog' || o.v !== 3) throw new Error('Not a Travelog file')
  const k = await deriveKey(pass, unb64(o.salt))
  const raw = JSON.parse(await open(k, o.visits))
  if (!Array.isArray(raw)) throw new Error('Damaged file')
  return { o, k, count: raw.length, visits: raw.map(clean).filter((v): v is Visit => !!v) }
}

/** Decrypts the whole backup and returns its place count. */
export async function checkExport(text: string, pass: string): Promise<number> {
  const { o, k, count } = await openExport(text, pass)
  for (const p of o.photos) await open(k, p)
  return count // count raw entries; bad dates get fixed on import
}

/** Merges a backup; an existing place is only replaced by a newer copy. */
export async function importEnc(text: string, pass: string): Promise<Visit[]> {
  const { o, k, visits } = await openExport(text, pass)
  for (const p of o.photos) await open(k, p) // fail before writing anything
  const out: Visit[] = [], applied = new Set<string>()
  for (const v of visits) {
    const cur = await visitById(v.id)
    if (cur && (cur.updated ?? 0) >= (v.updated ?? 0)) { out.push(cur); continue }
    await save(v); out.push(v); v.photos.forEach((p) => applied.add(p))
  }
  for (const p of o.photos) if (applied.has(p.id)) await savePhoto(await open(k, p), p.id)
  return out
}
