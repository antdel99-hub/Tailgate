// London's property lines. The city's map server doesn't let other sites' pages read it directly, so the app asks here.
// Takes only the box and the page to start from; everything else is fixed, so this can't be used to reach anything else.
export const dynamic = 'force-dynamic';

const LONDON = 'https://maps.london.ca/server/rest/services/OpenData/OpenData_BaseMaps/MapServer/53/query?';

export async function GET(request) {
  const p = new URL(request.url).searchParams, box = (p.get('geometry') || '').split(',').map(Number), from = Number(p.get('resultOffset') || 0);
  const [w, s, e, n] = box;
  if (box.length !== 4 || !box.every(Number.isFinite) || w < -81.5 || s < 42.7 || e > -81 || n > 43.2 || e <= w || n <= s || e - w > 0.3 || n - s > 0.3 || !Number.isInteger(from) || from < 0 || from > 200000)
    return Response.json({ error: 'Outside London' }, { status: 400 });
  const q = new URLSearchParams({ where: '1=1', geometry: box.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326', outFields: 'OBJECTID', orderByFields: 'OBJECTID', geometryPrecision: '6', maxAllowableOffset: '0.000001', resultOffset: String(from), resultRecordCount: '1000', f: 'geojson' });
  try {
    const r = await fetch(LONDON + q, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    if (!Array.isArray(j.features)) throw new Error('bad');
    return Response.json(j, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } });
  } catch {
    return Response.json({ error: 'London property lines unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
