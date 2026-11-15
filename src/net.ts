// What kind of connection are we on? Chrome/Android report it (Network Information API); Safari and Firefox do not, so there we assume a good one.
const conn = () => (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection

/** Metered or slow link (data saver, 2G/3G, cellular): load smaller pictures. */
export const lite = () => { const c = conn(); return !!c && (c.saveData === true || c.type === 'cellular' || /^(slow-2g|2g|3g)$/.test(c.effectiveType ?? '')) }
/** Too slow or too unreliable for the detailed map tiles: offline, data saver or 2G. */
export const slow = () => { const c = conn(); return !navigator.onLine || !!c && (c.saveData === true || /^(slow-2g|2g)$/.test(c.effectiveType ?? '')) }

/** Calls `cb` when the connection goes up/down or changes quality. */
export const onNetChange = (cb: () => void) => { addEventListener('online', cb); addEventListener('offline', cb); (conn() as EventTarget | undefined)?.addEventListener('change', cb) }
