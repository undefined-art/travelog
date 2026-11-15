// One-off: trims GeoNames-based all-the-cities to cities >= 15k people -> src/data/cities.json ([name, ISO2, lat, lng], by population desc)
import cities from 'all-the-cities'
import { writeFileSync } from 'node:fs'
const rows = cities
  .filter((c) => c.population >= 15000)
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name, c.country, +c.loc.coordinates[1].toFixed(2), +c.loc.coordinates[0].toFixed(2)])
writeFileSync(new URL('../src/data/cities.json', import.meta.url), JSON.stringify(rows))
console.log(rows.length, 'cities')
