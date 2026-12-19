import webpush from 'web-push';
import { seasons } from '../../../lib/seasons';
import { reminders, plus, LEAD } from '../../../lib/reminders';

// Phone notifications. Vercel runs this every morning (vercel.json). For each phone that turned
// notifications on, it works out which reminders are due today, by that person's own choices of how far
// ahead, and sends them. It reads the database with the secret key, so it must only see what that person can.
export const dynamic = 'force-dynamic';

const day = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(d);
const when = (s, t) => { const n = Math.round((new Date(s + 'T12:00Z') - new Date(t + 'T12:00Z')) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'; };
// The same rule as can_see in the database: everyone, unless "see" lists people. Your own you always see.
const canSee = (r, u) => r.created_by === u || !Array.isArray(r.data?.see) || r.data.see.includes(u);

export async function GET(request) {
  const env = process.env;
  if (!env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) return new Response('Not allowed', { status: 401 });
  const base = (env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, ''), key = (env.SUPABASE_SECRET_KEY || '').trim();
  if (!base || !key || !env.NEXT_PUBLIC_VAPID_KEY || !env.VAPID_PRIVATE_KEY) return Response.json({ error: 'Notifications are not set up: missing settings in Vercel.' }, { status: 500 });
  const db = async (path, init = {}) => {
    const r = await fetch(base + '/rest/v1/' + path, { ...init, headers: { apikey: key, 'Content-Type': 'application/json' }, cache: 'no-store' });
    if (!r.ok) throw new Error('Database ' + r.status);
    return init.method === 'DELETE' ? null : r.json();
  };
  webpush.setVapidDetails(new URL(request.url).origin, env.NEXT_PUBLIC_VAPID_KEY, env.VAPID_PRIVATE_KEY);

  const today = day(new Date());
  const [subs, members, recs] = await Promise.all([
    db('push_subs?select=endpoint,user_id,sub,prefs'),
    db('members?select=crew_id,user_id'),
    db('records?select=id,crew_id,kind,title,data,created_by&kind=in.(trip,event,task)'),
  ]);
  let sent = 0, gone = 0, failed = 0;
  for (const s of subs) {
    const u = s.user_id, p = s.prefs || {}, lead = { ...LEAD, ...(p.lead || {}) };
    const crews = new Set(members.filter(m => m.user_id === u).map(m => m.crew_id));
    const mine = recs.filter(r => crews.has(r.crew_id) && canSee(r, u));
    const due = reminders({ recs: mine, me: u, zones: p.zones || {}, watch: p.watch || null, licences: p.licences || [], seasons, from: today, to: plus(today, 62) })
      .filter(x => plus(x.date, -(+lead[x.kind] || 0)) === today);
    if (!due.length) continue;
    const line = x => `${x.title} ${when(x.date, today)}${x.sub && x.kind === 'season' ? ' (' + x.sub + ')' : ''}`;
    const msg = due.length === 1
      ? { title: due[0].title, body: [when(due[0].date, today)[0].toUpperCase() + when(due[0].date, today).slice(1), due[0].kind === 'season' ? due[0].sub : ''].filter(Boolean).join('. '), tag: 'tg-' + today }
      : { title: `${due.length} Tailgate reminders`, body: due.slice(0, 6).map(line).join('\n'), tag: 'tg-' + today };
    try { await webpush.sendNotification(s.sub, JSON.stringify(msg), { TTL: 43200 }); sent++; }
    catch (e) {
      // The phone turned notifications off or the app was removed: forget it.
      if (e.statusCode === 404 || e.statusCode === 410) { await db('push_subs?endpoint=eq.' + encodeURIComponent(s.endpoint), { method: 'DELETE' }).catch(() => {}); gone++; }
      else failed++;
    }
  }
  return Response.json({ day: today, phones: subs.length, sent, gone, failed });
}
