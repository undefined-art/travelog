// Local error journal: nothing is sent anywhere. The user can copy it from the menu and paste it into a bug report.
// Only the message and the first stack lines are kept (no app data), the last MAX entries, in localStorage so a crash survives the reload.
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
