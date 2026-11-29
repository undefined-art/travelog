// Local error log, never sent anywhere. Copied from the menu for bug reports.
// Stored in localStorage so it survives a crash and reload.
const KEY = 'errors', MAX = 20
export interface Entry { at: string; msg: string; stack?: string }

export function entries(): Entry[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] }
}

export function record(e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e))
  const list = [...entries(), { at: new Date().toISOString(), msg: err.message.slice(0, 300), stack: err.stack?.split('\n').slice(0, 6).join('\n') }].slice(-MAX)
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* storage full or private mode */ }
}

export const clearLog = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }

export const report = (version: string) =>
  [`Travelog ${version}`, navigator.userAgent, '', ...entries().map((e) => `${e.at} ${e.msg}${e.stack ? '\n' + e.stack : ''}`)].join('\n')

export function install() {
  addEventListener('error', (e) => record(e.error ?? e.message))
  addEventListener('unhandledrejection', (e) => record(e.reason))
}
