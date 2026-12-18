// Address suggestions while typing, from Photon: OpenStreetMap data, free, no key. Results near the given spot come first.
// What is typed is sent to photon.komoot.io.
export async function suggest(q, { lat, lng }, signal) {
  const r = await fetch('https://photon.komoot.io/api/?' + new URLSearchParams({ q, limit: '5', lang: 'en', lat: lat.toFixed(3), lon: lng.toFixed(3) }), { signal });
  if (!r.ok) throw new Error('Address search failed');
  return (await r.json()).features.map(({ geometry: { coordinates: [x, y] }, properties: p }) => ({
    lat: y, lng: x,
    label: [p.name, [p.housenumber, p.street].filter(Boolean).join(' '), p.city || p.town || p.village || p.county, p.state, p.country !== 'Canada' && p.country]
      .filter((s, i, a) => s && a.indexOf(s) === i).join(', '),
  }));
}
