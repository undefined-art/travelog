// AES-256-GCM. Key from the passphrase via Argon2id (memory-hard, wasm), computed in a worker.

const enc = new TextEncoder()
const dec = new TextDecoder()

export function b64(u: Uint8Array): string {
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n))

const ARGON = { parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32, outputType: 'binary' } as const

async function argon(pass: string, salt: Uint8Array): Promise<Uint8Array> {
  const direct = async () => (await import('hash-wasm')).argon2id({ password: pass, salt, ...ARGON })
  if (typeof Worker === 'undefined') return direct() // tests (Node) have no Worker
  const w = new Worker(new URL('./kdf.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Uint8Array>((res, rej) => { w.onmessage = (e) => res(e.data); w.onerror = () => rej(new Error('kdf worker failed')); w.postMessage({ pass, salt }) })
  } catch { return direct() } finally { w.terminate() }
}

export async function deriveKey(pass: string, salt: Uint8Array): Promise<CryptoKey> {
  const raw = await argon(pass, salt)
  return crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']) // non-extractable
}

export interface Sealed { iv: string; ct: string }

export async function seal(key: CryptoKey, text: string): Promise<Sealed> {
  const iv = rnd(12)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)))
  return { iv: b64(iv), ct: b64(ct) }
}

export async function open(key: CryptoKey, s: Sealed): Promise<string> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) as BufferSource }, key, unb64(s.ct) as BufferSource)
  return dec.decode(pt)
}
