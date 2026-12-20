// Suggested spots for today, from the shape of the land, Ontario's lake depth maps and what you've drawn.
// Land: Open-Meteo's free elevation data (about 90 m detail) on a grid over the area you're looking at.
// Water: Ontario's bathymetry lines (depth in metres, from the Ontario GeoHub). Not every lake is mapped.
// Each spot: { lat, lng, title, why: [reasons], score }.

const R0 = 6371008.8, rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
export const dist = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R0 * Math.asin(Math.sqrt(x)); };
export const bearing = (a, b) => { const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0])), x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1])); return (deg(Math.atan2(y, x)) + 360) % 360; };
const angle = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const DIR8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], dir8 = d => DIR8[Math.round(d / 45) % 8];
const fmtM = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';

// ---- land ----
// A square grid of n x n points, side metres wide, centred on c. Elevation comes in batches of 100.
export async function elevGrid(c, side = 2400, n = 14) {
  const dLat = side / 111320, dLng = side / (111320 * Math.cos(rad(c[0]))), pts = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) pts.push([c[0] + dLat / 2 - dLat * i / (n - 1), c[1] - dLng / 2 + dLng * j / (n - 1)]);
  const el = [];
  for (let k = 0; k < pts.length; k += 100) {
    const b = pts.slice(k, k + 100), u = 'https://api.open-meteo.com/v1/elevation?latitude=' + b.map(p => p[0].toFixed(5)).join(',') + '&longitude=' + b.map(p => p[1].toFixed(5)).join(',');
    const r = await fetch(u); if (!r.ok) throw new Error('Could not get the land shape right now.');
    el.push(...(await r.json()).elevation);
  }
  return { n, pts, el, step: side / (n - 1), at: (i, j) => el[i * n + j], p: (i, j) => pts[i * n + j] };
}
// Ridges, saddles and benches on the grid. Edges are skipped because their neighbours are unknown.
export function landforms(g) {
  const out = [], N = [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]];
  for (let i = 1; i < g.n - 1; i++) for (let j = 1; j < g.n - 1; j++) {
    const h = g.at(i, j), nb = N.map(([a, b]) => g.at(i + a, j + b)), lower = nb.filter(x => x < h - 1).length, min = Math.min(...nb);
    if (lower >= 7 && h - min > 8) { out.push({ i, j, type: 'ridge', h, rise: h - min }); continue; }
    // Saddle: lower than the ground on two opposite sides, higher than the other two opposite sides.
    for (const [[a1, b1], [a2, b2]] of [[[[-1, 0], [1, 0]], [[0, -1], [0, 1]]], [[[0, -1], [0, 1]], [[-1, 0], [1, 0]]], [[[-1, -1], [1, 1]], [[-1, 1], [1, -1]]], [[[-1, 1], [1, -1]], [[-1, -1], [1, 1]]]]) {
      const up1 = g.at(i + a1[0], j + a1[1]) - h, up2 = g.at(i + b1[0], j + b1[1]) - h, dn1 = h - g.at(i + a2[0], j + a2[1]), dn2 = h - g.at(i + b2[0], j + b2[1]);
      if (up1 > 5 && up2 > 5 && dn1 > 4 && dn2 > 4) { out.push({ i, j, type: 'saddle', h, rise: Math.min(up1, up2) }); break; }
    }
    if (out.at(-1)?.i === i && out.at(-1)?.j === j) continue;
    // Bench: nearly flat here, with a clear climb on one side and a drop on the other, two grid steps away.
    if (i >= 2 && j >= 2 && i < g.n - 2 && j < g.n - 2) {
      const gx = (g.at(i, j + 1) - g.at(i, j - 1)) / (2 * g.step), gy = (g.at(i - 1, j) - g.at(i + 1, j)) / (2 * g.step);
      const far = [[-2, 0], [2, 0], [0, -2], [0, 2]].map(([a, b]) => g.at(i + a, j + b) - h);
      if (Math.hypot(gx, gy) < .04 && Math.max(...far) > 15 && Math.min(...far) < -15) out.push({ i, j, type: 'bench', h, rise: Math.max(...far) });
    }
  }
  return out.map(f => ({ ...f, pt: g.p(f.i, f.j) }));
}
// Land spots for a game animal today. wind: degrees the wind comes from. shapes: your drawn areas and lines.
export function landSpots(key, forms, windFrom, shapes) {
  const W = windFrom != null ? dir8(windFrom) : '', back = windFrom != null ? dir8((windFrom + 180) % 360) : '';
  const want = { deer: ['Bedding area', 'Food plot', 'Trail', 'Clear-cut'], moose: ['Swamp or marsh', 'Clear-cut', 'Food plot'], bear: ['Food plot', 'Clear-cut'] }[key] || [];
  const near = shapes.filter(s => want.includes(s.type));
  const NAME = { ridge: 'Ridge top', saddle: 'Saddle', bench: 'Bench' };
  return forms.map(f => {
    let score = { ridge: 3, saddle: key === 'deer' ? 5 : 2, bench: key === 'deer' ? 4 : 2 }[f.type], why = [];
    if (f.type === 'ridge') why.push(`High point, ${Math.round(f.rise)} m above the ground around it: a wide view.`);
    if (f.type === 'saddle') why.push('Low crossing in the ridge: deer and moose cross here to save climbing.');
    if (f.type === 'bench') why.push('Flat shelf on a slope: deer travel and bed along benches.');
    if (W) why.push(`Face ${W}, into the wind, so your scent blows ${back} behind you. Watch the ${W} side.`);
    for (const s of near) {
      const d = dist(f.pt, s.c), b = bearing(f.pt, s.c);
      if (d > 900) continue;
      const upwind = windFrom != null && angle(b, windFrom) <= 55, downwind = windFrom != null && angle(b, (windFrom + 180) % 360) <= 55;
      if (upwind) { score += s.type === 'Trail' ? 3 : 5; why.push(`${s.title} (${s.type.toLowerCase()}) is ${fmtM(d)} ${dir8(b)}, upwind: animals coming from there can't smell you.`); }
      else if (downwind && s.type === 'Bedding area') { score -= 6; why.push(`Careful: ${s.title} is ${fmtM(d)} downwind, so deer bedded there may smell you.`); }
      else if (d < 300) { score += 1; why.push(`${s.title} is ${fmtM(d)} ${dir8(b)}.`); }
    }
    return { lat: f.pt[0], lng: f.pt[1], title: NAME[f.type], why, score };
  });
}

