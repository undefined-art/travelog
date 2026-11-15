// A named landmark per country, drawn as a one-colour line icon. Archetypes are shared; names are not.
// shortcut: ~75 countries curated, the rest get a compass. Extend LM to add more.
const A: Record<string, string> = {
  tower: '<path d="M32 4v10M29 14L22 58M35 14l7 44M25 38h14M27 26h10M18 52h28M26 58q6-9 12 0"/>',
  clock: '<path d="M26 58V20h12v38M24 20L32 4l8 16M26 34h12M22 58h20"/><circle cx="32" cy="27" r="3"/>',
  pyramid: '<path d="M6 54L32 10l26 44zM18 33h28M12 44h40"/>',
  columns: '<path d="M6 24L32 10l26 14zM10 28h44M15 28v22M26 28v22M38 28v22M49 28v22M8 54h48"/>',
  pagoda: '<path d="M32 4v8M12 22q20-12 40 0zM18 22v8M46 22v8M10 36q22-12 44 0zM16 36v8M48 36v8M8 50q24-12 48 0zM14 50v8M50 50v8"/>',
  dome: '<path d="M18 34Q32 4 46 34zM14 34h36M10 54V36M54 54V36M6 54h52M32 4V0M22 54V42a10 10 0 0120 0v12"/>',
  castle: '<path d="M10 54V26l6-12 6 12v28M42 54V26l6-12 6 12v28M22 38h20M8 54h48M28 54V46a4 4 0 018 0v8"/>',
  liberty: '<circle cx="30" cy="14" r="4"/><path d="M30 18v22M30 24l12-14m-2-8l4 4M30 24l-10 8M24 56l6-16 8 16M18 58h24M26 56v-6"/>',
  arms: '<circle cx="32" cy="10" r="4"/><path d="M32 14v28M8 24h48M26 56l6-14 6 14M20 58h24"/>',
  onion: '<path d="M32 56V30Q20 20 32 4q12 16 0 26M16 56V42Q8 36 16 26q8 10 0 16M48 56V42q-8-6 0-16 8 10 0 16M10 56h44"/>',
  stupa: '<path d="M10 56h44M14 56v-8h36v8M20 48v-8h24v8M26 40v-8h12v8M32 32V6M29 14h6M28 22h8"/>',
  moai: '<path d="M22 58V16Q22 6 32 6t10 10v42M22 28h20M27 36h10M28 46h8M26 20h2m8 0h2"/>',
  obelisk: '<path d="M27 8h10l3 46H24zM27 8l5-6 5 6M18 58h28"/>',
  sails: '<path d="M6 54h52M10 54Q12 26 30 14Q24 34 30 54M30 54q4-26 18-32-4 18-2 32M46 54q4-14 10-16-2 10 0 16"/>',
  windmill: '<path d="M32 26L24 54h16zM32 26L10 14M32 26l22 12M32 26L44 4M32 26L20 48M28 54v-6"/>',
  arch: '<path d="M10 54V14h44v40M22 54V36a10 10 0 0120 0v18M10 22h44M6 54h52"/>',
  coliseum: '<path d="M6 18q26-10 52 0v32q-26 10-52 0zM6 29q26-8 52 0M6 40q26-8 52 0M16 22v26M26 20v32M38 20v32M48 22v26"/>',
  spires: '<path d="M14 56V24l4-16 4 16v32M28 56V18L32 2l4 16v38M42 56V24l4-16 4 16v32M8 56h48"/>',
  mountain: '<path d="M4 54L24 22l8 12 8-18 20 38zM35 25l5-9 5 9"/>',
  wall: '<path d="M4 52l12-10 12 6 12-12 12 4 8-10M8 42v-8h6v7M36 36v-8h6v7M50 38v-8h6v7"/>',
  bridge: '<path d="M4 44h56M14 44V10M50 44V10M14 10Q32 44 50 10M4 44Q14 30 14 10M60 44Q50 30 50 10M24 44v-8M32 44v-12M40 44v-8"/>',
  pisa: '<path d="M22 56L28 12h16l-6 44zM24 44h16M26 32h16M27 20h16M28 12l8-6 8 6"/>',
  compass: '<circle cx="32" cy="32" r="22"/><path d="M32 12l6 20-6 20-6-20z"/>',
}
// country name (world-atlas) -> [landmark, archetype]
const LM: Record<string, [string, string]> = {
  'United States of America': ['Statue of Liberty', 'liberty'], France: ['Eiffel Tower', 'tower'], Italy: ['Colosseum', 'coliseum'],
  Greece: ['Parthenon', 'columns'], Egypt: ['Great Pyramid of Giza', 'pyramid'], Japan: ['Himeji Castle', 'pagoda'], China: ['Great Wall', 'wall'],
  India: ['Taj Mahal', 'dome'], 'United Kingdom': ['Big Ben', 'clock'], Germany: ['Brandenburg Gate', 'columns'], Spain: ['Sagrada Família', 'spires'],
  Russia: ["St Basil's Cathedral", 'onion'], Brazil: ['Christ the Redeemer', 'arms'], Mexico: ['Chichén Itzá', 'pyramid'], Peru: ['Machu Picchu', 'mountain'],
  Turkey: ['Hagia Sophia', 'dome'], Australia: ['Sydney Opera House', 'sails'], Cambodia: ['Angkor Wat', 'stupa'], Thailand: ['Wat Arun', 'stupa'],
  Indonesia: ['Borobudur', 'stupa'], Jordan: ['Petra', 'columns'], Chile: ['Moai of Easter Island', 'moai'], Argentina: ['Obelisco', 'obelisk'],
  'United Arab Emirates': ['Burj Khalifa', 'tower'], Czechia: ['Prague Castle', 'castle'], Austria: ['Schönbrunn Palace', 'castle'], Netherlands: ['Kinderdijk Windmills', 'windmill'],
  Portugal: ['Belém Tower', 'castle'], Ireland: ['Cliffs of Moher', 'mountain'], Norway: ['Geirangerfjord', 'mountain'], Switzerland: ['Matterhorn', 'mountain'],
  Nepal: ['Mount Everest', 'mountain'], Iceland: ['Hekla', 'mountain'], 'New Zealand': ['Aoraki / Mount Cook', 'mountain'], Canada: ['CN Tower', 'tower'],
  Israel: ['Dome of the Rock', 'dome'], Iran: ['Persepolis', 'columns'], Morocco: ['Koutoubia Mosque', 'dome'], Tunisia: ['Ruins of Carthage', 'columns'],
  'South Africa': ['Table Mountain', 'mountain'], Tanzania: ['Kilimanjaro', 'mountain'], Kenya: ['Mount Kenya', 'mountain'], 'South Korea': ['Gyeongbokgung', 'pagoda'],
  Vietnam: ['One Pillar Pagoda', 'pagoda'], Malaysia: ['Petronas Towers', 'tower'], Poland: ['Wawel Castle', 'castle'], Hungary: ['Hungarian Parliament', 'spires'],
  Sweden: ['Stockholm Palace', 'castle'], Denmark: ['Kronborg Castle', 'castle'], Finland: ['Helsinki Cathedral', 'dome'], Croatia: ['Walls of Dubrovnik', 'wall'],
  Ukraine: ['Kyiv Pechersk Lavra', 'onion'], Georgia: ['Narikala Fortress', 'castle'], Armenia: ['Mount Ararat', 'mountain'], Kazakhstan: ['Baiterek', 'tower'],
  Uzbekistan: ['Registan', 'dome'], Pakistan: ['Badshahi Mosque', 'dome'], 'Sri Lanka': ['Sigiriya', 'mountain'], Philippines: ['Chocolate Hills', 'mountain'],
  Cuba: ['El Capitolio', 'dome'], Colombia: ['Walls of Cartagena', 'wall'], Venezuela: ['Angel Falls', 'mountain'], Guatemala: ['Tikal', 'pyramid'],
  Lebanon: ['Baalbek', 'columns'], Iraq: ['Ziggurat of Ur', 'pyramid'], Syria: ['Palmyra', 'columns'], Belgium: ['Grand Place', 'spires'], Romania: ['Bran Castle', 'castle'],
  Bulgaria: ['Alexander Nevsky Cathedral', 'onion'], Serbia: ['Church of Saint Sava', 'dome'], Slovakia: ['Bratislava Castle', 'castle'], Slovenia: ['Bled Castle', 'castle'],
  Estonia: ['Tallinn Old Town', 'spires'], Latvia: ['Freedom Monument', 'obelisk'], Lithuania: ['Gediminas Tower', 'castle'], Mongolia: ['Genghis Khan Statue', 'arms'],
  Myanmar: ['Shwedagon Pagoda', 'stupa'], Laos: ['Pha That Luang', 'stupa'], Bolivia: ['Tiwanaku', 'pyramid'], Ecuador: ['Cotopaxi', 'mountain'], Jamaica: ['Blue Mountains', 'mountain'],
}

export interface Landmark { name: string; arch: string; hue: number }
export function landmark(country: string): Landmark {
  let h = 0
  for (const c of country) h = (h * 31 + c.charCodeAt(0)) % 360
  const [name, arch] = LM[country] ?? ['', 'compass']
  return { name, arch, hue: h }
}

/** Inline icon for the UI (stroke follows currentColor). */
export const landmarkIcon = (arch: string, size = 96) =>
  `<svg class="lm" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${A[arch] ?? A.compass}</svg>`

/** Standalone SVG string (for drawing into canvas postcards). */
export const landmarkSvg = (arch: string, stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${A[arch] ?? A.compass}</svg>`

/** Card backdrop unique per country: hue from the name, two-stop gradient. */
export const gradient = (hue: number) => `linear-gradient(150deg,hsl(${hue} 42% 30%),hsl(${(hue + 50) % 360} 48% 13%))`
