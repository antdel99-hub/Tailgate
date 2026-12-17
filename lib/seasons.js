// Turns the official tables into "what is open in this zone on this day".
import { huntTables as H, birdTables as B, splitUnits, fishTables } from './season-tables.js';

const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
export const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
const ymd = (y, m, d) => iso(new Date(y, m - 1, d));
const nextDay = s => { const [y, m, d] = s.split('-').map(Number); return ymd(y, m, d + 1); };

// "53-67" covers 53A, 53B and 60. "69A" covers 69A1 to 69A3. "63A" covers only 63A.
export function unitMatch(list, zone) {
  const num = parseInt(zone, 10);
  for (const raw of list.split(',')) {
    const m = raw.replace(/\+/g, '').trim().match(/^(\d+)([A-Z]\d?)?(?:-(\d+))?(?:\*(\d+))?$/);
    if (!m) throw new Error('Bad unit ' + raw);
    if (m[2] ? zone === m[1] + m[2] || (m[2].length === 1 && zone.startsWith(m[1] + m[2])) : num >= +m[1] && num <= +(m[3] || m[1])) return { note: m[4] || '' };
  }
  return null;
}
// Season years: provincial tables run April to March, federal bird tables August to July.
const day = (t, from, end) => {
  if (/last day of Feb/.test(t)) return ymd(2027, 3, 0);
  const [m, d] = t.trim().split(' ');
  if (!MON[m] || !+d) throw new Error('Bad date ' + t);
  return ymd(MON[m] >= from ? 2026 : 2027, MON[m], +d);
};
const spans = (s, from) => s === 'All year' ? [['2026-04-01', '2027-03-31']] : s.split('+').map(p => p.split(' to ').map(t => day(t, from)));
const tidy = s => s.replace(/\bfive\b/g, '5').replace(/\bthree\b/g, '3').replace(/\btwo\b/g, '2').replace(/\bfour\b/g, '4').replace(/,(?=\S)/g, ', ');

const CTRL = { '': 'Controlled hunt: shotgun, muzzle-loader or bow', 3: 'Controlled hunt: gun or bow', 4: 'Controlled hunt: muzzle-loader or bow', 5: 'Controlled hunt: shotgun or muzzle-loader', 6: 'Controlled hunt: muzzle-loader only' };
const same = t => () => t;
// [group, species, [[table, method label by footnote]], extra note by zone, always list it]
const SPECIES = [
  ['Big game', 'White-tailed deer', [[H.deerBow, same('Bow only')], [H.deerGun, n => n === '1' ? 'Shotgun, muzzle-loader or bow, no rifles' : 'Gun or bow'], [H.deerMuzzle, same('Muzzle-loader or bow')], [H.deerControlled, n => CTRL[n]]], z => z === '54' ? 'Not in the parts of WMU 54 inside Algonquin Park.' : '', true],
  ['Big game', 'Moose', [[H.mooseBow, same('Bow only')], [H.mooseGun, same('Gun or bow')], [H.mooseMuzzle, same('Muzzle-loader or bow')], [H.mooseControlled, same('Limited hunter numbers, special rules apply')]], same('You need the moose tag for that season and method.'), true],
  ['Big game', 'Black bear', [[H.bearSpring, n => 'Spring' + (n === '1' ? ', bow or muzzle-loader only' : '')], [H.bearFall, n => 'Fall' + (n === '3' ? ', bow or muzzle-loader only' : '')]], z => (z === '82A' ? 'Only in the geographic townships of Keppel and Sarawak. ' : z === '84' ? 'Only in the geographic township of Amabel. ' : '') + 'In spring, no cubs or females with cubs.', true],
  ['Big game', 'Elk', [[H.elk, same('Tag required')]], same('Limited tags. Check the official elk page before you plan on it.'), false],
  ['Big game', 'Wild turkey', [[H.turkeySpring, same('Spring, shotgun or bow')], [H.turkeyFallBow, same('Fall, bow only')], [H.turkeyFall, same('Fall, shotgun or bow')]], same('Spring: 1 bearded turkey per tag, up to 2 tags, never 2 in one day, hunting ends at 7 p.m. Fall: 1 turkey.'), true],
  ['Predators and furbearers', 'Wolf and coyote', [[H.wolf, same('')]], (z, n) => (unitMatch(H.wolf.split('\n')[0].split(';')[0], z) ? 'Wolf/coyote tag required. ' : '') + (n === '1' ? 'Closed all year in some townships in this unit. Check the official list.' : ''), false],
  ['Predators and furbearers', 'Red fox and skunk', [[H.fox, same('')]]], ['Predators and furbearers', 'Arctic fox', [[H.arcticFox, same('')]]],
  ['Predators and furbearers', 'Raccoon and opossum', [[H.raccoon, same('')]]], ['Predators and furbearers', 'Weasel', [[H.weasel, same('')]]],
  ['Small game', 'Ruffed and spruce grouse', [[H.grouse, same('')]]], ['Small game', 'Ruffed grouse', [[H.ruffed, same('')]], same('No spruce grouse season here.')],
  ['Small game', 'Sharp-tailed grouse', [[H.sharptail, same('')]]], ['Small game', 'Ptarmigan', [[H.ptarmigan, same('')]]],
  ['Small game', 'Snowshoe hare', [[H.hare, same('')]]], ['Small game', 'Cottontail and European hare', [[H.cottontail, same('')]]],
  ['Small game', 'Gray (black) and fox squirrel', [[H.squirrel, same('')]]], ['Small game', 'Ring-necked pheasant', [[H.pheasant, same('')]], same('No rifles.')],
  ['Small game', 'Gray (Hungarian) partridge', [[H.partridge, same('')]]], ['Small game', 'Double-crested cormorant', [[H.cormorant, same('')]], same('Shotgun with non-toxic shot only.')],
  ['Small game', 'Bullfrog', [[H.bullfrog, same('')]]],
];
const BIRDS = [['Ducks', B.ducks, 'No harlequin ducks.'], ['Canada and cackling geese', B.canada], ["Snow and Ross's geese", B.snow], ['Other geese', B.otherGeese], ['Woodcock', B.woodcock], ['Snipe', B.snipe], ['Rails, coots and gallinules', B.rails], ['Mourning dove', B.dove], ['Sandhill crane', B.crane]];

