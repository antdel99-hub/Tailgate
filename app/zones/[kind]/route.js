import { seasons } from '../../../lib/seasons';

// Zone boundaries from the Ontario government's open map service, simplified for a phone and kept for 30 days.
const KIND = { wmu: seasons.hunt, fmz: seasons.fish };

export async function GET(_request, { params }) {
  const { kind } = await params;
  if (!Object.hasOwn(KIND, kind)) return new Response('Not found', { status: 404 });
  const { service, field } = KIND[kind];
  const q = new URLSearchParams({ where: '1=1', outFields: field, outSR: '4326', geometryPrecision: '3', maxAllowableOffset: '0.004', f: 'geojson' });
  try {
    const r = await fetch(service + '?' + q, { next: { revalidate: 2592000 }, signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    if (!j.features?.length) throw new Error('no zones');
    return Response.json(j, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=2592000' } });
  } catch {
    return Response.json({ error: 'Zone map unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
