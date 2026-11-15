import data from './data/countries.json'

// Country names as the people there write them, set in a typeface popular in that region.
// The families are system fonts (nothing to download, works offline); the lang attribute makes the OS pick the right glyph variants.
const D = data as unknown as Record<string, [iso: string, native: string, lang: string]>

const L2: Record<string, string> = {
  jpn: 'ja', zho: 'zh', kor: 'ko', ara: 'ar', heb: 'he', tha: 'th', hin: 'hi', ben: 'bn', nep: 'ne', kat: 'ka', hye: 'hy', rus: 'ru', ukr: 'uk',
  ell: 'el', tam: 'ta', sin: 'si', khm: 'km', lao: 'lo', mya: 'my', amh: 'am', urd: 'ur', fas: 'fa', pus: 'ps', mon: 'mn', kaz: 'kk', uzb: 'uz',
  bul: 'bg', srp: 'sr', mkd: 'mk', bel: 'be', tgk: 'tg', kir: 'ky', mal: 'ml', tel: 'te', kan: 'kn', mar: 'mr', div: 'dv', tir: 'ti',
}
const ARABIC = '"Geeza Pro","Segoe UI","Noto Naskh Arabic"'
const DEVANAGARI = '"Devanagari Sangam MN","Nirmala UI","Noto Sans Devanagari"'
const STACK: Record<string, string> = {
  ja: '"Hiragino Sans","Yu Gothic UI",Meiryo,"Noto Sans JP"',
  zh: '"PingFang SC","Microsoft YaHei","Noto Sans SC"',
  'zh-TW': '"PingFang TC","Microsoft JhengHei","Noto Sans TC"',
  'zh-HK': '"PingFang HK","Microsoft JhengHei","Noto Sans HK"',
  ko: '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR"',
  ar: ARABIC, fa: ARABIC, ur: ARABIC, ps: ARABIC, dv: ARABIC,
  he: '"Arial Hebrew","Segoe UI","Noto Sans Hebrew"',
  th: '"Thonburi","Leelawadee UI","Noto Sans Thai"',
  hi: DEVANAGARI, ne: DEVANAGARI, mr: DEVANAGARI,
  bn: '"Bangla Sangam MN","Nirmala UI","Noto Sans Bengali"',
  ta: '"Tamil Sangam MN","Nirmala UI","Noto Sans Tamil"',
  te: '"Telugu Sangam MN","Nirmala UI"', kn: '"Kannada Sangam MN","Nirmala UI"', ml: '"Malayalam Sangam MN","Nirmala UI"',
  si: '"Sinhala Sangam MN","Nirmala UI"', km: '"Khmer Sangam MN","Leelawadee UI"', lo: '"Lao Sangam MN","Leelawadee UI"',
  my: '"Myanmar Sangam MN","Myanmar Text"', ka: '"Noto Sans Georgian","Segoe UI"', hy: '"Noto Sans Armenian","Segoe UI"',
  am: '"Kefa","Nyala"', ti: '"Kefa","Nyala"',
}
const BASE = '"Inter Variable",system-ui,sans-serif'
// Only scripts that are written in separate capital-friendly letters get wide-tracked caps; connected or case-less scripts must not.
const SPACEABLE = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\s'’.\-]+$/u

export interface CName { native: string; std: string; lang?: string; family: string; spaced: boolean }

// Belarus is shown in Latin Belarusian (Łacinka), as requested, instead of the Cyrillic endonym.
const OVERRIDE: Record<string, { native: string; lang: string }> = { '112': { native: 'Biełaruś', lang: 'be-Latn' } }

export function countryName(id: string | number | undefined, fallback: string, ui: string): CName {
  const d = id === undefined ? undefined : D[String(id).padStart(3, '0')]
  const ov = d ? OVERRIDE[String(id).padStart(3, '0')] : undefined
  const native = ov?.native ?? d?.[1] ?? fallback
  let lang = ov?.lang ?? (d ? L2[d[2]] : undefined)
  if (lang === 'zh' && d && ['TW', 'HK', 'MO'].includes(d[0])) lang = d[0] === 'TW' ? 'zh-TW' : 'zh-HK'
  let std = fallback
  if (d) { try { std = new Intl.DisplayNames([ui], { type: 'region' }).of(d[0]) ?? fallback } catch { /* keep English */ } }
  return { native, std, lang, family: `${lang && STACK[lang] ? STACK[lang] + ',' : ''}${BASE}`, spaced: SPACEABLE.test(native) }
}
