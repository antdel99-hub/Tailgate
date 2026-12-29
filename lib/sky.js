// Sun, moon and feeding times for a spot and a day, worked out on the phone (no service needed).
// Sun times follow the NOAA formulas, good to about a minute in Ontario.
const R = Math.PI / 180;
const jd = d => d / 864e5 + 2440587.5;

// Sunrise and sunset for the day containing `date` (local), as Date objects. null when the sun doesn't rise or set.
export function sun(lat, lng, date = new Date()) {
  const noonLocal = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const n = Math.round(jd(noonLocal) - 2451545 + 0.0008);
  const Js = n - lng / 360, M = (357.5291 + 0.98560028 * Js) % 360;
  const C = 1.9148 * Math.sin(M * R) + 0.02 * Math.sin(2 * M * R) + 0.0003 * Math.sin(3 * M * R);
  const lam = (M + C + 180 + 102.9372) % 360;
  const Jt = 2451545 + Js + 0.0053 * Math.sin(M * R) - 0.0069 * Math.sin(2 * lam * R);
  const dec = Math.asin(Math.sin(lam * R) * Math.sin(23.44 * R));
  const cosw = (Math.sin(-0.833 * R) - Math.sin(lat * R) * Math.sin(dec)) / (Math.cos(lat * R) * Math.cos(dec));
  if (cosw < -1 || cosw > 1) return null;
  const w = Math.acos(cosw) / R, toDate = j => new Date((j - 2440587.5) * 864e5);
  return { rise: toDate(Jt - w / 360), set: toDate(Jt + w / 360), noon: toDate(Jt) };
}

// Moon phase: 0 new, 0.5 full. Name and how lit, in percent.
export function moon(date = new Date()) {
  const p = (((jd(date) - 2451550.1) / 29.530588853) % 1 + 1) % 1;
  const lit = Math.round((1 - Math.cos(2 * Math.PI * p)) / 2 * 100);
  const name = p < .03 || p > .97 ? 'New moon' : p < .22 ? 'Waxing crescent' : p < .28 ? 'First quarter' : p < .47 ? 'Waxing gibbous' : p < .53 ? 'Full moon' : p < .72 ? 'Waning gibbous' : p < .78 ? 'Last quarter' : 'Waning crescent';
  return { p, lit, name };
}

// When the moon is overhead and underfoot (major feeding times, about 2 h) and rising and setting (minor, about 1 h).
// Rough: the moon crosses the meridian about 50 min later each day, starting near noon at new moon.
export function solunar(lat, lng, date = new Date()) {
  const { p } = moon(date), s = sun(lat, lng, date);
  const noon = s ? s.noon : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const over = new Date(+noon + p * 24.84 * 36e5), H = 36e5;
  const d0 = +new Date(date.getFullYear(), date.getMonth(), date.getDate()), M = 12.42 * H;
  const within = t0 => [-3, -2, -1, 0, 1, 2, 3].map(k => t0 + k * M).filter(t => t >= d0 && t < d0 + 24 * H).map(t => new Date(t));
  const major = within(+over), minor = within(+over + M / 2);
  return { major, minor };
}

