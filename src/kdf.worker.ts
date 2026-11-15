// Argon2id in its own thread: the lock screen keeps animating while it runs, and its 64 MB are freed when the worker ends.
import { argon2id } from 'hash-wasm'

self.onmessage = async (e: MessageEvent<{ pass: string; salt: Uint8Array }>) => {
  const raw = await argon2id({ password: e.data.pass, salt: e.data.salt, parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32, outputType: 'binary' })
  ;(self as unknown as Worker).postMessage(raw, [raw.buffer])
}
