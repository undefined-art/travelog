import { km } from './geo'
import type { Visit } from './types'

export const WORLD_COUNTRIES = 195 // UN members + 2 observers

export function report(vs: Visit[]) {
  const sorted = [...vs].sort((a, b) => a.date.localeCompare(b.date))
  const countries = new Set(vs.map((v) => v.country).filter(Boolean))
  const cities = new Set(vs.map((v) => `${v.country}|${v.city}`.toLowerCase()))
  let dist = 0
  for (let i = 1; i < sorted.length; i++) dist += km(sorted[i - 1], sorted[i])
  const byYear: Record<string, number> = {}
  for (const v of sorted) if (v.date) byYear[v.date.slice(0, 4)] = (byYear[v.date.slice(0, 4)] ?? 0) + 1
  return {
    countries: countries.size,
    pct: Math.round((countries.size / WORLD_COUNTRIES) * 1000) / 10,
    cities: cities.size,
    km: Math.round(dist),
    laps: Math.round((dist / 40075) * 100) / 100, // times around the equator
    byYear,
  }
}

/** Places grouped by trip name, each group in date order. A Map, because trip names are free text ("constructor", "__proto__" are valid names). */
export function tripLines(vs: Visit[]): Visit[][] {
  const g = new Map<string, Visit[]>()
  for (const v of vs) if (v.trip) { const a = g.get(v.trip); if (a) a.push(v); else g.set(v.trip, [v]) }
  return [...g.values()].filter((a) => a.length > 1).map((a) => a.sort((x, y) => x.date.localeCompare(y.date)))
}

/** Visits that happened on today's month-day in an earlier year. */
export function onThisDay(vs: Visit[], today = new Date()): Visit[] {
  const md = today.toLocaleDateString('sv').slice(5) // local month-day: UTC would be a day off in the evening or morning
  const y = String(today.getFullYear())
  return vs.filter((v) => v.date.slice(5) === md && v.date.slice(0, 4) !== y)
}