// Today's weather at a spot, from Open-Meteo (free, no key). Kept for an hour.
const cache = {};
export async function weather(lat, lng) {
  const k = lat.toFixed(2) + ',' + lng.toFixed(2);
  if (cache[k] && Date.now() - cache[k].t < 36e5) return cache[k].w;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,weather_code,is_day`
    + `&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant&past_days=1&forecast_days=16&timezone=auto`;
  const r = await fetch(u); if (!r.ok) throw new Error('No weather right now');
  const j = await r.json(), c = j.current, h = j.hourly, hp = h.pressure_msl;
  const i = Math.max(0, h.time.findIndex(t => t >= c.time)), was = hp[Math.max(0, i - 3)], now = hp[i] ?? c.pressure_msl;
  const today = c.time.slice(0, 10), d = j.daily.time.indexOf(today);
  const hours = h.time.slice(i, i + 12).map((t, n) => ({ t, temp: Math.round(h.temperature_2m[i + n]), pop: h.precipitation_probability[i + n] ?? 0, code: h.weather_code[i + n], wind: compass(h.wind_direction_10m[i + n]), wdeg: h.wind_direction_10m[i + n], windkm: Math.round(h.wind_speed_10m[i + n]), day: h.is_day[i + n] }));
  const D = j.daily, days = D.time.slice(d, d + 14).map((t, n) => ({ t, code: D.weather_code[d + n], hi: Math.round(D.temperature_2m_max[d + n]), lo: Math.round(D.temperature_2m_min[d + n]),
    pop: D.precipitation_probability_max[d + n] ?? 0, windkm: Math.round(D.wind_speed_10m_max[d + n]), wdeg: D.wind_direction_10m_dominant[d + n], wind: compass(D.wind_direction_10m_dominant[d + n]) }));
  const w = { temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), windkm: Math.round(c.wind_speed_10m), gust: Math.round(c.wind_gusts_10m), wind: compass(c.wind_direction_10m), wdeg: c.wind_direction_10m,
    pres: Math.round(c.pressure_msl), trend: was == null ? '' : now - was > 1 ? 'rising' : was - now > 1 ? 'falling' : 'steady', code: c.weather_code, day: c.is_day,
    hi: Math.round(j.daily.temperature_2m_max[d]), lo: Math.round(j.daily.temperature_2m_min[d]), pop: j.daily.precipitation_probability_max[d] ?? 0, hours, days,
    phours: hp.slice(Math.max(0, i - 12), i + 1) };
  cache[k] = { t: Date.now(), w }; return w;
}

// The weather at a spot at a past date and hour, for filling in a log entry. Up to 90 days back.
export async function weatherAt(lat, lng, date, time) {
  const days = Math.round((Date.now() - new Date(date + 'T12:00')) / 864e5);
  if (days < -1) return null;
  const q = `latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,pressure_msl&timezone=auto`;
  // The last 3 months come from the forecast service; older days from the free history archive.
  const u = days > 85 ? `https://archive-api.open-meteo.com/v1/archive?${q}&start_date=${date}&end_date=${date}` : `https://api.open-meteo.com/v1/forecast?${q}&past_days=${Math.max(1, days + 1)}&forecast_days=2`;
  const r = await fetch(u); if (!r.ok) return null;
  const j = await r.json(), want = date + 'T' + ((time || '12:00').slice(0, 2)) + ':00', i = j.hourly.time.indexOf(want);
  if (i < 0) return null;
  const h = j.hourly, was = h.pressure_msl[Math.max(0, i - 3)], now = h.pressure_msl[i];
  return { temp: Math.round(h.temperature_2m[i]), windkm: Math.round(h.wind_speed_10m[i]), wind: compass(h.wind_direction_10m[i]), pres: Math.round(now), trend: now - was > 1 ? 'rising' : was - now > 1 ? 'falling' : 'steady' };
}

// The weather at one spot for many moments (Dates), for a card full of camera photos: one request per month instead of one per photo.
// Gives back a function from a moment to its weather at the nearest hour, or null.
export async function weatherMany(lat, lng, times) {
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const near = d => new Date(Math.round(+d / 36e5) * 36e5), before = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, 12), hours = {}, groups = {};
  const cut = ymd(before(new Date(), 85)), last = ymd(new Date());
  for (const t of times) { const k = ymd(near(t)); if (k > last) continue; const g = k < cut ? 'a' : 'f'; (groups[g + k.slice(0, 7)] ??= []).push(k); }
  for (const [g, days] of Object.entries(groups)) {
    days.sort(); const [y, m, d] = days[0].split('-').map(Number), start = ymd(before(new Date(y, m - 1, d), 1));   // a day earlier, for the pressure trend
    const u = `https://${g[0] === 'a' ? 'archive-api.open-meteo.com/v1/archive' : 'api.open-meteo.com/v1/forecast'}?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}`
      + `&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,pressure_msl,weather_code&timezone=auto&start_date=${start}&end_date=${days.at(-1)}`;
    try { const r = await fetch(u); if (!r.ok) continue; const h = (await r.json()).hourly;
      h.time.forEach((t, i) => { if (h.temperature_2m[i] == null) return; const now = h.pressure_msl[i], was = h.pressure_msl[Math.max(0, i - 3)];
        hours[t] = { temp: Math.round(h.temperature_2m[i]), windkm: Math.round(h.wind_speed_10m[i]), wind: compass(h.wind_direction_10m[i]), pres: Math.round(now), trend: now - was > 1 ? 'rising' : was - now > 1 ? 'falling' : 'steady', code: h.weather_code[i] }; });
    } catch { /* no signal or no answer: filled in later */ }
  }
  return d => { const n = near(d); return hours[`${ymd(n)}T${pad(n.getHours())}:00`] || null; };
}

export const compass = d => d == null ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
export const SKY = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
