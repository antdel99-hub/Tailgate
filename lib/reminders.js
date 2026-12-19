// Reminders for the Camp calendar, Home and phone notifications: trips, crew reminders, tasks,
// seasons opening and closing in your zones, and licences. Used in the app and by the daily notification
// job (app/api/push/route.js), so nothing here may touch the browser.
export const LEAD = { season: 7, trip: 3, event: 1, task: 1, licence: 30 };   // days ahead, until someone picks their own
// Seasons watched until someone picks their own in Settings > Reminders.
const WATCH = /deer|moose|bear|turkey|walleye|pike|bass|trout|musk/i;
export const watching = (n, watch) => watch ? watch.includes(n) : WATCH.test(n);

export const plus = (s, n) => { const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d + n); return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };

// Everything dated from..to (YYYY-MM-DD), sorted. recs: the crew records this person can see.
export function reminders({ recs, me, zones = {}, watch = null, licences = [], seasons: S, from, to }) {
  const out = [], keys = new Set();
  const put = (date, kind, title, sub = '', id = '') => {
    const k = date + kind + title;
    if (date && date >= from && date <= to && !keys.has(k)) { keys.add(k); out.push({ date, kind, title, sub, id }); }
  };
  for (const r of recs) {
    const d = r.data || {};
    if (r.kind === 'trip') put(d.start, 'trip', r.title + ' starts', (d.going || []).includes(me) ? "You're in" : '', r.id);
    if (r.kind === 'event' && !d.out) put(d.date, 'event', r.title, d.time || '', r.id);   // check-ins (d.out) are shown on Home, not as reminders
    if (r.kind === 'task' && !d.done && (!d.who || d.who === me)) put(d.due, 'task', r.title + ' is due', '', r.id);
  }
  for (const k of ['hunt', 'fish']) {
    const z = zones[k];
    if (!z || !S[k].zones.includes(z)) continue;
    for (const y of new Set([+from.slice(0, 4), +to.slice(0, 4)])) for (const x of S[k].species(z, y)) {
      if (x.split || !watching(x.n, watch)) continue;
      const where = S[k].short + ' ' + z;
      for (const w of x.w) {
        if (w.all) continue;
        put(w.from, 'season', `${x.n} opens`, where + (w.label ? ', ' + w.label : ''));
        put(w.to, 'season', `${x.n} closes`, where + (w.label ? ', ' + w.label : ''));
      }
    }
  }
  for (const l of licences) {
    if (!l.date) continue;
    put(l.date, 'licence', l.name + ' expires');
    // Outdoors Card renewal opens in December of the year it runs out.
    if (/outdoors card/i.test(l.name)) put(l.date.slice(0, 4) + '-12-01', 'licence', 'Outdoors Card renewal opens', 'Yours expires ' + l.date);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
