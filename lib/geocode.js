// Address suggestions while typing, from Natural Resources Canada's free geolocation service (Canada only, no key).
// It matches whole words, so the best matches show once a word is finished, best match first.
// What is typed is sent to geolocator.api.geo.ca.
export async function suggest(q, signal) {
  const r = await fetch('https://www.geolocator.api.geo.ca/geolocation/en/locate?' + new URLSearchParams({ q }), { signal });
  if (!r.ok) throw new Error('Address search failed');
  return (await r.json())
    .map(x => { const [b0, b1, b2, b3] = x.bbox || [], [lng, lat] = x.geometry?.coordinates || [(b0 + b2) / 2, (b1 + b3) / 2]; return { label: x.title, lat, lng }; })
    .filter(p => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 5);
}

// The nearest town for a spot, for saying where the weather is from. BigDataCloud's free client lookup (no key).
// Kept on this device by spot, so each place is only looked up once.
export async function placeAt(lat, lng) {
  const k = 'tg.place.' + lat.toFixed(2) + ',' + lng.toFixed(2);
  try { const c = localStorage.getItem(k); if (c) return c; } catch {}
  const r = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?' + new URLSearchParams({ latitude: lat.toFixed(3), longitude: lng.toFixed(3), localityLanguage: 'en' }));
  if (!r.ok) throw new Error('No place name');
  const j = await r.json(), town = j.city || j.locality, prov = j.principalSubdivision;
  const n = [town, prov].filter(Boolean).join(', ');
  if (!n) throw new Error('No place name');
  try { localStorage.setItem(k, n); } catch {}
  return n;
}
