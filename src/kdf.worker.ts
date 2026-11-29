// Keeps the UI responsive and frees Argon2's 64 MB when done.
import { argon2id } from 'hash-wasm'

self.onmessage = async (e: MessageEvent<{ pass: string; salt: Uint8Array }>) => {
  const raw = await argon2id({ password: e.data.pass, salt: e.data.salt, parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32, outputType: 'binary' })
  ;(self as unknown as Worker).postMessage(raw, [raw.buffer])
}
