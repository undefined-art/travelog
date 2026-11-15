import type { Map } from 'maplibre-gl'
import type { Pal } from './theme'

// Detailed map: our own compact style (water, forests, parks, roads, buildings, towns, landmarks) over OpenFreeMap's
// OpenMapTiles vector tiles. Few layers, flat colours from the app palette: it looks like the app and stays fast.
export const OFM = 'https://tiles.openfreemap.org'
const fade = (a: number, b: number): any => ['interpolate', ['linear'], ['zoom'], a, 0, b, 1]
const width = (...s: number[]): any => ['interpolate', ['exponential', 1.4], ['zoom'], ...s]

export function detailLayers(p: Pal, lang: string): any[] {
  const name: any = ['coalesce', ['get', 'name:' + lang], ['get', 'name']]
  const road = (id: string, classes: string[], minzoom: number, color: string, w: number[]) => ({
    id: 'om-' + id, type: 'line', source: 'om', 'source-layer': 'transportation', minzoom,
    filter: ['all', ['in', ['get', 'class'], ['literal', classes]], ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width(...w) },
  })
  const label = (id: string, classes: string[], minzoom: number, size: number[], bold = false) => ({
    id: 'om-' + id, type: 'symbol', source: 'om', 'source-layer': 'place', minzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]],
    layout: { 'text-field': name, 'text-font': [bold ? 'Noto Sans Bold' : 'Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], ...size], 'text-max-width': 7 },
    paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
  })
  // OpenMapTiles only carries these from zoom 14; street art and small statues (art_gallery/artwork) are left out as noise
  const sights = ['castle', 'monument', 'attraction', 'museum', 'zoo', 'viewpoint', 'theme_park']
  const poi: any = ['any', ['in', ['get', 'class'], ['literal', sights]], ['in', ['get', 'subclass'], ['literal', sights]]]
  return [
    { id: 'om-cover', type: 'fill', source: 'om', 'source-layer': 'landcover', minzoom: 4.8, paint: { 'fill-color': ['match', ['get', 'class'], 'wood', p.forest, 'grass', p.grass, 'farmland', p.farm, 'ice', p.ice, 'sand', p.sand, 'wetland', p.wet, p.land], 'fill-opacity': fade(4.8, 6.2) } },
    { id: 'om-park', type: 'fill', source: 'om', 'source-layer': 'park', minzoom: 7, paint: { 'fill-color': p.park, 'fill-opacity': fade(7, 9) } },
    { id: 'om-urban', type: 'fill', source: 'om', 'source-layer': 'landuse', minzoom: 8, filter: ['==', ['get', 'class'], 'residential'], paint: { 'fill-color': p.urban, 'fill-opacity': fade(8, 10) } },
    { id: 'om-water', type: 'fill', source: 'om', 'source-layer': 'water', minzoom: 4.8, paint: { 'fill-color': p.water, 'fill-opacity': fade(4.8, 5.6) } },
    { id: 'om-waterway', type: 'line', source: 'om', 'source-layer': 'waterway', minzoom: 7, paint: { 'line-color': p.water, 'line-width': width(7, 0.4, 14, 2, 18, 6) } },
    road('road-minor', ['minor', 'tertiary', 'service', 'track'], 11.5, p.road, [11.5, 0.3, 14, 1, 16, 3, 18, 8]),
    road('road-major', ['primary', 'secondary'], 8, p.roadMajor, [8, 0.4, 12, 1.4, 16, 5, 18, 12]),
    road('road-motor', ['motorway', 'trunk'], 6, p.roadMotor, [6, 0.5, 10, 1.6, 14, 4, 18, 14]),
    { id: 'om-building', type: 'fill', source: 'om', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': p.building, 'fill-opacity': fade(14, 15.5) } },
    { id: 'om-sight', type: 'circle', source: 'om', 'source-layer': 'poi', minzoom: 14, filter: poi, paint: { 'circle-radius': width(14, 3.5, 18, 6), 'circle-color': p.acc, 'circle-stroke-color': p.halo, 'circle-stroke-width': 1.5 } },
    { id: 'om-sight-name', type: 'symbol', source: 'om', 'source-layer': 'poi', minzoom: 14.5, filter: poi, layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-max-width': 7, 'text-optional': true }, paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 } },
    label('place-village', ['village', 'suburb', 'neighbourhood', 'hamlet'], 10.5, [10.5, 11, 15, 14]),
    label('place-town', ['town'], 7.5, [7.5, 11, 12, 15]),
    label('place-city', ['city'], 5, [5, 12, 10, 19], true),
  ]
}

const ids = (p: Pal) => detailLayers(p, 'en').map((l) => l.id)

/** At street zoom the OSM water polygons are the coast; the page background becomes land colour and our coarse land fades out. */
function base(map: Map, p: Pal, on: boolean) {
  map.setPaintProperty('bg', 'background-color', on ? ['interpolate', ['linear'], ['zoom'], 4.8, p.bg, 5.6, p.land] : p.bg)
  map.setPaintProperty('land', 'fill-opacity', on ? ['interpolate', ['linear'], ['zoom'], 4.8, 1, 5.6, 0] : 1)
}

export function showDetail(map: Map, p: Pal, lang: string) {
  if (!map.getSource('om')) {
    map.addSource('om', { type: 'vector', url: `${OFM}/planet` })
    map.setGlyphs(`${OFM}/fonts/{fontstack}/{range}.pbf`)
  }
  if (map.getLayer('om-water')) ids(p).forEach((id) => map.setLayoutProperty(id, 'visibility', 'visible'))
  else for (const l of detailLayers(p, lang)) map.addLayer(l, 'line')
  base(map, p, true)
}

export function hideDetail(map: Map, p: Pal) {
  if (map.getLayer('om-water')) ids(p).forEach((id) => map.setLayoutProperty(id, 'visibility', 'none'))
  base(map, p, false)
}

/** Theme switch: rebuild the layers with the new palette. */
export function recolor(map: Map, p: Pal, lang: string, active: boolean) {
  if (!map.getLayer('om-water')) return base(map, p, false)
  for (const id of ids(p).reverse()) map.removeLayer(id)
  for (const l of detailLayers(p, lang)) map.addLayer(l, 'line')
  if (!active) hideDetail(map, p); else base(map, p, true)
}
