# Tailgate (Next.js)

With no settings it runs as a demo: sample crew, data saved on one device. To connect your crew:

1. **Supabase** (free): make a project, open SQL Editor, paste in `database.sql`, run it once. If you already ran it, run any file in `upgrades/` newer than your setup instead.
   Under Authentication > Sign In / Providers > Email, turn off "Confirm email".
2. **Vercel** > your project > Settings > Environment Variables. Add both, for Production:
   - `NEXT_PUBLIC_SUPABASE_URL`, e.g. https://abcdefgh.supabase.co
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, starts with `sb_publishable_`. Never use the `sb_secret_` key.
3. **Redeploy** from the Deployments page. The settings only take effect on a new deployment.
4. On each iPhone: open the link in Safari, Share > Add to Home Screen, open it from the icon, create an account, then start or join a crew.
   "Remember me on this phone" (ticked to start) keeps you signed in between visits. Untick it on a phone you share: the sign-in then ends when Tailgate is closed, and the crew's data is cleared from that phone.

Update: push to `main` on GitHub. Vercel builds it and puts it live.

| Where | What |
| --- | --- |
| `app/` | Page, layout, styles, install manifest |
| `components/Tailgate.js` | Screen shell, starts the app in the browser |
| `lib/tailgate.js` | Data, location sharing, map, logs, forms |
| `lib/season-tables.js` | Season dates for all of Ontario. New dates are needed each year |
| `lib/seasons.js` | Works out what is open in a zone on a day |
| `lib/species.js` | Species suggested when adding a hunt or a catch. Add or remove names here |
| `lib/photo.js` | Shrinks a photo on the phone before upload and strips its location details. Photos are stored privately per crew in Supabase Storage |
| `lib/geocode.js` | Address suggestions while typing, from Natural Resources Canada (free, Canada only). What is typed is sent to geolocator.api.geo.ca |
| `app/zones/[kind]/route.js` | Zone boundaries for the map, from the Ontario government |
| `public/sw.js` | Lets the app open without signal |
| `database.sql` | Tables and access rules |
| `upgrades/` | One-time changes for a database set up with an older `database.sql` |

The app opens on Home: the next trip, what is in season in your last zones, the crew card and the crew's latest logs. The crew card lists everyone in the crew (tap a name for their profile) and opens the invite code, leaderboard, switching crews and sign out. The button at the top left of Home opens Settings: your profile (picture and name, the same in every crew you're in, seen by your crewmates) and light or dark mode, saved on each phone. Profile pictures are stored privately in Supabase Storage under `avatars/`.
Camp has trips, tasks and the gear list. A task or a gear item can go with a trip, and each trip shows how many of its tasks are still open.
When adding a hunt, catch or trip, the buttons under Spot or Address pin it on the crew map, where you are or at a spot picked on the map. A trip address opens in Maps.
On the map, the square buttons under Layers find you and add a pin. Pins that would overlap join into one numbered bubble: zoom in, or tap the bubble, to split them up.
Hunt and Fish > Seasons starts with a map. Tap a zone, or "Use my location", to see what is open there.
Season dates cover every WMU and FMZ in Ontario, copied December 17, 2026. Fishing uses the 2027 rules. They are a guide: the official summaries are what count.
Positions can be old or wrong. Never use them to judge a safe shot or as an emergency plan.

Run it on a computer: `npm install`, then `npm run dev`. Keep Next.js patched: `npm install next@latest`.