function rows(table, zone, from) {
  const out = [];
  for (const line of table.split('\n')) {
    const [units, when, limit = ''] = line.split(';'), hit = unitMatch(units, zone);
    if (hit) for (const [a, b] of spans(when, from)) out.push({ from: a, to: b, note: hit.note, limit, all: when === 'All year' });
  }
  return out;
}
function huntSpecies(zone) {
  const out = [];
  for (const [g, n, tables, extra, always] of SPECIES) {
    const w = []; let limit = '', foot = '';
    for (const [t, label] of tables) for (const r of rows(t, zone, 4)) { w.push({ from: r.from, to: r.to, label: r.all ? 'All year' : label(r.note), all: r.all }); limit ||= r.limit; foot ||= r.note; }
    if (!w.length && !always) continue;
    w.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
    out.push({ g, n, w, until: '2027-03-31', k: [n === 'Bullfrog' ? '10 a day, 10 in possession.' : limit && tidy(limit) + '.', w.length && extra ? extra(zone, foot) : ''].filter(Boolean).join(' ') });
  }
  const g = 'Waterfowl and migratory birds';
  if (unitMatch(splitUnits, zone)) out.push({ g, n: 'All migratory birds', w: [], split: true, until: '2027-07-31', k: 'This unit is split between two federal hunting districts with different dates. Check the federal summary for your side of it.' });
  else for (const [n, t, extra] of BIRDS) {
    const r = rows(t, zone, 8); if (!r.length) continue;
    const one = new Set(r.map(x => x.limit)).size === 1;
    out.push({ g, n, w: r.map(x => ({ from: x.from, to: x.to, label: one ? '' : x.limit })).sort((a, b) => a.from.localeCompare(b.from)), until: '2027-07-31', k: [one ? r[0].limit + '.' : '', extra].filter(Boolean).join(' ') });
  }
  return out;
}

