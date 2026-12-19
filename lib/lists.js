// Built-in suggestions for a trip: packing list, meal plan and prep reminders.
// They come from the trip type, the month, how many nights and how many people. No AI and no connection needed:
// to change what Tailgate suggests, edit the lists here.
export const TRIP_TYPES = ['Hunting', 'Fishing', 'Ice fishing', 'Camping', 'Backcountry canoe trip', 'Hiking', 'ATV', 'Snowmobiling', 'Boating', 'Cottage weekend', 'Scouting', 'Other'];
export const GEAR_GROUPS = ['Licences', 'Safety', 'Hunting', 'Fishing', 'Paddling', 'Camp', 'Cooking', 'Clothing', 'Equipment', 'Food'];

const BASE = [['Headlamp and spare batteries', 'Safety'], ['First aid kit', 'Safety'], ['Phone power bank and cables', 'Safety'], ['Map, compass or GPS', 'Safety'],
  ['Knife or multitool', 'Equipment'], ['Lighter and waterproof matches', 'Equipment'], ['Water bottles', 'Food'], ['Garbage bags', 'Camp'],
  ['Toilet paper and hand sanitizer', 'Camp'], ['Rain jacket', 'Clothing'], ['Extra socks', 'Clothing']];
const NIGHT = [['Tent or shelter', 'Camp'], ['Sleeping bag', 'Camp'], ['Sleeping pad', 'Camp'], ['Pillow', 'Camp'], ['Tarp and rope', 'Camp'], ['Camp chairs', 'Camp'],
  ['Camp stove and fuel', 'Cooking'], ['Pots, pan and utensils', 'Cooking'], ['Plates, bowls and cups', 'Cooking'], ['Dish soap and scrubber', 'Cooking'], ['Cooler and ice', 'Cooking'],
  ['Toiletries and towel', 'Clothing'], ['Change of clothes for each day', 'Clothing']];
const FISH = [['Outdoors Card and fishing licence', 'Licences'], ['Rods and reels', 'Fishing'], ['Tackle box', 'Fishing'], ['Spare line', 'Fishing'], ['Pliers and hook remover', 'Fishing'],
  ['Landing net', 'Fishing'], ['Measuring tape or board', 'Fishing'], ['Scale', 'Fishing'], ['Bait', 'Fishing'], ['Fish cooler or stringer', 'Fishing'], ['Polarized sunglasses', 'Clothing']];
