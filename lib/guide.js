// The guide: what each animal and fish does, and how today's conditions change it.
// Plain rules from how these species are known to behave in Ontario: no paid service, works without signal once the weather is in.
// read(key, c) turns today's conditions into a rating, a few hints and the best times to be out.
// c: { now, month (1-12), day, temp, windkm, gust, wind ('NW'), trend ('rising'|'falling'|'steady'), pres, code (WMO weather code), pop, rise, set (Dates), major, minor ([Date]), moon: {name, lit} }

const H = 36e5;
const overcast = c => [2, 3, 45, 48].includes(c.code) || c.code >= 51;
const clearSky = c => c.code <= 1;
const raining = c => c.code >= 51 && c.code < 70 || c.code >= 80 && c.code < 90;
const storm = c => c.code >= 95;
const snowing = c => c.code >= 71 && c.code <= 77 || c.code === 85 || c.code === 86;
const iceSeason = c => c.month <= 3 || c.month === 12 && c.day > 15;
// Rough surface water temperature for an inland Ontario lake by month, as a guide only.
const WATER = [1, 1, 2, 6, 12, 18, 22, 22, 18, 12, 6, 3];
export const waterTemp = c => WATER[c.month - 1];
const dawn = c => [new Date(+c.rise - 18e5), new Date(+c.rise + 2 * H)];
const dusk = c => [new Date(+c.set - 2 * H), new Date(+c.set + 18e5)];
const around = d => [new Date(+d - H), new Date(+d + H)];
const front = c => c.trend === 'falling' ? 'before' : c.trend === 'rising' && clearSky(c) ? 'after' : '';

