// One-off: all-the-cities (GeoNames) -> cities of >= 15k people, most populous first, as "name|ISO2+lat+lng" lines.
// Coordinates are packed into 3+3 base36 characters ((lat+90)*100 and (lng+180)*100): 0.01 degree precision, 6 bytes instead of ~13.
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