const PADDLE = [['Life jacket for each person', 'Safety'], ['Bailer, whistle and throw rope', 'Safety']];
const KIT = {
  Hunting: [['Outdoors Card, licence and tags', 'Licences'], ['Firearm or bow, in a case', 'Hunting'], ['Trigger or cable lock', 'Hunting'], ['Ammo or arrows', 'Hunting'],
    ['Hunter orange vest and hat', 'Hunting'], ['Binoculars', 'Hunting'], ['Rangefinder', 'Hunting'], ['Field dressing kit and gloves', 'Hunting'], ['Game bags', 'Hunting'],
    ['Drag rope', 'Hunting'], ['Calls and scent control', 'Hunting'], ['Seat cushion or stool', 'Hunting'], ['Safety harness for tree stands', 'Safety']],
  Fishing: [...FISH, ...PADDLE],
  'Ice fishing': [...FISH, ['Auger and spare blade', 'Fishing'], ['Ice shelter', 'Fishing'], ['Heater and propane', 'Fishing'], ['Sled', 'Fishing'], ['Slush skimmer', 'Fishing'],
    ['Tip-ups', 'Fishing'], ['Ice picks for each person', 'Safety'], ['Spud bar to test the ice', 'Safety'], ['Ice cleats', 'Safety'], ['Insulated boots and bibs', 'Clothing']],
  Camping: [['Campsite booking or permit', 'Licences'], ['Axe or saw', 'Camp'], ['Firestarter', 'Camp'], ['Lantern', 'Camp']],
  'Backcountry canoe trip': [['Park permit', 'Licences'], ['Canoe', 'Paddling'], ['Paddles and a spare', 'Paddling'], ['Dry bags', 'Paddling'], ['Portage pack or barrel', 'Paddling'],
    ...PADDLE, ['Water filter', 'Cooking'], ['Rope or barrel to hang food from bears', 'Camp']],
  Hiking: [['Daypack', 'Equipment'], ['Trail snacks', 'Food'], ['Hiking boots', 'Clothing'], ['Warm layer', 'Clothing'], ['Whistle', 'Safety'], ['Trail map', 'Safety']],
  ATV: [['Helmet', 'Safety'], ['Goggles and gloves', 'Safety'], ['Registration and insurance', 'Licences'], ['Trail permit, for permit trails', 'Licences'],
    ['Tool kit and tire plug kit', 'Equipment'], ['Tow strap', 'Equipment'], ['Spare fuel', 'Equipment']],
  Snowmobiling: [['Helmet', 'Safety'], ['Trail permit, for OFSC trails', 'Licences'], ['Registration and insurance', 'Licences'], ['Spare belt and spark plugs', 'Equipment'],
    ['Tow rope', 'Equipment'], ['Ice picks', 'Safety'], ['Snowmobile suit and boots', 'Clothing']],
  Boating: [['Pleasure Craft Operator Card', 'Licences'], ['Boat licence or registration', 'Licences'], ...PADDLE, ['Anchor and rope', 'Equipment'], ['Fuel', 'Equipment']],
  'Cottage weekend': [['Sheets and towels', 'Camp'], ['Games and cards', 'Camp'], ['Swimsuits', 'Clothing']],
  Scouting: [['Trail cameras and SD cards', 'Hunting'], ['Spare batteries for trail cams', 'Hunting'], ['Binoculars', 'Hunting'], ['Flagging tape', 'Hunting']],
};
const DAYTRIP = new Set(['Hiking', 'ATV', 'Snowmobiling', 'Scouting', 'Boating']);

const MEALS = {
  Breakfast: ['Eggs, bacon and toast', 'Pancakes and sausages', 'Oatmeal and fruit', 'Breakfast burritos', 'Bagels and peanut butter'],
  Lunch: ['Sandwiches or wraps', 'Hot dogs', 'Chili, made ahead', 'Soup and grilled cheese', 'Pasta salad'],
  Dinner: ['Steaks and foil-pack potatoes', 'Burgers and corn', 'Spaghetti with meat sauce', 'Chicken fajitas', 'Pork chops and rice', 'Sausages and perogies'],
};
const LIGHT = { Breakfast: ['Instant oatmeal', 'Granola and powdered milk'], Lunch: ['Wraps with salami and cheese', 'Crackers, cheese and pepperoni'], Dinner: ['Dehydrated meals', 'Pasta with pesto', 'Rice and beans'] };

const PREP = {
  all: [['Check that licences and permits are valid', 14], ['Check the weather forecast', 2], ['Tell someone at home where you are going and when you will be back', 1],
    ['Charge phones, power banks and headlamps', 1]],
  Hunting: [['Scout and check trail cams', 21], ['Sight in the rifle or tune the bow', 14], ['Check the season dates and rules for your WMU', 7]],
  Fishing: [['Spool fresh line and check the reels', 7], ['Check the season and limits for your zone and lake', 7], ['Check the boat, motor, trailer lights and safety kit', 7]],
  'Ice fishing': [['Spool fresh line and check the reels', 7], ['Check the season and limits for your zone and lake', 7], ['Check local ice reports', 2]],
  Camping: [['Book the campsite or permit', 30]],
  'Backcountry canoe trip': [['Book the park permit and campsites', 30], ['Plan the route and portages', 14]],
  ATV: [['Buy or renew the trail permit', 14], ['Service the machine', 14], ['Check trail conditions', 1]],
  Snowmobiling: [['Buy or renew the trail permit', 14], ['Service the machine', 14], ['Check trail conditions', 1]],
  Boating: [['Check the boat, motor, trailer lights and safety kit', 7]],
  Hiking: [['Check trail conditions and closures', 2]],
};