// Each species: kind, name, a one-line summary, the guide (sections of plain text), and rules that adjust the score and add hints.
export const SPECIES = {
  deer: { kind: 'hunt', n: 'White-tailed deer', match: /deer|white-?tail/i,
    sum: 'Moves at first and last light between bedding cover and food. Nose first, so the wind decides where you sit.',
    guide: [
      ['Daily pattern', 'Deer bed through the middle of the day in thick cover, often on the downwind side of a ridge, a bench below the top, or a thicket where they can smell behind them and see ahead. They move to food in the last hour before dark and back to bed around first light.'],
      ['Travel routes', 'They take the easy way: saddles (low spots in a ridge), the edges of benches, field and clear-cut edges, creek crossings, and pinch points where cover narrows between two openings. Look for trails worn into the ground, rubs on small trees and scrapes under low branches.'],
      ['Wind and scent', 'A deer that smells you is gone. Sit downwind of where deer will come from: with a west wind, sit on the east side of the trail or bedding area. A crosswind across the trail works too. On calm days, air drifts downhill in the evening and early morning as it cools, and uphill once the sun warms the slopes.'],
      ['Weather', 'The first cold snap of the fall and the day after a front passes (rising pressure, clear sky, northwest wind) get deer on their feet. Strong wind over about 25 km/h makes them nervous and they stay bedded in sheltered cover. Light rain is fine; they often move right after it stops.'],
      ['The rut in Ontario', 'Bucks start seeking does in late October. The peak chase runs through early to mid November, when bucks move all day. Late November into December is the post-rut, when deer go back to food and the second rut brings a few more days of chasing in early December.'],
      ['Where to sit', 'Ridge tops give a wide view, but the best stand is usually just off the top, on the downwind side, where trails cross a saddle or bench. Get in early and quietly, and keep the sun behind you in the morning if you can.'],
    ],
    rules: c => { const h = [], s = []; let p = 0;
      if (c.month === 11 && c.day <= 22 || c.month === 10 && c.day >= 25) { p += 15; h.push('Rut is on: bucks move at any hour, so an all-day sit can pay off. Watch scrape lines and doe bedding areas.'); s.push([new Date(+c.rise + 3 * H), new Date(+c.set - 3 * H)]); }
      else if (c.month === 12 && c.day <= 12) { p += 5; h.push('Second rut window: food sources with does nearby are the best bet.'); }
      else if (c.month === 12 || c.month <= 2) { h.push('Winter: deer gather near food and thick conifer cover out of the wind. Hunt the food in the evening.'); }
      if (front(c) === 'after') { p += 12; h.push('Clear and rising pressure after a front: deer usually move well today, especially in the evening.'); }
      else if (front(c) === 'before') { p += 6; h.push('Pressure is falling ahead of weather: deer often feed early before it hits.'); }
      if (c.windkm > 25) { p -= 15; h.push(`Wind ${c.windkm} km/h: deer hold tight in sheltered cover. Hunt the downwind side of thick bedding areas or lower ground out of the wind.`); }
      else if (c.windkm < 5) { p -= 3; h.push('Almost calm: your scent drifts with the air. Expect it to slide downhill at dawn and dusk.'); }
      if (c.temp != null && c.month >= 9 && c.month <= 11 && c.temp > 12) { p -= 10; h.push(`Warm for the season (${c.temp}°): deer move less in daylight. The last 30 minutes of light is your window.`); }
      if (c.temp != null && c.month >= 10 && c.temp <= -2) { p += 5; h.push('Cold morning: deer often stay on food longer after first light.'); }
      if (storm(c)) { p -= 20; h.push('Storm: deer bed down. Go right after it passes.'); } else if (raining(c)) { p -= 3; h.push('Light rain is fine for deer movement, and it keeps your scent down and your steps quiet.'); }
      if (c.wind) h.push(`Wind from the ${c.wind}: sit on the ${opp(c.wind)} side of the trails and bedding you're hunting, so your scent blows away from where deer will come from.`);
      return { p, h, s: [dawn(c), dusk(c), ...s] }; } },
  moose: { kind: 'hunt', n: 'Moose', match: /moose/i,
    sum: 'Big, quiet and tied to water and young forest. The fall rut and cool, calm mornings are the time to call.',
    guide: [
      ['Where they live', 'Moose feed on young hardwood and willow in cutovers (5 to 20 years after logging), burns and along lake and river edges. In summer they stand in water to cool off and eat aquatic plants.'],
      ['The rut', 'Late September to mid October. Bulls answer cow calls and grunts, and come in to raking on brush. Calling is best at first light on cool, calm mornings when sound carries.'],
      ['Weather', 'Moose overheat easily: above about 14° they bed in shade and move little. Cold, calm, frosty mornings are best. Strong wind makes them jumpy and drowns out calls.'],
      ['Where to sit', 'Overlooks of beaver ponds, swamp edges and cutovers, with the wind in your face. Moose often circle downwind before coming in to a call, so keep the downwind side open where you can see it.'],
    ],
    rules: c => { const h = [], s = []; let p = 0;
      if (c.month === 9 && c.day >= 20 || c.month === 10 && c.day <= 15) { p += 15; h.push('Rut window: cow calls and raking at first light. Give a bull 30 minutes or more to come in.'); }
      if (c.temp != null && c.temp > 14) { p -= 15; h.push(`${c.temp}° is warm for moose: they bed in shade near water. Hunt the first and last light only.`); }
      else if (c.temp != null && c.temp < 5) { p += 5; h.push('Cool weather: moose move more through the day.'); }
      if (c.windkm > 20) { p -= 10; h.push('Windy: calls don\'t carry and moose get nervous. Still-hunt sheltered cutovers instead of calling.'); }
      else if (c.windkm < 8) { p += 5; h.push('Calm air: good for calling, your calls carry a long way.'); }
      if (c.wind) h.push(`Wind from the ${c.wind}: set up so the ${opp(c.wind)} side of you is open, because moose circle downwind of a call.`);
      return { p, h, s: [dawn(c), dusk(c)] }; } },
  bear: { kind: 'hunt', n: 'Black bear', match: /bear/i,
    sum: 'Follows food. In fall they eat almost all day to fatten up, mostly at last light.',
    guide: [
      ['Food', 'Spring: new green grass, clover and last year\'s acorns. Summer: berries in old burns and cutovers. Fall: acorns, beech nuts, corn and apples. Find the food that\'s ripe now and you find bears.'],
      ['Daily pattern', 'Bears come to food mostly in the last two hours of light, earlier on cool, cloudy days. Big, older bears are the most careful and often show up right at dark.'],
      ['Wind and sound', 'A bear\'s nose is even better than a deer\'s. Set up with the wind blowing from the food to you, and approach from downwind. Bears hear well, so be still once you\'re in.'],
      ['Weather', 'Cool, cloudy evenings and the hours before rain are good. Hot days push them to feed after dark.'],
    ],
    rules: c => { const h = [], s = []; let p = 0;
      if (c.month >= 8 && c.month <= 10) { p += 10; h.push('Fall feeding: bears eat most of the day to fatten up. Sit food sources from mid-afternoon.'); }
      if (c.month >= 5 && c.month <= 6) { h.push('Spring: new green growth in clearings, roadsides and south-facing slopes.'); }
      if (overcast(c)) { p += 5; h.push('Cloudy: bears come out earlier in the evening.'); }
      if (c.temp != null && c.temp > 22) { p -= 10; h.push('Hot: bears feed after dark. Only the last minutes of light are likely.'); }
      if (front(c) === 'before') { p += 5; h.push('Weather coming: bears often feed hard before it.'); }
      if (c.wind) h.push(`Wind from the ${c.wind}: sit on the ${opp(c.wind)} side of the food.`);
      return { p, h, s: [dusk(c)] }; } },
  ducks: { kind: 'hunt', n: 'Ducks', match: /duck|mallard|teal|wood duck|bufflehead|goldeneye|scaup|merganser/i,
    sum: 'Land into the wind, and move on cold fronts. Bad weather is good duck weather.',
    guide: [
      ['When they move', 'Ducks fly most at first light and again in the late afternoon. Cold fronts with a north wind push new birds down from the north.'],
      ['Wind', 'Ducks land into the wind. Set your decoys with the wind at your back, so birds come in facing you, with an open landing hole in front.'],
      ['Weather', 'Wind, cloud and light rain keep birds flying low and looking for sheltered water. Calm bluebird days are slow, so try small sheltered ponds and creeks.'],
      ['Where', 'Sheltered bays out of the wind on windy days, flooded timber and marsh edges, and the open water left when ponds start to freeze.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (c.windkm >= 15) { p += 10; h.push(`Wind ${c.windkm} km/h: birds fly low and look for sheltered water. Set up in the lee of a point or bay.`); }
      else if (c.windkm < 5) { p -= 8; h.push('Calm: birds come in wary. Spread decoys out and keep a few moving.'); }
      if (front(c) === 'after' && /N/.test(c.wind || '')) { p += 12; h.push('North wind behind a front: new birds are likely moving through.'); }
      if (overcast(c)) { p += 5; h.push('Overcast: ducks fly more through the day.'); } else if (clearSky(c)) { p -= 5; h.push('Bluebird sky: the first hour is the best of it.'); }
      if (c.wind) h.push(`Wind from the ${c.wind}: put it at your back and leave a landing hole on the ${c.wind} side of your blind.`);
      return { p, h, s: [[new Date(+c.rise - 18e5), new Date(+c.rise + 2.5 * H)], dusk(c)] }; } },
  geese: { kind: 'hunt', n: 'Canada geese', match: /goose|geese/i,
    sum: 'Roost on water, feed in fields twice a day, always land into the wind.',
    guide: [
      ['Daily pattern', 'Geese leave the roost water around sunrise to feed in harvested corn, soybean or grass fields, rest midday on water, and feed again in the afternoon.'],
      ['Scouting', 'Watch where they feed today. They usually come back to the same field tomorrow morning. Get permission and set up in that spot before light.'],
      ['Wind', 'Like ducks, geese land into the wind. Hide with the wind at your back and set decoys so birds finish in front of you.'],
      ['Weather', 'Fog, low cloud and wind keep geese flying low. Cold snaps bring migrants.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (c.windkm >= 12) { p += 8; h.push('Breezy: geese fly lower and commit faster to decoys.'); }
      if ([45, 48].includes(c.code)) { p += 5; h.push('Fog: birds fly low and late. Be ready after it lifts.'); }
      if (snowing(c) || c.temp != null && c.temp < -5) { p += 5; h.push('Cold or snow: geese feed hard. Expect a longer morning flight.'); }
      if (c.wind) h.push(`Wind from the ${c.wind}: hide with it at your back, facing ${c.wind}.`);
      return { p, h, s: [[new Date(+c.rise - 18e5), new Date(+c.rise + 3 * H)], [new Date(+c.set - 3 * H), new Date(+c.set + 18e5)]] }; } },
  grouse: { kind: 'hunt', n: 'Ruffed grouse', match: /grouse|partridge/i,
    sum: 'Young poplar and alder thickets, trail edges, and gravel roads in the morning.',
    guide: [
      ['Where', 'Young poplar (aspen) stands, alder runs along creeks, and the edges of old logging roads and cutovers 5 to 20 years old. In late fall, look under conifers and near clover and dogwood.'],
      ['Daily pattern', 'Birds come out to trail edges and gravel roads in the morning to pick grit and feed, and again in the late afternoon. Midday they sit in thick cover.'],
      ['Weather', 'After rain they come out to open trails to dry off. On windy days they hold tight and flush wild, so hunt sheltered valleys.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (c.windkm > 20) { p -= 10; h.push('Windy: grouse flush wild. Walk sheltered valleys and thick cover.'); }
      if (raining(c)) { p -= 5; h.push('Rain: birds sit tight under conifers. Right after it stops, try trail edges.'); }
      if (c.month >= 9 && c.month <= 10) { p += 5; h.push('Fall shuffle: young birds spread out and turn up in unusual spots.'); }
      return { p, h, s: [[c.rise, new Date(+c.rise + 3 * H)], [new Date(+c.set - 3 * H), c.set]] }; } },
  turkey: { kind: 'hunt', n: 'Wild turkey', match: /turkey/i,
    sum: 'Roost in tall trees, gobble at dawn, strut in open fields. Spring is all about the morning.',
    guide: [
      ['Spring pattern', 'Gobblers sound off on the roost just before sunrise, fly down to an open strut zone (a field edge or clearing) to meet hens, then wander and feed through the morning. Late morning can be good when hens leave to nest.'],
      ['Setting up', 'Roost birds the evening before by listening at dusk. Next morning get within 150 m without being seen, set up against a wide tree and call lightly. Turkeys see colour and movement extremely well.'],
      ['Weather', 'Calm, clear mornings bring the most gobbling. Wind and rain quiet them, and in rain they go to open fields where they can see.'],
      ['Fall', 'Flocks of hens and young birds. Break up a flock and call them back with lost yelps and kee-kees.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (c.month >= 4 && c.month <= 5) { p += 10; h.push('Spring season: be set up before light. Gobbling peaks in the half hour before sunrise.'); }
      if (c.windkm > 18) { p -= 10; h.push('Windy: gobbles don\'t carry. Hunt field edges where you can see.'); }
      if (raining(c)) { p -= 5; h.push('Rain: turkeys go to open fields. Glass and set up on the edges.'); }
      if (clearSky(c) && c.windkm < 10) { p += 5; h.push('Calm and clear: a great morning for gobbling.'); }
      return { p, h, s: [[new Date(+c.rise - 18e5), new Date(+c.rise + 3 * H)]] }; } },

  walleye: { kind: 'fish', n: 'Walleye', match: /walleye|pickerel/i,
    sum: 'Big eyes that hate bright light. Low light, wind and chop bring them up to feed.',
    guide: [
      ['Light', 'Walleye see well in dim light and avoid bright sun. They feed most at dawn, dusk, after dark, and through the day when it\'s cloudy or the wind puts a chop on the water ("walleye chop").'],
      ['Wind', 'Wind pushes plankton and baitfish onto the shore it blows into. Fish that windblown side: points, shoals and the first drop-off.'],
      ['Through the year', 'Spring: spawn on rocky shoals and below rapids at about 6 to 10° water, then hang nearby. Summer: deeper edges, humps and mud flats, 15 to 30 ft, moving shallower at night. Fall: shallow rocky points and shoals again, especially at dusk. Winter: near the edges of flats and humps at first and last light.'],
      ['Structure', 'Points, saddles between islands, rock-to-sand or rock-to-mud transitions, weed edges and neck-downs with current.'],
      ['Weather', 'Stable or falling pressure is good. The day after a cold front (clear sky, rising pressure) is tough: go deeper, slower, and smaller.'],
    ],
    rules: c => { const h = []; let p = 0; const wt = waterTemp(c);
      if (overcast(c)) { p += 10; h.push('Cloudy: walleye feed through the day, not just at dawn and dusk.'); } else if (clearSky(c) && !iceSeason(c)) { p -= 5; h.push('Bright sun: walleye go deeper or into weeds. Fish the edges in deeper water midday.'); }
      if (c.windkm >= 10 && c.windkm <= 30 && !iceSeason(c)) { p += 10; h.push(`Wind from the ${c.wind} at ${c.windkm} km/h: fish the ${opp(c.wind)} shore and points it blows into. That's where the baitfish end up.`); }
      if (front(c) === 'after') { p -= 12; h.push('Day after a front: walleye sulk. Go slower, use smaller bait, and fish tight to the bottom.'); }
      else if (front(c) === 'before') { p += 8; h.push('Falling pressure: a good feeding window, often in the hours before the weather turns.'); }
      if (iceSeason(c)) h.push('Ice season: fish the edges of flats and humps in 15 to 30 ft at first and last light.');
      else if (wt >= 18) h.push(`Summer water (about ${wt}°): walleye sit deeper by day, 15 to 30 ft on edges and humps, and come shallow at dusk.`);
      else if (wt <= 12 && c.month >= 9) h.push('Cooling fall water: walleye move shallow to rocky points and shoals, best at dusk.');
      return { p, h, s: [dawn(c), dusk(c)] }; } },
  smallmouth: { kind: 'fish', n: 'Smallmouth bass', match: /smallmouth/i,
    sum: 'Rock fish. Points, shoals and boulders, and they love wind on the rocks.',
    guide: [
      ['Where', 'Rocky points, shoals, boulder fields, gravel flats and drop-offs. In rivers: current seams behind rocks.'],
      ['Through the year', 'Spring: spawn on gravel in 2 to 10 ft at about 15 to 18° water. Summer: rock humps and points 10 to 25 ft. Fall: they school up and feed hard on points before moving deep.'],
      ['Weather', 'Wind on the rocks turns them on. After a cold front they hold tight to the bottom: slow down and use a tube or drop shot.'],
    ],
    rules: c => { const h = []; let p = 0; const wt = waterTemp(c);
      if (iceSeason(c) || wt < 8) { p -= 20; h.push('Cold water: smallmouth are deep and barely feeding.'); }
      if (c.windkm >= 8 && c.windkm <= 28 && wt >= 8) { p += 8; h.push(`Fish wind-blown rocky points on the ${opp(c.wind)} side.`); }
      if (front(c) === 'after') { p -= 10; h.push('Post-front: slow presentations tight to the bottom.'); }
      if (wt >= 18) h.push('Summer: offshore rock humps and points in 10 to 25 ft.');
      return { p, h, s: [dawn(c), dusk(c)] }; } },
  largemouth: { kind: 'fish', n: 'Largemouth bass', match: /largemouth/i,
    sum: 'Cover fish. Weeds, docks, fallen trees and lily pads in warm, shallow bays.',
    guide: [
      ['Where', 'Shallow, weedy bays, lily pads, docks, fallen trees and weed edges. The thicker the cover on a sunny day, the better.'],
      ['Through the year', 'They warm up early in shallow, dark-bottomed bays in spring. Summer: weed edges and under cover by day, shallow at dawn and dusk. Fall: they follow baitfish to the backs of bays.'],
      ['Weather', 'Low light and warm stable weather are best, with topwater at dawn and dusk. After a front, pitch baits right into the thickest cover.'],
    ],
    rules: c => { const h = []; let p = 0; const wt = waterTemp(c);
      if (iceSeason(c) || wt < 10) { p -= 20; h.push('Cold water: largemouth are slow and deep.'); }
      if (clearSky(c) && wt >= 15) h.push('Sunny: bass tuck under docks, pads and the thickest weeds.');
      if (overcast(c) && wt >= 15) { p += 8; h.push('Cloudy: bass roam weed edges. Moving baits work.'); }
      if (front(c) === 'after') { p -= 10; h.push('After a front: pitch into the heaviest cover and go slow.'); }
      return { p, h, s: [dawn(c), dusk(c)] }; } },
  pike: { kind: 'fish', n: 'Northern pike', match: /pike|jackfish/i,
    sum: 'Weed-edge ambushers that like cooler water and feed well on grey, windy days.',
    guide: [
      ['Where', 'Weed edges and weedy bays, especially cabbage weed. In spring, shallow dark bays warm first after the ice goes out. Big pike go deeper and cooler in summer.'],
      ['Weather', 'Pike handle cold water well and feed in all seasons. Overcast, windy days and the hours before a front are good.'],
      ['Ice fishing', 'Tip-ups with dead bait on weed edges in 5 to 15 ft, best in the morning.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (overcast(c)) { p += 6; h.push('Overcast: pike cruise the weed edges.'); }
      if (front(c) === 'before') { p += 8; h.push('Weather coming: pike often feed hard before it.'); }
      if (iceSeason(c)) h.push('Tip-ups on weed edges in 5 to 15 ft, best in the morning.');
      else if (c.month >= 4 && c.month <= 5) { p += 5; h.push('Spring: shallow, dark-bottomed bays warm first and hold pike.'); }
      return { p, h, s: [dawn(c), [new Date(+c.rise + 2 * H), new Date(+c.rise + 5 * H)]] }; } },
  laketrout: { kind: 'fish', n: 'Lake trout', match: /lake trout|laker/i,
    sum: 'Cold-water fish. Shallow after ice-out and in fall, deep and cold through summer.',
    guide: [
      ['Water temperature', 'Lake trout want water around 10°. In summer that means deep: 50 to 100 ft below the warm surface layer. After ice-out and in late fall they come shallow along rocky shores.'],
      ['Winter', 'Ice fishing over deep basins and off points that drop to deep water. They roam a lot, so jig with flash to call them in.'],
      ['Seasons', 'In much of Ontario, lake trout seasons close in the fall to protect spawning on rocky shoals. Check your zone\'s season.'],
    ],
    rules: c => { const h = []; let p = 0; const wt = waterTemp(c);
      if (iceSeason(c)) { p += 5; h.push('Ice season: jig off points that fall into deep water. Lakers roam, so move if nothing shows.'); }
      else if (wt >= 15) { h.push('Warm surface: lake trout are deep, 50 ft or more. Fish near bottom over deep basins.'); }
      else { p += 8; h.push('Cool surface water: lake trout can be near the surface along rocky shores.'); }
      return { p, h, s: [dawn(c), [new Date(+c.rise + 2 * H), new Date(+c.rise + 5 * H)]] }; } },
  muskie: { kind: 'fish', n: 'Muskie', match: /musk/i,
    sum: 'The fish of ten thousand casts. Weed edges and rock, low light, and weather changes.',
    guide: [
      ['Where', 'Weed edges, rocky points and reefs, and saddles between them, near deep water.'],
      ['Timing', 'Low light, the hours before a front, and moonrise and moonset are known windows. Fall brings the biggest fish shallow.'],
      ['How', 'Big baits, and a figure-eight at the boat on every cast. Handle with care: release them fast and support the belly.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (front(c) === 'before') { p += 10; h.push('Pressure dropping: one of the best muskie windows.'); }
      if (c.month >= 9 && c.month <= 11) { p += 5; h.push('Fall: big muskie feed shallow on weed edges and rock.'); }
      if (iceSeason(c)) { p -= 20; h.push('Muskie season is closed in winter in Ontario.'); }
      return { p, h, s: [dawn(c), dusk(c)] }; } },
  perch: { kind: 'fish', n: 'Yellow perch', match: /perch/i,
    sum: 'Schooling fish on weed edges and flats. Find one and you find many.',
    guide: [
      ['Where', 'Weed edges, sand and mud flats in 8 to 25 ft. They travel in schools, so keep moving until you find them.'],
      ['Timing', 'Perch feed through the day and go quiet at dark. Midday sun is fine.'],
      ['Ice fishing', 'Small jigs tipped with a minnow head on flats near weeds. Jig just off the bottom.'],
    ],
    rules: c => { const h = []; let p = 0;
      if (clearSky(c)) { p += 3; h.push('Bright day: perch bite well midday.'); }
      if (iceSeason(c)) h.push('Ice: small jigs on mud flats near weed edges, just off the bottom.');
      return { p, h, s: [[new Date(+c.rise + 2 * H), new Date(+c.set - 2 * H)]] }; } },
  brookie: { kind: 'fish', n: 'Brook trout', match: /brook trout|speckled|brookie/i,
    sum: 'Cold, clean water: shaded streams, springs and small lakes.',
    guide: [
      ['Where', 'Cold, clean streams and small lakes. In streams: undercut banks, pools below riffles, logjams and shade. In lakes: spring holes and inlets in summer.'],
      ['Water temperature', 'Brook trout want water under about 18°. On hot days they gather where cold springs come in.'],
      ['Approach', 'Stay low and quiet. They spook easily in clear water.'],
    ],
    rules: c => { const h = []; let p = 0; const wt = waterTemp(c);
      if (wt >= 20) { p -= 8; h.push('Warm water: brook trout gather at spring holes and cold inlets.'); }
      if (overcast(c)) { p += 5; h.push('Overcast: trout feed more boldly.'); }
      return { p, h, s: [dawn(c), dusk(c)] }; } },
};

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const opp = w => w ? DIRS[(DIRS.indexOf(w) + 4) % 8] : '';
// Feeding times (solunar) help fish more than game, so fish get them as extra windows.
export function read(key, c, fits = []) {
  const s = SPECIES[key]; if (!s) return null;
  const r = s.rules(c); let score = 50 + r.p;
  const wins = [...r.s];
  if (s.kind === 'fish' && c.major) { for (const m of c.major) wins.push(around(m)); score += 3; }
  if (c.pop >= 80 && !storm(c)) r.h.push(`${c.pop}% chance of rain today: bring rain gear.`);
  if (storm(c)) { score -= 10; r.h.unshift('Thunderstorms: stay off the water and out of open ridges until they pass.'); }
  if (fits.length) { score += Math.min(12, fits.length * 4); r.h.unshift(`Today fits your own good days: ${fits.map(fitText).join(', ')}.`); }
  score = Math.max(0, Math.min(100, score));
  const now = c.now, day = wins.filter(([a, b]) => b > now).sort((a, b) => a[0] - b[0]);
  return { level: score >= 65 ? 'Good' : score >= 45 ? 'Fair' : 'Slow', score, hints: r.h.slice(0, 5), windows: merge(day) };
}
function merge(w) { const o = []; for (const [a, b] of w) { const l = o.at(-1); if (l && a <= l[1]) l[1] = new Date(Math.max(+l[1], +b)); else o.push([a, b]); } return o.slice(0, 3); }
// Your past days like today: same species, your own logs, similar wind, temperature and pressure trend, within six weeks of the date in any year.
export function likeToday(logs, c) {
  const dow = d => { const x = new Date(d + 'T12:00'); return x.getMonth() * 31 + x.getDate(); }, today = (c.month - 1) * 31 + c.day;
  return logs.map(r => { const d = r.data; let s = 0;
    if (d.wind && c.wind) { const k = Math.abs(DIRS.indexOf(d.wind) - DIRS.indexOf(c.wind)); s += [3, 2, 0, -1, -2][Math.min(k, 8 - k)] ?? -2; }
    if (d.temp != null && d.temp !== '' && c.temp != null) s += Math.max(-2, 2 - Math.abs(+d.temp - c.temp) / 3);
    if (d.ptrend && c.trend) s += d.ptrend === c.trend ? 2 : -1;
    if (d.date) { const g = Math.abs(dow(d.date) - today); s += Math.min(g, 372 - g) <= 42 ? 1.5 : -1; }
    if (d.result === 'Nothing seen') s -= 3;
    return { r, s }; }).filter(x => x.s >= 4).sort((a, b) => b.s - a.s).slice(0, 2).map(x => x.r);
}

// ---- your patterns: what your own good days had in common, per species ----
// A day counts as good unless the result is 'Nothing seen'. Each factor shows the value most of your good days had,
// once at least 2 good days share it and it covers at least 40% of the good days that recorded that factor.
const hr = t => { const h = +String(t || '').slice(0, 2); return Number.isFinite(h) && t ? h : null; };
export const PFACT = [
  ['time', 'Time of day', d => { const h = hr(d.time); return h == null ? null : h < 5 ? 'Night' : h < 9 ? 'Early morning (5 to 9)' : h < 12 ? 'Late morning (9 to noon)' : h < 15 ? 'Midday (noon to 3)' : h < 18 ? 'Afternoon (3 to 6)' : h < 21 ? 'Evening (6 to 9)' : 'Night'; }],
  ['wind', 'Wind from', d => d.wind || null],
  ['speed', 'Wind speed', d => d.windkm === '' || d.windkm == null ? null : +d.windkm < 8 ? 'Calm (under 8 km/h)' : +d.windkm < 20 ? 'Light (8 to 20 km/h)' : +d.windkm < 35 ? 'Breezy (20 to 35 km/h)' : 'Windy (35 km/h or more)'],
  ['pres', 'Air pressure', d => d.ptrend ? d.ptrend.charAt(0).toUpperCase() + d.ptrend.slice(1) : null],
  ['temp', 'Temperature', d => d.temp === '' || d.temp == null ? null : +d.temp < 0 ? 'Below 0°' : +d.temp < 10 ? '0 to 9°' : +d.temp < 20 ? '10 to 19°' : '20° or warmer'],
  ['moon', 'Moon', d => !d.moon ? null : /New|crescent/.test(d.moon) ? 'New or crescent moon' : /quarter/i.test(d.moon) ? 'Half moon' : 'Full or gibbous moon'],
  ['month', 'Month', d => d.date ? new Date(d.date + 'T12:00').toLocaleDateString('en-CA', { month: 'long' }) : null],
];
export const NEED = 4;
export function patterns(logs) {
  const good = logs.filter(r => r.data.result !== 'Nothing seen'), bad = logs.length - good.length;
  if (good.length < NEED) return { need: NEED - good.length, good: good.length };
  const rows = [];
  for (const [k, label, f] of PFACT) {
    const n = {}; let known = 0;
    for (const r of good) { const v = f(r.data); if (v) { n[v] = (n[v] || 0) + 1; known++; } }
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 2 && top[1] / known >= .4) {
      // How often that value came up empty, when you logged 'Nothing seen' days too.
      const empty = logs.filter(r => r.data.result === 'Nothing seen' && f(r.data) === top[0]).length;
      rows.push({ k, label, v: top[0], n: top[1], of: known, empty });
    }
  }
  return { good: good.length, bad, rows };
}
// Today's values in the same buckets, to see which of your patterns today fits.
export const fitText = f => { const v = f.v.replace(/ \(.*\)/, ''); return f.k === 'wind' ? v + ' wind' : f.k === 'pres' ? v.toLowerCase() + ' pressure' : f.k === 'speed' ? v.toLowerCase() + ' wind' : f.k === 'month' || f.k === 'temp' ? v : v.toLowerCase(); };
export function todayFits(p, c) {
  if (!p?.rows) return [];
  const d = { time: null, wind: c.wind, windkm: c.windkm, ptrend: c.trend, temp: c.temp, moon: c.moon?.name, date: `${c.now.getFullYear()}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}` };
  return p.rows.filter(r => r.k !== 'time' && PFACT.find(x => x[0] === r.k)[2](d) === r.v);
}
