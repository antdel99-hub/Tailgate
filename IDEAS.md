# Tailgate ideas (brainstorm, Dec 19 2026)

Tailgate already has: hunt and catch logs, Ontario seasons by zone, a shared map with pins and live locations, shooting restrictions, trips with packing lists, meals and tasks, the crew page and leaderboard, reminders and licences, photos and profiles.

**Built Dec 19:** legal light, sunrise and sunset, moon and feeding times, and weather on Home; weather, pressure and moon filled in on hunts and catches; Same as last; best wind on stands with "Good wind today" on Home; map pin filter; Heading out check-ins; trip costs and settle-up; trip emergency info; printable trip sheet; offline trip maps; CSV export; desktop keyboard shortcuts. Pin privacy was already there.

The ideas below are sorted by how much they would help against how hard they are. ★ marks the ones I'd build first.

## Quick wins (an evening each)

- ★ **Sunrise and sunset on Home and on every hunt entry.** Legal shooting hours in Ontario run from half an hour before sunrise to half an hour after sunset. Work it out from the zone's spot with no outside service. Show "Legal light ends 5:12 p.m." on Home and a countdown on the map.
- ★ **Weather on the log for free.** When a hunt or catch is saved with a spot, fill in temperature, wind, pressure and moon phase from Open-Meteo, which is free and needs no key. The leaderboard and records then mean more ("big ones come on falling pressure").
- **Moon phase and solunar times** on Home and Fish: major and minor feeding times. Hunters and anglers both use these, and it's plain math.
- **"I'm out" check-in with a return time.** Before you head in, tap "Back by 6 p.m." If you haven't checked back in by then, the crew gets a push with your last spot. This is a cheap safety feature that uses what already exists.
- **Copy last entry.** Hunting the same stand five mornings running: one tap logs a new sit with the same spot, weapon and ammo.
- **Tag tracker.** Licences already exist, so add the tags bought and the tags filled, with a reminder to report harvests where it's required.
- **Pin notes with a "last visited" date**, and a filter on the map: only stands, only fishing spots, only the last 30 days.

## Bigger features (a weekend each)

- ★ **Offline maps for a trip.** Download the map tiles around a trip's spot before leaving signal. The service worker already caches the app, and the tiles are the missing part. This is probably what matters most in the bush.
- ★ **Trail cam log.** A pin type for each camera, then photos added to it with date and time. Over a season it shows when deer move past each camera, and a heat strip by hour falls out of that.
- **Tracks.** While sharing location, keep a breadcrumb trail. "Where did Mike walk in from?" and "how do I get back to the truck?" Show distance and a back-to-truck line on the map.
- **Shared expenses for a trip.** Who paid for gas, groceries and the cabin, and who owes whom at the end. Crews always argue about this.
- **Meat and fish log.** After a harvest: processor, cuts, packages in the freezer, and what's left. It ties into the hunt entry.
- **Fishing regs at a spot.** Seasons already exist by zone, so add catch-and-possession limits and slot sizes. When a catch is logged, warn "over the slot for this zone".
- **Group chat per trip**, or simpler, comments on entries and pins. Crews use text messages now, and keeping the talk next to the spot is the hook.
- **Year in review.** In December, a shareable summary card: days out, harvests, biggest fish, best spot, crew MVP.

## Desktop-specific (builds on the new side bar)

- **Planning view:** a map on the left and the trip on the right. Draw a box to see every entry and pin inside it.
- **Import and export:** GPX import for pins and tracks from Garmin or onX, and a CSV export of logs for people who keep spreadsheets.
- **Keyboard shortcuts:** N for a new entry, M for the map, / for search.
- **Print a trip sheet:** packing list, meals, map with pins and emergency info on one page for the cabin fridge.

## Safety and trust

- **Emergency card on every trip:** nearest hospital, conservation officer number, and the crew's next of kin. It should work offline.
- **Blaze orange check-in.** During gun season, a reminder on the map when the crew is sharing: "2 others within 500 m". It builds on the shooting-safety notes already on the map.
- **Privacy on pins:** mark a spot as "only me" or "only these people". Secret fishing holes are real, and people won't log good spots without this.

## Growth and polish

- **Invite by link and QR code** on the crew page, with no code typing at camp.
- **Onboarding:** pick your zones and what you do (hunt, fish, camp) on first run, and Home fills in right away.
- **Other provinces and states.** The season engine is per region, so adding Quebec or Manitoba is mostly data entry. It's worth doing only once the Ontario crew is happy.
- **Haptics and sounds** on save in the installed app, and a "Saved without signal, will send later" badge so people trust it offline.

## Loose ideas to think about

- Hunting pressure: how many crew sits at a stand this week, so you can rest a spot.
- Wind arrows on the map from the forecast, plus "this stand needs a NW wind" on a stand pin. Home then says which stands are good today.
- Water temperature and lake depth layers for fishing (public bathymetry exists for many Ontario lakes).
- A "camp mode" big-button screen for gloves: share location, check in, log a sighting.
