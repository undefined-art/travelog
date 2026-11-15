// What kind of connection are we on? Chrome/Android report it (Network Information API); Safari and Firefox do not, so there we assume a good one.
const conn = () => (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection

/** Metered or slow link (data saver, 2G/3G, cellular): load smaller pictures. */
export const lite = () => { const c = conn(); return !!c && (c.saveData === true || c.type === 'cellular' || /^(slow-2g|2g|3g)$/.test(c.effectiveType ?? '')) }
/** So slow that even the detailed map should wait until the user asks for it. */
export const slow = () => { const c = conn(); return !!c && (c.saveData === true || /^(slow-2g|2g)$/.test(c.effectiveType ?? '')) }
