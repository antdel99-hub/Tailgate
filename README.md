# Tailgate (Next.js)

With no settings it runs as a demo: sample crew, data saved on one device. To connect your crew:

1. **Supabase** (free): make a project, open SQL Editor, paste in `database.sql`, run it once. If you already ran it, run any file in `upgrades/` newer than your setup instead.
   Under Authentication > Sign In / Providers > Email, turn off "Confirm email".
2. **Vercel** > your project > Settings > Environment Variables. Add both, for Production:
   - `NEXT_PUBLIC_SUPABASE_URL`, e.g. https://abcdefgh.supabase.co
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, starts with `sb_publishable_`. Never use the `sb_secret_` key.
   For phone notifications (optional; reminders still show in the app without them), also add:
   - `NEXT_PUBLIC_VAPID_KEY` and `VAPID_PRIVATE_KEY`, a pair made with `npx web-push generate-vapid-keys`
   - `CRON_SECRET`, any long random text. Vercel sends it when it runs the morning job, so nobody else can
   - `SUPABASE_SECRET_KEY`, the `sb_secret_` key, used only by that job on the server (`app/api/push/route.js`). It is never sent to phones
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
| `lib/lists.js` | Trip types, Tailgate's starter packing lists, and the suggested packing lists, meal plans and prep reminders for a trip |
| `lib/reminders.js` | Reminders for Home, the calendar and notifications: trips, crew reminders, tasks, seasons in your zones, licences |
| `lib/sky.js` | Sunrise, sunset and legal light, moon and feeding times, worked out on the phone. Weather from Open-Meteo (free, no key) for Home and for filling in hunts and catches |
| `lib/home-icon.js` | The moose on the Home button |
| `lib/units.js` | Weights and lengths: saved in kg and cm, shown in lb, ft and in, or kg and m |
| `app/api/push/route.js` | The morning job (`vercel.json`, 12:00 UTC) that sends due reminders to phones with notifications on |
| `lib/photo.js` | Shrinks a photo on the phone before upload and strips its location details. Also reads when a trail camera photo was taken, before shrinking drops it. Photos are stored privately per crew in Supabase Storage |
| `lib/geocode.js` | Address suggestions while typing, from Natural Resources Canada (free, Canada only). What is typed is sent to geolocator.api.geo.ca |
| `app/shoot/route.js` | The map's Shooting restrictions layer: parks, federal areas, First Nation reserves and town parks from the Ontario GeoHub, plus town firearms bylaw areas (Ottawa, Brant County, Bradford West Gwillimbury, New Tecumseth). Add a town to `TOWNS` when it publishes its bylaw map. Kept for 30 days |
| `app/zones/[kind]/route.js` | Zone boundaries for the map, from the Ontario government |
| `public/sw.js` | Lets the app open without signal |
| `database.sql` | Tables and access rules |
| `upgrades/` | One-time changes for a database set up with an older `database.sql` |

The app opens on Home: the next trip and reminders that are due, what is in season in your last zones, the crew card and the crew's latest logs. The crew card opens the crew page: everyone in it (tap a name for their profile and personal records), what the crew is up to, crew records (biggest buck, first harvest of the year, most successful season, animals harvested, records by species), the leaderboard for the year, and the invite code, switching crews and sign out. The button at the top left of Home opens Settings: your profile (picture and name, the same in every crew you're in, seen by your crewmates), reminders and notifications, units, and light or dark mode, saved on each phone. Profile pictures are stored privately in Supabase Storage under `avatars/`.
Camp lists trips. Each trip has a type, a location with a map showing the crew's pins around it, and Packing, Food & drinks and Tasks lists. Tailgate can suggest a packing list, a meal plan and prep reminders from the trip type, dates, month and who's going; a list can be saved for reuse, and a new trip with the same name (or the same type and place) starts with the last one's lists. The calendar button beside Add trip shows trips, crew reminders, tasks due and the seasons and licences you watch.
Reminders: each person picks how far ahead for seasons, trips, crew reminders, tasks and licences, which seasons to watch in their zones, and their licence expiry dates (kept on that phone). With notifications on, the morning job sends what is due.
When adding a hunt, catch, trip or pin, tap the map in the form to set the spot, or use where you are. A trip address opens in Maps. A hunt asks for a tag number only for species that need one.
On the map, the square buttons under Layers find you and add a pin. Pins have a type (camp spot, fishing spot, stand, trail cam, boat launch, hiking, ATV and more) and show its icon when zoomed out, the name closer in and the first photo closest in. A pin can be seen by the whole crew, only you, or people you pick; this is enforced by the database, photos included. Pins that would overlap join into one numbered bubble: zoom in, or tap the bubble, to split them up.
Trail cam pins hold that camera's photos (table `cam_photos`): tap the pin, Add photos, and pick a whole card at once. They're sorted by the time the camera wrote inside each file, with the weather at that spot and hour from Open-Meteo. If the camera's clock was off, setting the first photo's time shifts the rest. Photos already added are skipped, and videos can't be added. Whoever can see the pin can see its photos. Each takes roughly 0.2 to 0.5 MB, so Supabase's free 1 GB holds a few thousand.
A new pin, drawing or recorded walk is saved on the device first and then sent. With no signal it waits there (dashed outline) and goes the next time Tailgate is open with signal. Changes to pins already sent, and hunts and catches, still need signal. Where I am reads GPS for up to 12 seconds, keeps the closest reading and shows how close it is. A long walk is thinned to 360 points, dropping the ones that change the line least, so it fits in one entry.
Layers > Property lines draws real parcel boundaries where a town or county publishes them with terms that allow use in an app: York Region, Toronto, Mississauga, Barrie, Guelph, Brantford, County of Brant, Oxford County, Norfolk County, St. Catharines, Niagara Falls, London, Cornwall, Prince Edward County and Thunder Bay. Zoom in to load them, and tap one for its area and distance around, and its address where the town gives one. To add a place, add it to `PARCELS` in `lib/tailgate.js`. Ontario's own parcel file is licensed and not public. Layers > Township lots draws Ontario's original lots and concessions for most of the province: they are not ownership lines and Ontario rates most of them as accurate to within 100 m. Neither is a survey.
Layers > Shooting restrictions shades where shooting is banned (red), limited (orange: check the rules) or needs permission (purple: First Nation reserves). Tap the map to see what applies at a spot and which town it's in. It never marks anywhere as fine to shoot: most town bylaws aren't published as map data, and rules like distances from roads and houses can't be drawn.
Hunt and Fish > Seasons starts with a map. Tap a zone, or "Use my location", to see what is open there.
Season dates cover every WMU and FMZ in Ontario, copied December 17, 2026. Fishing uses the 2027 rules. They are a guide: the official summaries are what count.
Positions can be old or wrong. Never use them to judge a safe shot or as an emergency plan.

Run it on a computer: `npm install`, then `npm run dev`. Keep Next.js patched: `npm install next@latest`.