// "third Sunday in Mar", "Friday before 4th Sat in Apr", "Labour Day", "Sep 30"
function fishDay(t, y) {
  t = t.trim();
  const before = /^Friday before /.test(t); if (before) t = t.slice(14);
  const n = t.match(/^(1st|2nd|3rd|4th|third) (Sat|Sunday) in (\w{3})$/), k = { '1st': 1, '2nd': 2, '3rd': 3, third: 3, '4th': 4 };
  const nth = (i, wd, m) => 1 + (wd - new Date(y, m - 1, 1).getDay() + 7) % 7 + 7 * (i - 1);
  if (t === 'Labour Day') return ymd(y, 9, nth(1, 1, 9));
  if (n) return ymd(y, MON[n[3]], nth(k[n[1]], n[2] === 'Sat' ? 6 : 0, MON[n[3]]) - (before ? 1 : 0));
  const [m, d] = t.split(' '); if (before || !MON[m] || !+d) throw new Error('Bad fishing date ' + t);
  return ymd(y, MON[m], +d);
}
const FISH = {};
for (const block of fishTables.split('@').slice(1)) {
  const [z, ...l] = block.split('\n').filter(Boolean);
  FISH[z.trim()] = l.map(line => { const [, n, when, lim = ''] = line.match(/^([^~]+)~([^^]*)(?:\^(.*))?$/); return { n: n.replace(/ combined$/, ''), when, lim }; });
}
function fishSpecies(zone, year) {
  return (FISH[zone] || []).map(({ n, when, lim }) => {
    const all = when === 'open all year', none = /^S-0 and C-0$/.test(lim), w = [];
    if (all) w.push({ from: year + '-01-01', to: year + 1 + '-12-31', label: '', all });
    else if (when !== 'closed all year') for (const y of [year, year + 1]) for (const p of when.split(' and ')) {
      const [a, b] = p.split(' to ').map(t => fishDay(t, y)), last = w.at(-1);
      if (last && nextDay(last.to) === a) last.to = b; else w.push({ from: a, to: b, label: '' });
    }
    return { n, w, none, until: '2027-12-31', k: none ? 'None may be kept.' : lim && 'Limit: ' + tidy(lim.replace(/residents~/g, 'residents: ').replace(/~\^?/g, '. ')) + '.' };
  });
}

const SRC = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/';
export const zoneName = s => String(s).replace('-', ''); // the map layer writes 69A-1, the rules write 69A1
export const seasons = {
  hunt: {
    name: 'Wildlife Management Unit', short: 'WMU', file: '/zones/wmu', field: 'OFFICIAL_NAME', service: SRC + 'LIO_Open05/MapServer/5/query', labelZoom: 7, species: huntSpecies,
    zones: '1A,1B,1C,1D,2,3,4,5,6,7A,7B,8,9A,9B,10,11A,11B,11C,12A,12B,13,14,15A,15B,16A,16B,16C,17,18A,18B,19,20,21A,21B,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43A,43B,44,45,46,47,48,49,50,51,53A,53B,54,55A,55B,56,57,58,59,60,61,62,63A,63B,64A,64B,65,66A,66B,67,68A,68B,69A1,69A2,69A3,69B,70,71,72A,72B,73,74A,74B,75,76A,76B,76C,76D,76E,77A,77B,77C,78A,78B,78C,78D,78E,79C,79D,80,81A,81B,82A,82B,82C,83A,83B,83C,84,85A,85B,85C,86A,86B,87A,87B,87C,87D,87E,88,89A,89B,90A,90B,91A,91B,92A,92B,92C,92D,93A,93B,93C,94A,94B,95'.split(','),
    links: () => [['Ontario hunting summary', 'https://www.ontario.ca/document/ontario-hunting-regulations-summary'], ['Migratory bird summary', 'https://www.canada.ca/en/environment-climate-change/services/migratory-game-bird-hunting/regulations-provincial-territorial-summaries/ontario.html'], ['Official WMU maps', 'https://www.ontario.ca/page/find-wildlife-management-unit-wmu-map']],
    foot: 'Ontario resident dates. You also need the right licence and tag. Sunday gun hunting is only allowed in some municipalities south of the French and Mattawa rivers, parks have their own rules, and a small game licence is not valid June 16 to August 31 in northern and parts of central Ontario.',
  },
  fish: {
    starts: '2027-01-01', name: 'Fisheries Management Zone', short: 'FMZ', file: '/zones/fmz', field: 'FISHERIES_MANAGEMENT_ZONE_ID', service: SRC + 'LIO_Open07/MapServer/14/query', labelZoom: 5, species: fishSpecies,
    zones: Object.keys(FISH),
    links: z => [[`Zone ${z} rules`, 'https://www.ontario.ca/document/ontario-fishing-regulations-summary/fisheries-management-zone-' + z]],
    foot: 'S is a sport licence, C is a conservation licence. All trout and salmon together: 5 a day on S, 2 on C. These are the zone-wide rules from the 2027 summary. Some lakes and rivers have their own seasons, limits, bait rules or no-fishing sanctuaries, so check yours on the zone page.',
  },
};
