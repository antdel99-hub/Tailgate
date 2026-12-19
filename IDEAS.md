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

---

# Round 2 (Dec 19 2026)

These build on what's in the app now: Outside today, Heading out, trip costs, offline maps, the best-wind setting on stands, and the logs with weather filled in. ★ marks the ones I'd build next.

## Make what's there smarter

- ★ **"Your best conditions."** With weather now saved on every hunt and catch, show what your good days had in common: "4 of your 5 bucks came on falling pressure, NW wind, below 0 °C". It's simple counting over the log, and it goes on the crew page and profiles.
- ★ **Push when someone is overdue.** Heading out only shows overdue in the app today. A small Vercel cron every 15 minutes could send the crew a push 30 minutes after someone's "back by" time. It reuses the existing push setup.
- **Stand rotation.** Count sits per stand from the hunt log. "North field stand: 4 sits this week, rest it" goes on Home next to "Good wind today".
- **Feeding times on the hunt and catch log.** Mark entries that fell inside a major or minor feeding time, and show the share of your harvests that did.
- **Forecast for a trip's dates.** Within 16 days of a trip, show daily highs, lows, wind and rain on the trip page, and a packing suggestion ("Rain on Saturday: add rain gear").
- **Fill the trip's emergency info for you.** Look up the nearest hospital to the trip's spot (OpenStreetMap has hospitals) and suggest it.

## Field use

- ★ **Big-button camp mode.** One screen with four huge buttons (Share location, Heading out, Log a sighting, I'm back), usable with gloves. It turns on from the map.
- **Shot and recovery log.** After a hit: shot spot, where the animal was standing, blood colour, direction it ran. Tracking pins drop on the map as you follow the trail, and the crew can join.
- **Distance tool.** Tap two points on the map for the distance and bearing, for range estimates from a stand to a field edge.
- **Back to the truck.** A Truck or parking pin already exists. One tap gives a straight-line compass bearing and distance back to it, and that works without signal.
- **Breadcrumb tracks** while sharing location, as in round 1. It pairs with Back to the truck.

## Crew and social

- **Reactions and comments** on hunts, catches and pins: a thumbs up and a one-line comment. It keeps the talk in the app.
- **Photo of the day / trophy wall.** The crew's best photos of the year in a grid on the crew page.
- **Season challenges.** Small goals the crew sets ("everyone catches a pike before ice-up"), with progress on the leaderboard.
- **Year in review**, as in round 1: a shareable card in December.

## Trips

- **Carpool planner.** Who drives, seats free, and gas split straight into trip costs.
- **Cabin or campsite booking details:** check-in time, code, owner's phone and the reservation link, shown on the trip page and the printed sheet.
- **After-trip summary.** When a trip ends: what was caught or harvested, photos, costs settled, and "save this packing list for next time".
- **Shopping list from the meal plan.** Combine the food items into one list grouped by store aisle, with a "who's buying" column.

## Rules and safety

- **Fishing limits and slot sizes by zone,** with a warning when a logged catch is over the limit or outside the slot.
- **Harvest reporting reminders.** After a harvested deer, moose, bear or turkey, remind the hunter to report it by the deadline, with the link.
- **Hunter orange reminder** during gun seasons, on Heading out.
- **Ice thickness log** for ice fishing: readings on the map with date and depth, shared with the crew, with old readings faded.

## Technical and polish

- **Real offline mode for data.** Logs and pins saved without signal already queue in the app. Show a clear "3 waiting to send" badge and a retry.
- **Invite with a QR code** on the crew page (a small QR library, about 10 KB).
- **First-run setup:** pick your zones and what you do, and turn on notifications, in three screens.
- **Home Screen widgets** in the Claude-built iPhone widget style: legal light countdown and who's out now.
- **Faster Home:** cache the weather for each spot until it changes, and draw Home before the weather arrives (it already does, but it shouldn't jump when the weather comes in).

---

# Questions for you

Answer as many as you like, short answers are fine. They decide what gets built next and how.

**Your crew and how you use it**
1. How many people are in your crew, and do they all use iPhones? Any Android phones?
2. Do people open Tailgate from the Home Screen icon or in Safari?
3. What do you do most: hunting, fishing or camping? Which species, which months?
4. Which WMUs and fishing zones do you hunt and fish most?
5. Who in the crew uses it most, and who barely opens it? What would get the quiet ones using it?

**What matters most**
6. Of everything built yesterday (Outside today, Heading out, trip costs, offline maps, weather on logs), which would you actually use? Which feels like clutter?
7. Pick your top 3 from both brainstorm rounds, or anything you've been wishing for that isn't on either list.
8. Is there anything in the app now that annoys you or that you never use?
9. When you're out, is there usually cell signal, weak signal or none at all?

**Look and feel**
10. Which iPhone model do you have? (For the top bar fix.)
11. Do you use light or dark mode?
12. Is the text size right, too big or too small?
13. Is there an app whose look you like (onX, HuntStand, Fishbrain, anything) that Tailgate should feel more like?
14. On a computer, what would you use Tailgate for: planning trips, looking at the log, something else?

**Safety and privacy**
15. Should Heading out send a phone notification to the crew when someone is overdue, or is seeing it in the app enough?
16. Are there spots you'd never want the whole crew to see? Is "Only me / pick people" on pins enough?
17. Would you want a family member outside the crew (a spouse, say) to see Heading out check-ins?

**Bigger picture**
18. Is Tailgate just for your crew, or would you like other crews to use it someday?
19. Would you ever want other provinces or states?
20. Any budget for paid services (better maps, text messages for overdue alerts), or should everything stay free?

## Your answers (Dec 19)

- **Phone and crew:** iPhone 12, 13 or 14, opened from the Home Screen icon, dark mode, text size fine. A crew of 2 to 4, all on iPhones, out every few weeks.
- **What you do:** mostly camping and trips, on crown land, in the backcountry and on private land that's becoming a hunt property. You hunt deer, bear, turkey and small game, mostly with rifle or shotgun, and fish by boat and through the ice.
- **Signal:** spotty, so everything should work offline.
- **Look:** map-first like onX or HuntStand, and open to the Map.
- **Build first:** drawing on the map (lines and areas), crown land, property lines, wind arrows and lake depth layers, and a distance tool.
- **Also wanted:** a trip weather forecast, a blood-trail log, trail cam sightings (no photos) and a lake depth map. Best conditions is maybe later.
- **Use now:** Outside today. The leaderboard is annoying or unused.
- **Privacy:** more control than "Only me". Someone outside the crew, like a spouse, should be able to see Heading out.
- **Audience:** friends and friends of friends now, the App Store someday. Free services only.
- **Workflow:** I build, show screenshots and ask before pushing.