// ---- water ----
const LIO = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open01/MapServer/30/query';
// Depth lines in a box. Returns [{ depth (m, positive), pts: [[lat,lng]] }].
export async function depthLines(s, w, n, e) {
  const q = new URLSearchParams({ where: '1=1', geometry: [w, s, e, n].join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'DEPTH', outSR: '4326', maxAllowableOffset: '0.00004', f: 'geojson', resultRecordCount: '4000' });
  const r = await fetch(LIO + '?' + q); if (!r.ok) throw new Error('Could not get the lake depth map right now.');
  const j = await r.json();
  return (j.features || []).flatMap(f => { const d = Math.abs(f.properties?.DEPTH); const g = f.geometry; if (!g || !Number.isFinite(d)) return [];
    const parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []; return parts.map(c => ({ depth: d, pts: c.map(([x, y]) => [y, x]) })); });
}
// Depth in metres to look at, by species and month. ice: the lake is likely frozen.
export function targetDepth(key, month, ice) {
  const summer = month >= 6 && month <= 9, spring = month >= 4 && month <= 5;
  const T = {
    walleye: ice ? [4.5, 9] : summer ? [4.5, 9] : spring ? [1, 4] : [1.5, 6],
    smallmouth: summer ? [3, 8] : spring ? [1, 3] : [3, 9],
    largemouth: [1, 4], pike: ice ? [1.5, 5] : summer ? [3, 7] : [1, 4],
    laketrout: ice ? [10, 30] : summer ? [15, 30] : [1, 10], muskie: [2, 6], perch: [2.5, 8], ducks: [0, 1.5],
  };
  return T[key];
}
// Water spots: target-depth lines near a steep drop, small rises (humps), and the shore the wind blows into
// (or, for ducks, the sheltered shore it comes from).
export function waterSpots(key, lines, [lo, hi], windFrom) {
  if (!lines.length) return [];
  const all = lines.flatMap(l => l.pts.map(p => ({ p, d: l.depth })));
  const deep = all.reduce((a, b) => b.d > a.d ? b : a), centre = deep.p;
  const cell = .002, grid = new Map(), key2 = p => Math.round(p[0] / cell) + ',' + Math.round(p[1] / cell);
  for (const v of all) { const k = key2(v.p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  const nearby = p => { const [a, b] = [Math.round(p[0] / cell), Math.round(p[1] / cell)], o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) o.push(...(grid.get((a + i) + ',' + (b + j)) || [])); return o; };
  const cand = [];
  for (const l of lines) {
    if (l.depth < lo || l.depth > hi) continue;
    const closed = l.pts.length > 3 && dist(l.pts[0], l.pts.at(-1)) < 15, span = closed ? Math.max(...l.pts.map(p => dist(p, l.pts[0]))) : 0;
    // A small closed line is a hump when the bottom inside is shallower (or the water around it is deeper), not a hole.
    let hump = false;
    if (closed && span < 250) { const c = [l.pts.reduce((a, p) => a + p[0], 0) / l.pts.length, l.pts.reduce((a, p) => a + p[1], 0) / l.pts.length];
      const inside = all.filter(v => v.d !== l.depth && dist(c, v.p) < span * .35), outside = nearby(c).filter(v => v.d !== l.depth && dist(c, v.p) > span * .6 && dist(c, v.p) < span + 80);
      hump = inside.length ? inside.some(v => v.d < l.depth) : outside.length > 0 && outside.filter(v => v.d > l.depth).length > outside.length / 2; }
    for (let k = 0; k < l.pts.length; k += 3) {
      const p = l.pts[k]; let score = 1; const why = [`About ${Math.round(l.depth * 3.28)} ft (${l.depth} m) deep.`];
      const nb = nearby(p), deeper = nb.filter(v => v.d >= l.depth + 3).map(v => dist(p, v.p));
      const drop = deeper.length ? Math.min(...deeper) : 999;
      if (key === 'ducks') { if (drop > 90) { score += 2; why.push('Wide shallow flat: room for decoys and food for ducks.'); } }
      else if (drop < 40) { score += 4; why.push('Steep drop-off right beside it: fish hold on the edge and move up to feed.'); }
      else if (drop < 90) { score += 2; why.push('Edge of a drop-off.'); }
      if (hump && key !== 'ducks') { score += 4; why.push('A rise in the bottom (hump or shoal): a classic spot to hold fish.'); }
      if (windFrom != null && dist(p, centre) > 60) {
        const side = bearing(centre, p), to = (windFrom + 180) % 360;
        if (key === 'ducks') { if (angle(side, windFrom) <= 60) { score += 4; why.push('Sheltered shore: the wind comes from this side, so the water stays calm for birds.'); } }
        else if (['walleye', 'smallmouth', 'pike', 'muskie', 'perch'].includes(key) && angle(side, to) <= 60) { score += 4; why.push(`On the ${dir8(side)} side, where the wind blows in: baitfish get pushed here.`); }
      }
      cand.push({ lat: p[0], lng: p[1], title: key === 'ducks' ? 'Sheltered shallows' : hump ? 'Hump or shoal' : drop < 40 ? 'Drop-off' : 'Depth edge', why, score });
    }
  }
  return cand;
}
// The best few, spread at least `gap` metres apart.
export function pick(spots, max = 6, gap = 250) {
  const out = [];
  for (const s of [...spots].sort((a, b) => b.score - a.score)) { if (s.score <= 0) break; if (out.every(o => dist([o.lat, o.lng], [s.lat, s.lng]) >= gap)) out.push(s); if (out.length >= max) break; }
  return out;
}
