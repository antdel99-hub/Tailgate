// Suggested spots for today, from the shape of the land, Ontario's lake depth maps and what you've drawn.
// Land: a grid over the area you're looking at, from the open Terrain Tiles (Canada's own elevation maps, no limit on
// lookups), with Open-Meteo's elevation data as the backup.
// Water: Ontario's bathymetry lines (depth in metres, from the Ontario GeoHub). Not every lake is mapped.
// Each spot: { lat, lng, title, why: [reasons], score }.

const R0 = 6371008.8, rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
export const dist = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R0 * Math.asin(Math.sqrt(x)); };
export const bearing = (a, b) => { const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0])), x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1])); return (deg(Math.atan2(y, x)) + 360) % 360; };
const angle = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const DIR8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], dir8 = d => DIR8[Math.round(d / 45) % 8];
const fmtM = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';

// The map services drop a request now and then, or sit on one for half a minute and answer the next at once. So: ask
// again after 5 seconds without an answer (or right after a failure), use whichever comes first, give up after 30.
function get(u, read) {
  return new Promise((ok, no) => {
    const stop = new AbortController(), timers = []; let asked = 0, failed = 0;
    const end = (f, x) => { timers.forEach(clearTimeout); f(x); stop.abort(); };
    const ask = async () => {
      if (asked >= 3) return;
      asked++;
      try {
        const r = await fetch(u, { signal: stop.signal });
        if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
        end(ok, await read(r));
      } catch (x) { failed++; if (x.status >= 400 && x.status < 500 || failed >= 3) end(no, x); else timers.push(setTimeout(ask, 800)); }
    };
    ask(); timers.push(setTimeout(ask, 5000), setTimeout(ask, 14000), setTimeout(() => end(no, new Error('No answer')), 30000));
  });
}
// The last few areas looked up, so the next species over the same ground doesn't wait for the same map again.
const recent = new Map();
function once(k, load) {
  if (!recent.has(k)) { if (recent.size >= 8) recent.delete(recent.keys().next().value); const p = load(); recent.set(k, p); p.catch(() => recent.delete(k)); }
  return recent.get(k);
}
// Ontario's map server can report an error inside a normal-looking answer. Without this check it reads as "nothing here".
const features = async r => { const j = await r.json(); if (j.error || !Array.isArray(j.features)) throw new Error('Map service error'); return j.features; };

