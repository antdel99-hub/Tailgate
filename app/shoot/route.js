// The map's "Shooting restrictions" layer: areas where shooting is banned or limited, from official map services.
// GET /shoot gives every area as one GeoJSON file, kept for 30 days. GET /shoot?at=lat,lng gives the town at that spot.
// It never marks anywhere as fine to shoot: no official map of that exists, and town bylaws also ban shooting
// within set distances of houses and roads, which can't be drawn.
export const dynamic = 'force-dynamic';

const LIO = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open03/MapServer/';
// k: no = no shooting, check = limited (check the rules first), ask = permission needed.
const PROVINCE = [
  { id: 'park', url: LIO + '4/query', fields: 'PROTECTED_AREA_NAME_ENG', name: p => p.PROTECTED_AREA_NAME_ENG, k: () => 'check', what: () => 'Provincial park' },
  { id: 'federal', url: LIO + '10/query', fields: 'OFFICIAL_NAME,PROTECTED_AREA_TYPE', name: p => p.OFFICIAL_NAME,
    k: p => /^National (Park|Urban Park)$/i.test(p.PROTECTED_AREA_TYPE || '') || /national (urban )?park/i.test(p.OFFICIAL_NAME || '') && !/historic/i.test(p.OFFICIAL_NAME || '') ? 'no' : 'check',
    what: p => p.PROTECTED_AREA_TYPE || 'Federal protected area' },
  { id: 'reserve', url: LIO + '12/query', fields: 'OFFICIAL_NAME', name: p => p.OFFICIAL_NAME, k: () => 'ask', what: () => 'First Nation reserve' },
  { id: 'townpark', url: LIO + '3/query', fields: 'OFFICIAL_NAME', name: p => p.OFFICIAL_NAME, k: () => 'no', what: () => 'Town park' },
];
// Towns that publish their firearms bylaw areas as map data. Add one here when another town does.
const TOWNS = [
  { id: 'ottawa', town: 'City of Ottawa', url: 'https://maps.ottawa.ca/arcgis/rest/services/Miscellaneous/MapServer/2/query', where: "INFO_EN='not permitted'", fields: 'INFO_EN', name: () => '',
    link: 'https://ottawa.ca/en/living-ottawa/laws-licences-and-permits/laws/laws-z/discharge-firearms-law-no-2002-344' },
  { id: 'brant', town: 'County of Brant', url: 'https://maps.brant.ca/arcgis/rest/services/PublicData/PublicBylawMap/MapServer/1/query', fields: 'AREA_NAME', name: p => p.AREA_NAME,
    link: 'https://www.brant.ca/bylaws-and-animal-services/regulatory-bylaws/firearms/' },
  { id: 'bwg', town: 'Town of Bradford West Gwillimbury', url: 'https://maps.simcoe.ca/arcgis/rest/services/BWG/Bradford_West_Gwillimbury_Public_Interactive_Map/MapServer/0/query', fields: 'Name', name: p => p.Name },
  { id: 'newtec', town: 'Town of New Tecumseth', url: 'https://maps.simcoe.ca/arcgis/rest/services/NewTecumseth/NewTecumseth_OperationalLayers_Dynamic_Public/MapServer/11/query', fields: 'COMM', name: p => p.COMM && 'Within 200 m of ' + title(p.COMM) },
];
const title = s => String(s || '').toLowerCase().replace(/(^|[\s'(-])\S/g, c => c.toUpperCase()).replace(/\b(Of|And|The)\b/g, w => w.toLowerCase()).replace(/^./, c => c.toUpperCase());

async function features(src) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const q = new URLSearchParams({ where: src.where || '1=1', outFields: src.fields, outSR: '4326', maxAllowableOffset: '0.0005', geometryPrecision: '5', f: 'geojson', resultOffset: String(from), resultRecordCount: '1000' });
    const r = await fetch(src.url + '?' + q, { cache: 'no-store', signal: AbortSignal.timeout(45000) });
    const j = await r.json();
    if (!Array.isArray(j.features)) throw new Error(src.id);
    out.push(...j.features);
    if (j.features.length < 1000) return out;
  }
}

async function town(at) {
  const [lat, lng] = at.split(',').map(Number);
  if (!(lat > 41 && lat < 57 && lng > -96 && lng < -74)) return Response.json({ error: 'Outside Ontario' }, { status: 400 });
  const q = new URLSearchParams({ geometry: `${lng.toFixed(4)},${lat.toFixed(4)}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'MUNICIPAL_NAME,UPPER_TIER_MUNICIPALITY', returnGeometry: 'false', f: 'json' });
  try {
    const j = await (await fetch(LIO + '14/query?' + q, { cache: 'no-store', signal: AbortSignal.timeout(15000) })).json();
    const a = j.features?.[0]?.attributes;
    if (!j.features) throw new Error('bad');
    return Response.json({ town: a ? title(a.MUNICIPAL_NAME) : null, upper: a?.UPPER_TIER_MUNICIPALITY ? title(a.UPPER_TIER_MUNICIPALITY) : null },
      { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=2592000' } });
  } catch {
    return Response.json({ error: 'Town lookup unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function GET(request) {
  const at = new URL(request.url).searchParams.get('at');
  if (at) return town(at);
  const all = [...PROVINCE.map(s => ({ ...s, town: null })), ...TOWNS.map(s => ({ ...s, k: () => 'no', what: () => s.town + ' firearms bylaw' }))];
  const got = await Promise.allSettled(all.map(features));
  const out = [], missing = [];
  got.forEach((g, i) => {
    const s = all[i];
    if (g.status !== 'fulfilled') { missing.push(s.town || s.id); return; }
    for (const f of g.value) {
      if (!f.geometry) continue;
      const p = f.properties || {};
      // Ontario's names come in capitals, some with the park class: "ALGONQUIN PROVINCIAL PARK (NATURAL ENVIRONMENT CLASS)".
      let n = (s.name(p) || '').trim();
      if (!s.town) n = title(n.replace(/\s*\([^)]*class\)\s*$/i, ''));
      out.push({ type: 'Feature', geometry: f.geometry, properties: { k: s.k(p), w: s.what(p), n, s: s.id, ...(s.link && { l: s.link }) } });
    }
  });
  // Without the provincial layers there is too little to be worth showing, so say so rather than show a half-empty map.
  if (PROVINCE.some((s, i) => got[i].status !== 'fulfilled')) return Response.json({ error: 'Ontario map service unavailable', missing }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  return Response.json({ type: 'FeatureCollection', copied: new Date().toISOString().slice(0, 10), missing, towns: TOWNS.map(t => ({ town: t.town, link: t.link || null })), features: out },
    { headers: { 'Cache-Control': missing.length ? 'public, max-age=3600, s-maxage=3600' : 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800' } });
}
