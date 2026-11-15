// One-off: numeric ISO id (as in world-atlas) -> [ISO2, native common name, ISO 639-3 language] from world-countries
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const wc = createRequire(import.meta.url)('world-countries')
const out = {}
for (const c of wc) {
  const lang = Object.keys(c.name.native ?? {})[0]
  out[c.ccn3] = [c.cca2, (lang && c.name.native[lang].common) || c.name.common, lang ?? '']
}
writeFileSync(new URL('../src/data/countries.json', import.meta.url), JSON.stringify(out))
console.log(Object.keys(out).length, 'countries')
