// Network Information API is Chromium-only; elsewhere assume a good connection.
const conn = () => (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection

/** Data saver, cellular or 3G and slower. */
export const lite = () => { const c = conn(); return !!c && (c.saveData === true || c.type === 'cellular' || /^(slow-2g|2g|3g)$/.test(c.effectiveType ?? '')) }
/** Offline, data saver or 2G: skip the detail map. */
export const slow = () => { const c = conn(); return !navigator.onLine || !!c && (c.saveData === true || /^(slow-2g|2g)$/.test(c.effectiveType ?? '')) }

export const onNetChange = (cb: () => void) => { addEventListener('online', cb); addEventListener('offline', cb); (conn() as EventTarget | undefined)?.addEventListener('change', cb) }