const add = (s, n) => { const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d + n); return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const uniq = a => { const s = new Set(); return a.filter(([t]) => !s.has(t.toLowerCase()) && s.add(t.toLowerCase())); };

// The packing list Tailgate starts from for a type of trip, before the month and nights are known.
export function starter(type, overnight = !DAYTRIP.has(type)) {
  return uniq([...BASE, ...(overnight ? NIGHT : []), ...(KIT[type] || [])]).map(([t, cat]) => ({ t, cat }));
}

// type, nights, month (1-12), people, place, start (YYYY-MM-DD) => { gear, food, prep }
export function suggestTrip({ type, nights = 0, month = new Date().getMonth() + 1, people = 1, place = '', start = '' }) {
  const cold = month >= 11 || month <= 3, bugs = month >= 5 && month <= 8, light = /canoe|Hiking/.test(type || '');
  const gear = starter(type, nights > 0);
  if (cold) gear.push({ t: 'Toque, gloves and warm layers', cat: 'Clothing' }, { t: 'Hand and toe warmers', cat: 'Clothing' }, { t: 'Insulated boots', cat: 'Clothing' }, { t: 'Thermos', cat: 'Cooking' });
  if (cold && nights) gear.push({ t: 'Sleeping bag rated for the cold', cat: 'Camp' });
  if (bugs) gear.push({ t: 'Bug spray', cat: 'Clothing' }, { t: 'Sunscreen and a hat', cat: 'Clothing' });
  if (month >= 5 && month <= 6) gear.push({ t: 'Bug net for blackflies', cat: 'Clothing' });
  const seen = new Set(), g = gear.filter(x => !seen.has(x.t.toLowerCase()) && seen.add(x.t.toLowerCase()));

  // Meal plan: arrive for lunch on the first day, leave after lunch on the last.
  const food = [], days = nights + 1, pick = (meal, i) => { const m = (light ? LIGHT : MEALS)[meal]; return m[i % m.length]; };
  for (let i = 0; i < days; i++) {
    const day = start ? add(start, i) : '';
    for (const meal of ['Breakfast', 'Lunch', 'Dinner']) {
      if (days > 1 && ((i === 0 && meal === 'Breakfast') || (i === days - 1 && meal === 'Dinner'))) continue;
      if (days === 1 && meal !== 'Lunch') continue;
      let t = pick(meal, i);
      if (meal === 'Dinner' && i === 0 && /Fishing/.test(type || '')) t = 'Fish fry: breading, oil and lemons (plus a backup meal)';
      if (meal === 'Dinner' && i === 1 && type === 'Hunting') t = 'Venison chili or stew';
      food.push({ t, meal, day, qty: people > 1 ? 'for ' + people : '' });
    }
  }
  food.push({ t: 'Trail mix, jerky and granola bars', meal: 'Snacks', day: '', qty: '' },
    { t: 'Drinking water', meal: 'Drinks', day: '', qty: 'about ' + 4 * people * days + ' L (4 L each a day)' },
    { t: cold ? 'Coffee, tea and hot chocolate' : 'Coffee and tea', meal: 'Drinks', day: '', qty: '' },
    { t: 'Juice, pop or sports drinks', meal: 'Drinks', day: '', qty: '' });

  const prep = uniq([...PREP.all, ...(PREP[type] || []), ...(nights ? [['Buy groceries and ice', 1]] : []),
    ...(/park/i.test(place) && !/permit/i.test(JSON.stringify(PREP[type] || [])) ? [['Book the park permit or campsite', 30]] : [])])
    .map(([t, n]) => ({ t, due: start ? add(start, -n) : '' }));
  return { gear: g, food, prep };
}
