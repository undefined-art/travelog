import { de, es, fr, it, pt } from './locales'

type Entry = string | string[]
const en: Record<string, Entry> = {
  create: 'Create', unlock: 'Unlock', passphrase: 'Passphrase', unlocking: 'Unlocking…', wrong: 'Wrong passphrase',
  pass_new: 'Choose a passphrase. It encrypts everything on this device and cannot be recovered.', pass_enter: 'Enter your passphrase.',
  country: ['country', 'countries'], place: ['place', 'places'],
  since: 'since {y}', not_visited: 'Not visited yet', add_here: 'Add a place here', new_place: 'New place', edit_place: 'Edit place',
  city: 'City', country_f: 'Country', date: 'Date', trip: 'Trip (optional)', memory: 'Add a memory…', photos: 'Add photos', save: 'Save', del: 'Delete', edit: 'Edit',
  postcard: 'Postcard', close: 'Close', otd: 'On this day', cities: 'cities', distance: 'km between places', laps: 'times around Earth', places: 'places',
  years: 'By year', share: 'Share', all_years: 'All years', hint: 'Tap a country or press + to log your first place.', menu: 'Menu', add: 'Add place', stats: 'Travel stats',
  m_export: 'Export backup', m_import: 'Import', m_pass: 'Change passphrase', t_dim: 'Dim unexplored areas', t_theme: 'Switch theme', loading: 'Loading map details…', hud: '{p}% of the world', due: 'backup due', ok: 'OK', cancel: 'Cancel', a_exportfail: 'Could not save the backup file.', a_skipped: '{n} place(s) could not be read and are not shown. Restore from a backup if you have one.', bad_country: 'Pick a country from the list', a_mapfail: 'The map could not be loaded. Check your connection.', retry: 'Try again', p_again: 'Type it again to confirm:', a_mismatch: 'The two entries differ. Nothing was changed.', k_city: 'City', k_town: 'Town', k_village: 'Village', k_suburb: 'District', k_neighbourhood: 'District', k_hamlet: 'Hamlet', m_lock: 'Lock', m_erase: 'Erase all data',
  c_delete: 'Delete this place permanently?', c_erase: 'Erase ALL data and the vault on this device? This cannot be undone.',
  p_export: 'Passphrase for the export file (can differ from the vault one):', p_import: 'Passphrase of the export file:', p_new: 'New passphrase (8+ characters):',
  a_imported: 'Imported {n} places', a_badfile: 'Could not decrypt: wrong passphrase or damaged file', a_verify: 'Backup file failed verification. Do not rely on it; try again.',
  a_exported: 'Backup saved and verified ({n} places).', a_changed: 'Passphrase changed.', a_short: 'Use at least 8 characters.', a_photo: 'Could not read this photo.',
  s_classic: 'Classic', s_polaroid: 'Polaroid', s_stamp: 'Stamp', s_film: 'Film', on_map: 'On map', all: 'All', s_air: 'Air mail', top: 'Most visited', saved: 'Saved', explored: 'explored', lm: 'Landmark', m_about: 'About & licences', m_errors: 'Copy error report', a_a2hs: 'Tip: Share → Add to Home Screen. Safari may clear data of sites you do not open for a week.', c_backup: 'You have {n} {p}. A forgotten passphrase cannot be recovered, so keep an encrypted backup. Make one now?', a_copied: 'Error report copied. Paste it into a bug report.', a_nocopy: 'Could not copy the report.', credits: 'Data and software', about_priv: 'Your places, notes and photos are encrypted and stay on this device.',
}
const ru: Record<string, Entry> = {
  create: 'Создать', unlock: 'Открыть', passphrase: 'Парольная фраза', unlocking: 'Открываю…', wrong: 'Неверная парольная фраза',
  pass_new: 'Придумайте парольную фразу. Она шифрует всё на этом устройстве, восстановить её нельзя.', pass_enter: 'Введите парольную фразу.',
  country: ['страна', 'страны', 'стран'], place: ['место', 'места', 'мест'],
  since: 'с {y} года', not_visited: 'Ещё не были', add_here: 'Добавить место', new_place: 'Новое место', edit_place: 'Изменить место',
  city: 'Город', country_f: 'Страна', date: 'Дата', trip: 'Поездка (необязательно)', memory: 'Запишите воспоминание…', photos: 'Добавить фото', save: 'Сохранить', del: 'Удалить', edit: 'Изменить',
  postcard: 'Открытка', close: 'Закрыть', otd: 'В этот день', cities: 'городов', distance: 'км между местами', laps: 'кругов вокруг Земли', places: 'мест',
  years: 'По годам', share: 'Поделиться', all_years: 'Все годы', hint: 'Нажмите на страну или «+», чтобы отметить первое место.', menu: 'Меню', add: 'Добавить место', stats: 'Статистика',
  m_export: 'Экспорт копии', m_import: 'Импорт', m_pass: 'Сменить фразу', t_dim: 'Затемнить неисследованное', t_theme: 'Сменить тему', loading: 'Загружаю детали карты…', hud: '{p}% мира', due: 'нужна копия', ok: 'OK', cancel: 'Отмена', a_exportfail: 'Не удалось сохранить файл копии.', a_skipped: 'Не удалось прочитать мест: {n}, они не показаны. Восстановите из копии, если она есть.', bad_country: 'Выберите страну из списка', a_mapfail: 'Не удалось загрузить карту. Проверьте соединение.', retry: 'Повторить', p_again: 'Введите ещё раз для подтверждения:', a_mismatch: 'Введённые фразы не совпадают. Ничего не изменено.', k_city: 'Город', k_town: 'Городок', k_village: 'Деревня', k_suburb: 'Район', k_neighbourhood: 'Район', k_hamlet: 'Хутор', m_lock: 'Заблокировать', m_erase: 'Стереть все данные',
  c_delete: 'Удалить это место навсегда?', c_erase: 'Стереть ВСЕ данные и хранилище на этом устройстве? Отменить нельзя.',
  p_export: 'Парольная фраза для файла экспорта (может отличаться от основной):', p_import: 'Парольная фраза файла экспорта:', p_new: 'Новая парольная фраза (от 8 символов):',
  a_imported: 'Импортировано мест: {n}', a_badfile: 'Не удалось расшифровать: неверная фраза или повреждённый файл', a_verify: 'Файл копии не прошёл проверку. Не полагайтесь на него, повторите.',
  a_exported: 'Копия сохранена и проверена (мест: {n}).', a_changed: 'Фраза изменена.', a_short: 'Нужно не меньше 8 символов.', a_photo: 'Не удалось прочитать это фото.',
  s_classic: 'Классика', s_polaroid: 'Полароид', s_stamp: 'Марка', s_film: 'Плёнка', on_map: 'На карте', all: 'Все', s_air: 'Авиапочта', top: 'Чаще всего', saved: 'Сохранено', explored: 'исследовано', lm: 'Достопримечательность', m_about: 'О приложении', m_errors: 'Скопировать отчёт об ошибках', a_a2hs: 'Совет: «Поделиться» → «На экран Домой». Safari может стереть данные сайта, если не открывать его неделю.', c_backup: 'У вас уже {n} {p}. Забытую фразу восстановить нельзя, поэтому храните зашифрованную копию. Сделать её сейчас?', a_copied: 'Отчёт скопирован. Вставьте его в сообщение об ошибке.', a_nocopy: 'Не удалось скопировать отчёт.', credits: 'Данные и программы', about_priv: 'Ваши места, заметки и фото зашифрованы и остаются на этом устройстве.',
}
const dicts: Record<string, Record<string, Entry>> = { en, ru, de, fr, es, it, pt }
const pick = (l: string) => (l in dicts ? l : 'en')
export const lang = pick(navigator.language.toLowerCase().slice(0, 2))
const dict = dicts[lang]
export const t = (k: string, v: Record<string, string | number> = {}): string => {
  const e = dict[k] ?? en[k] ?? k
  return String(Array.isArray(e) ? e[0] : e).replace(/\{(\w+)\}/g, (_, n) => String(v[n]))
}
/** The noun form for a count, e.g. 3 страны / 1 place: forms are [one, few, many] for Russian and [one, other] elsewhere. */
export function tn(k: string, n: number, l = lang): string {
  const f = (dicts[l][k] ?? en[k]) as string[]
  const cat = new Intl.PluralRules(l).select(n)
  return f[cat === 'one' ? 0 : cat === 'few' ? 1 : f.length - 1]
}
/** For tests: every language must carry every English key. */
export const missing = () => Object.entries(dicts).flatMap(([l, d]) => Object.keys(en).filter((k) => !(k in d)).map((k) => `${l}:${k}`))
