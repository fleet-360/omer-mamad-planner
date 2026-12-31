// What a project is called on the lists: its name, else what tells it from the others - the address, the file, or when it was begun.
const two = (n) => String(n).padStart(2, '0');
/** '2026-12-31T09:45:03Z' -> '31.12.26, 11:45', on this computer's clock */
export const dayTime = (at) => { const d = new Date(at || NaN); return isNaN(d) ? '' : `${two(d.getDate())}.${two(d.getMonth() + 1)}.${two(d.getFullYear() % 100)}, ${two(d.getHours())}:${two(d.getMinutes())}`; };
export const titleOf = ({ name, addr, file, at }) => (name || '').trim() || (addr || '').trim() || (file || '').replace(/\.(dwg|dxf|pdf)\b/gi, '') || (dayTime(at) ? 'פרויקט מ-' + dayTime(at) : 'פרויקט חדש');
/** The titles of a whole list: those that come out the same are told apart by the file, and then by the time. */
export function titles(list) {
  const base = list.map(titleOf), same = (names) => names.map((n) => names.filter((x) => x === n).length > 1);
  const more = (names, add) => { const twice = same(names); return names.map((n, i) => (twice[i] && add(list[i]) && !n.includes(add(list[i])) ? n + ' · ' + add(list[i]) : n)); };
  return more(more(base, (p) => (p.file || '').replace(/\.(dwg|dxf|pdf)\b/gi, '')), (p) => dayTime(p.at));
}
