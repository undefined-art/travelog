// Generates src/data/cities.csv from all-the-cities (population >= 15k, largest first).
// lat/lng are packed as 3 base36 chars each with 0.01 degree precision.
import cities from 'all-the-cities'
import { writeFileSync } from 'node:fs'
const pack = (n) => Math.round(n).toString(36).padStart(3, '0')
const rows = cities
  .filter((c) => c.population >= 15000)
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name, c.country + pack((c.loc.coordinates[1] + 90) * 100) + pack((c.loc.coordinates[0] + 180) * 100)])
if (rows.some((r) => r[0].includes('|') || r[0].includes('\n'))) throw new Error('a city name contains the separator')
writeFileSync(new URL('../src/data/cities.csv', import.meta.url), rows.map((r) => r.join('|')).join('\n'))
console.log(rows.length, 'cities')