// ---- land ----
// Heights from Terrain Tiles: picture tiles where the colour of each pixel is its height. Each point is the average of
// about 65 m of ground, so small bumps don't count as ridges.
const TZ = 13, tiles = new Map();
function tile(x, y) {
  const k = x + '/' + y;
  if (!tiles.has(k)) {
    if (tiles.size >= 24) tiles.delete(tiles.keys().next().value);
    const p = get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${TZ}/${k}.png`, r => r.blob()).then(async b => {
      const img = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, 256, 256).data;
    });
    tiles.set(k, p); p.catch(() => tiles.delete(k));
  }
  return tiles.get(k);
}
async function tileHeights(pts) {
  const N = 2 ** TZ * 256, px = pts.map(([la, ln]) => [Math.floor((ln + 180) / 360 * N), Math.floor((1 - Math.log(Math.tan(rad(la)) + 1 / Math.cos(rad(la))) / Math.PI) / 2 * N)]);
  const need = new Map();
  for (const [x, y] of px) for (const a of [-2, 2]) for (const b of [-2, 2]) { const i = (x + a) >> 8, j = (y + b) >> 8; need.set(i + '/' + j, [i, j]); }
  const got = new Map(await Promise.all([...need].map(async ([k, [i, j]]) => [k, await tile(i, j)])));
  const el = px.map(([x, y]) => {
    let sum = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const X = x + a, Y = y + b, d = got.get((X >> 8) + '/' + (Y >> 8)), k = ((Y & 255) * 256 + (X & 255)) * 4;
      sum += d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768;
    }
    return sum / 25;
  });
  // Some privacy settings scramble pixels read back from a picture. Nowhere in Ontario is outside this range.
  if (el.some(h => !(h > -200 && h < 1000))) throw new Error('Heights look wrong');
  return el;
}
// A square grid of n x n points, side metres wide, centred on c. Elevation comes in batches of 100.
export async function elevGrid(c, side = 2400, n = 14, onWait) {
  const dLat = side / 111320, dLng = side / (111320 * Math.cos(rad(c[0]))), pts = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) pts.push([c[0] + dLat / 2 - dLat * i / (n - 1), c[1] - dLng / 2 + dLng * j / (n - 1)]);
  try { return gridOf({ n, pts, el: await tileHeights(pts), step: side / (n - 1) }); } catch { /* use the backup below */ }
  const el = [], ask = u => get(u, r => r.json()).then(j => j.elevation, x => { if (x.status === 429) return null; throw new Error('Could not get the land shape right now.'); });
  for (let k = 0; k < pts.length; k += 100) {
    const b = pts.slice(k, k + 100), u = 'https://api.open-meteo.com/v1/elevation?latitude=' + b.map(p => p[0].toFixed(5)).join(',') + '&longitude=' + b.map(p => p[1].toFixed(5)).join(',');
    let r = await ask(u);
    // The free service allows about 600 points a minute. When saving a bigger area, wait out the minute once.
    if (!r && onWait) { onWait(); await new Promise(ok => setTimeout(ok, 61000)); r = await ask(u); }
    if (!r) throw new Error('Too many land shape lookups just now. Try again in a few minutes.');
    el.push(...r);
  }
  return gridOf({ n, pts, el, step: side / (n - 1) });
}
// A grid from its saved numbers (offline areas keep only these).
export const gridOf = ({ n, pts, el, step }) => ({ n, pts, el, step, at: (i, j) => el[i * n + j], p: (i, j) => pts[i * n + j] });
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
export const depthLines = (...box) => once('depth' + box, () => loadDepths(...box));
async function loadDepths(s, w, n, e) {
  const q = new URLSearchParams({ where: '1=1', geometry: [w, s, e, n].join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'DEPTH', outSR: '4326', maxAllowableOffset: '0.00004', f: 'geojson', resultRecordCount: '4000' });
  const fs = await get(LIO + '?' + q, features).catch(() => { throw new Error('Could not get the lake depth map right now.'); });
  return fs.flatMap(f => { const d = Math.abs(f.properties?.DEPTH); const g = f.geometry; if (!g || !Number.isFinite(d)) return [];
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

// ---- land cover, for geese, grouse and turkey ----
// Ontario's open map layers: wooded areas, waterbodies, wetlands, roads and forest access roads. Anything not wooded,
// wet or built-up is treated as open ground (a field or clearing). Cells are 100 m.
const LIOB = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/';
async function lio(svc, layer, [s, w, n, e], fields, off = '0.0002') {
  const q = new URLSearchParams({ where: '1=1', geometry: [w, s, e, n].join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: fields, outSR: '4326', maxAllowableOffset: off, f: 'geojson', resultRecordCount: '2000' });
  const fs = await get(LIOB + svc + '/MapServer/' + layer + '/query?' + q, features).catch(() => { throw new Error('Could not get the land cover map right now.'); });
  return fs.filter(f => f.geometry);
}
const flip = c => c.map(([x, y]) => [y, x]);
const polys = fs => fs.flatMap(f => { const g = f.geometry, p = f.properties || {}; const list = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return list.map(rings => ({ p, rings: rings.map(flip) })); });
const lines = fs => fs.flatMap(f => { const g = f.geometry; return (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []).map(flip); });
// Everything needed for one box, small enough to keep on the phone for offline use.
export const landCover = box => once('cover' + box, () => loadCover(box));
async function loadCover(box) {
  const [wood, water, wet, roads, froads] = await Promise.all([
    lio('LIO_Open07', 29, box, 'OGF_ID'), lio('LIO_Open01', 25, box, 'OFFICIAL_NAME_LABEL,SYSTEM_CALCULATED_AREA'), lio('LIO_Open01', 15, box, 'WETLAND_TYPE'),
    lio('LIO_Open09', 0, box, 'OGF_ID', '0.0001'), lio('LIO_Open09', 18, box, 'OGF_ID', '0.0001')]);
  const round = a => a.map(r => r.map(([y, x]) => [+y.toFixed(5), +x.toFixed(5)]));
  return { wood: polys(wood).map(x => round(x.rings)), wet: polys(wet).map(x => round(x.rings)),
    water: polys(water).map(x => ({ name: x.p.OFFICIAL_NAME_LABEL || '', area: x.p.SYSTEM_CALCULATED_AREA || 0, rings: round(x.rings) })),
    roads: round(lines(roads)), froads: round(lines(froads)) };
}
// Cell codes: 0 open, 1 wooded, 2 wetland, 3 water.
function raster(box, cover, cellM = 100) {
  const [s, w, n, e] = box, dLat = cellM / 111320, dLng = cellM / (111320 * Math.cos(rad((s + n) / 2)));
  const R = Math.max(1, Math.round((n - s) / dLat)), C = Math.max(1, Math.round((e - w) / dLng));
  const G = { s, w, n, e, R, C, dLat, dLng, cellM, cls: new Uint8Array(R * C), big: new Int16Array(R * C).fill(-1), road: new Float32Array(R * C), froad: new Uint8Array(R * C),
    ll: (i, j) => [n - (i + .5) * dLat, w + (j + .5) * dLng], ij: p => [Math.floor((n - p[0]) / dLat), Math.floor((p[1] - w) / dLng)] };
  const fill = (rings, f) => { let lo = 90, hi = -90; for (const r of rings) for (const p of r) { if (p[0] < lo) lo = p[0]; if (p[0] > hi) hi = p[0]; }
    for (let i = Math.max(0, Math.floor((n - hi) / dLat)); i <= Math.min(R - 1, Math.ceil((n - lo) / dLat)); i++) { const lat = n - (i + .5) * dLat, xs = [];
      for (const r of rings) for (let k = 0, m = r.length; k < m; k++) { const a = r[k], b = r[(k + 1) % m]; if ((a[0] > lat) !== (b[0] > lat)) xs.push(a[1] + (lat - a[0]) / (b[0] - a[0]) * (b[1] - a[1])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let j = Math.max(0, Math.ceil((xs[k] - w) / dLng - .5)); j <= Math.min(C - 1, Math.floor((xs[k + 1] - w) / dLng - .5)); j++) f(i * C + j); } };
  for (const r of cover.wood) fill(r, c => G.cls[c] = 1);
  for (const r of cover.wet) fill(r, c => G.cls[c] = 2);
  cover.water.forEach((x, id) => fill(x.rings, c => { G.cls[c] = 3; if (x.area >= 50000) G.big[c] = id; }));
  // Road length per cell, from points every 20 m along each road.
  const along = (ls, f) => { for (const l of ls) for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], d = dist(a, b), m = Math.max(1, Math.round(d / 20));
    for (let t = 0; t < m; t++) { const p = [a[0] + (b[0] - a[0]) * t / m, a[1] + (b[1] - a[1]) * t / m], [i, j] = G.ij(p); if (i >= 0 && j >= 0 && i < R && j < C) f(i * C + j, d / m); } } };
  along(cover.roads, (c, d) => G.road[c] += d); along(cover.froads, (c, d) => { G.road[c] += d; G.froad[c] = 1; });
  // Built-up: lots of road nearby (a town or a subdivision), over 2.5 km of road within 250 m.
  G.built = new Uint8Array(R * C);
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { let sum = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const y = i + a, x = j + b; if (y >= 0 && x >= 0 && y < R && x < C) sum += G.road[y * C + x]; } if (sum > 2500) G.built[i * C + j] = 1; }
  return G;
}
// Distance in cells to the nearest cell that passes test, and which one (breadth-first, 8 neighbours).
function near(G, test) {
  const D = new Float32Array(G.R * G.C).fill(Infinity), src = new Int32Array(G.R * G.C).fill(-1), q = [];
  for (let c = 0; c < D.length; c++) if (test(c)) { D[c] = 0; src[c] = c; q.push(c); }
  for (let h = 0; h < q.length; h++) { const c = q[h], i = Math.floor(c / G.C), j = c % G.C;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const y = i + a, x = j + b; if ((a || b) && y >= 0 && x >= 0 && y < G.R && x < G.C) { const n = y * G.C + x, d = D[c] + (a && b ? 1.41 : 1); if (d < D[n]) { D[n] = d; src[n] = src[c]; q.push(n); } } } }
  return { D, src };
}
// Fields: groups of open cells that aren't built-up, 3 ha or more. Roads split them, the way concession roads bound real fields.
function fields(G) {
  const id = new Int32Array(G.R * G.C).fill(-1), out = [];
  for (let c0 = 0; c0 < id.length; c0++) { if (id[c0] >= 0 || G.cls[c0] !== 0 || G.built[c0] || G.road[c0]) continue;
    const cells = [c0]; id[c0] = out.length;
    for (let h = 0; h < cells.length; h++) { const c = cells[h], i = Math.floor(c / G.C), j = c % G.C;
      for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const y = i + a, x = j + b, n = y * G.C + x; if (y >= 0 && x >= 0 && y < G.R && x < G.C && id[n] < 0 && G.cls[n] === 0 && !G.built[n] && !G.road[n]) { id[n] = out.length; cells.push(n); } } }
    out.push(cells); }
  return { id, list: out.map((cells, k) => ({ k, cells, ha: cells.length * G.cellM * G.cellM / 1e4 })).filter(f => f.ha >= 3) };
}
const nb4 = (G, c) => { const i = Math.floor(c / G.C), j = c % G.C; return [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => [i + a, j + b]).filter(([y, x]) => y >= 0 && x >= 0 && y < G.R && x < G.C).map(([y, x]) => y * G.C + x); };
const inBox = (p, [s, w, n, e]) => p[0] >= s && p[0] <= n && p[1] >= w && p[1] <= e;

// Geese: fields near big water (where they roost), with the blind on the upwind edge.
export function geeseSpots(box, cover, windFrom, shapes) {
  const G = raster(box, cover), F = fields(G), W = near(G, c => G.big[c] >= 0), out = [];
  const ux = windFrom != null ? Math.sin(rad(windFrom)) : 0, uy = windFrom != null ? Math.cos(rad(windFrom)) : 0;
  for (const f of F.list) {
    let best = f.cells[0], bv = -Infinity, wd = Infinity, wsrc = -1;
    for (const c of f.cells) { const i = Math.floor(c / G.C), j = c % G.C, inner = nb4(G, c).every(n => F.id[n] === f.k), v = (j * ux - i * uy) + (inner ? 0 : -.5);
      if (v > bv) { bv = v; best = c; } if (W.D[c] < wd) { wd = W.D[c]; wsrc = W.src[c]; } }
    if (windFrom == null) best = f.cells[Math.floor(f.cells.length / 2)];
    const p = G.ll(Math.floor(best / G.C), best % G.C), why = [`Open ground, ${f.ha > 150 ? 'over 150' : 'about ' + Math.round(f.ha)} ha: likely a field or clearing. Make sure you can hunt it.`];
    let score = f.ha >= 10 ? 4 : f.ha >= 5 ? 3 : 1;
    if (wsrc >= 0 && wd * G.cellM < 4000) { const wp = G.ll(Math.floor(wsrc / G.C), wsrc % G.C), x = cover.water[G.big[wsrc]], d = dist(p, wp);
      score += d < 1200 ? 5 : d < 2500 ? 3 : 1; why.push(`${x?.name || 'Open water'} is ${fmtM(d)} ${dir8(bearing(p, wp))}: geese roost on the water and fly out to feed in fields, morning and late afternoon.`); }
    if (windFrom != null) why.push(`Set up on the ${dir8(windFrom)} edge with the wind at your back. Geese land into the wind, so they come in over decoys spread ${dir8((windFrom + 180) % 360)} of you.`);
    if (inBox(p, box)) out.push({ lat: p[0], lng: p[1], title: 'Field blind', why, score });
  }
  for (const s of shapes.filter(s => s.type === 'Food plot')) out.push({ lat: s.c[0], lng: s.c[1], title: 'Your food plot', why: [`${s.title}: a field you drew. Geese feed on cut grain and fresh green shoots.`], score: 5 });
  return out;
}
// Grouse: forest roads and trails, and forest edges, best near wetlands, clearings and clear-cuts.
export function grouseSpots(box, cover, shapes) {
  const G = raster(box, cover), WET = near(G, c => G.cls[c] === 2), OPEN = near(G, c => G.cls[c] === 0 && !G.built[c] && !G.road[c]), BUILT = near(G, c => G.built[c]), out = [];
  const cuts = shapes.filter(s => s.type === 'Clear-cut');
  for (let c = 0; c < G.cls.length; c++) {
    if (G.cls[c] !== 1 || BUILT.D[c] < 3) continue;
    const i = Math.floor(c / G.C), j = c % G.C, road = G.road[c] > 0, edge = !road && nb4(G, c).some(n => G.cls[n] === 0 && !G.built[n] && !G.road[n]);
    if (!road && !edge) continue;
    if (!road && (i + j) % 2) continue;
    const p = G.ll(i, j), why = []; let score;
    if (road) { score = 3; why.push(G.froad[c] ? 'Forest access road: grouse come out on quiet bush roads to pick up grit and feed along the edges.' : 'Road or trail through the woods: grouse feed along the edges and pick up grit.'); }
    else { score = 2; why.push('Edge of the woods beside open ground: the thick young growth along edges holds grouse.'); }
    if (WET.D[c] * G.cellM <= 200) { score += 3; why.push(`Wetland ${fmtM(Math.max(50, WET.D[c] * G.cellM))} away: alders and thick cover along wet ground.`); }
    if (road && OPEN.D[c] * G.cellM <= 150) { score += 1; why.push('Opening close by: more edge and young growth.'); }
    for (const s of cuts) { const d = dist(p, s.c); if (d < 500) { score += 4; why.push(`${s.title} (clear-cut) is ${fmtM(d)} ${dir8(bearing(p, s.c))}: young regrowth is prime grouse cover.`); break; } }
    out.push({ lat: p[0], lng: p[1], title: road ? 'Bush road' : 'Forest edge', why, score });
  }
  return out;
}
// Turkey: field edges against the woods, best below a ridge where they roost; and wooded ridges near fields.
export function turkeySpots(box, cover, forms, shapes) {
  const G = raster(box, cover), F = fields(G), ok = new Set(F.list.map(f => f.k)), FIELD = near(G, c => ok.has(F.id[c])), out = [];
  const ridges = forms.filter(f => f.type === 'ridge' || f.type === 'bench');
  for (let c = 0; c < G.cls.length; c++) {
    if (!ok.has(F.id[c]) || !nb4(G, c).some(n => G.cls[n] === 1)) continue;
    const p = G.ll(Math.floor(c / G.C), c % G.C), why = ['Field edge against the woods: turkeys feed and strut in the open and slip back to cover along edges. Sit with your back to a tree wider than your shoulders.'];
    let score = 2; const f = F.list.find(f => f.k === F.id[c]); if (f.ha >= 5) score += 1;
    let rb = null, rd = Infinity; for (const r of ridges) { const d = dist(p, r.pt); if (d < rd) { rd = d; rb = r; } }
    if (rb && rd < 700) { score += 4; why.push(`${rb.type === 'ridge' ? 'Ridge' : 'Bench'} ${fmtM(rd)} ${dir8(bearing(p, rb.pt))}: turkeys roost in big trees on high ground and fly down to fields at first light.`); }
    out.push({ lat: p[0], lng: p[1], title: 'Field edge', why, score });
  }
  for (const r of ridges) { if (r.type !== 'ridge') continue; const [i, j] = G.ij(r.pt); if (i < 0 || j < 0 || i >= G.R || j >= G.C || G.cls[i * G.C + j] !== 1) continue;
    const fd = FIELD.D[i * G.C + j] * G.cellM; if (fd > 600) continue;
    out.push({ lat: r.pt[0], lng: r.pt[1], title: 'Roost ridge', why: [`Wooded ridge, ${Math.round(r.rise)} m above the ground around it: a likely roost.`, `Open ground ${fmtM(Math.max(100, fd))} away, where they go at first light. Set up between the two, well before sunrise, without getting close to the roost.`], score: 5 }); }
  for (const s of shapes.filter(s => s.type === 'Food plot')) out.push({ lat: s.c[0], lng: s.c[1], title: 'Your food plot', why: [`${s.title}: a field you drew. Turkeys feed and strut in openings like this.`], score: 4 });
  return out;
}
