// Pick lists for My loadout: common hunting and fishing gear sold in Canada.
// Every box still takes typing, so these only need to cover the usual choices.
// Each kind has its boxes (f), how to name the item (title) and the short line under it (det).

// 'Make|Model, Model; Make|Model' -> { Make: [Model, Model] }
const M = s => Object.fromEntries(s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [a, b = ''] = x.split('|'); return [a.trim(), b.split(',').map(y => y.trim()).filter(Boolean)]; }));
const L = s => s.split(',').map(x => x.trim()).filter(Boolean);
const uniq = a => [...new Set(a.filter(Boolean))];
// Makes for a type (or every type when none is picked), and models for a make.
const makesOf = (by, type) => uniq((by[type] ? [by[type]] : Object.values(by)).flatMap(Object.keys)).sort((a, b) => a.localeCompare(b));
const modelsOf = (by, type, make) => uniq((by[type] ? [by[type]] : Object.values(by)).flatMap(t => Object.entries(t).filter(([k]) => !make || k.toLowerCase() === make.toLowerCase()).flatMap(([, v]) => v)));
const join = (...a) => a.filter(Boolean).join(', ');
const mm = v => [v.make, v.model].filter(Boolean).join(' ');

/* ---- guns ---- */
const GUNS = {
  Rifle: M(`Tikka|T3x Lite, T3x Hunter, T3x Superlite, T3x Arctic, T3x Varmint, T3x Ace Game;
    Savage|110 Hunter, 110 Apex Hunter XP, 110 Storm, 110 Ultralite, Axis II, Axis II XP, 11 Trophy Hunter;
    Remington|700 BDL, 700 ADL, 700 SPS, 700 CDL, 783, Model 7;
    Ruger|American, American Gen II, American Predator, M77 Hawkeye, Mini-14, No. 1;
    Winchester|Model 70 Featherweight, Model 70 Extreme Weather, XPR, XPR Hunter, Model 94;
    Browning|X-Bolt Hunter, X-Bolt Pro, X-Bolt Stalker, A-Bolt, AB3, BAR Mk 3, BLR Lightweight;
    Bergara|B-14 Hunter, B-14 Ridge, B-14 Wilderness, Premier Mountain;
    Sako|85 Hunter, 90 Adventure, 90 Hunter;
    Weatherby|Vanguard, Vanguard Weatherguard, Mark V;
    Howa|1500 Hunter, 1500 Mini Action;
    Marlin|336, 1895, 1894;
    Henry|Long Ranger, Side Gate, Big Boy, Lever Action .30-30;
    Mossberg|Patriot, MVP;
    CZ|557, 600 Alpha, 600 Lux;
    Kimber|84M Hunter, Adirondack;
    Christensen Arms|Mesa, Ridgeline, Ridgeline FFT;
    Lee-Enfield|No. 4 Mk I, No. 1 Mk III;
    Norinco|M14, JW-15;
    Mauser|M18, 98`),
  Shotgun: M(`Remington|870 Express, 870 Wingmaster, 1100, 11-87, V3;
    Mossberg|500, 535, 835 Ulti-Mag, 930, 940 Pro;
    Benelli|Super Black Eagle 3, M2, Montefeltro, Nova, Super Nova, Ethos;
    Beretta|A300 Outlander, A400 Xtreme Plus, 686 Silver Pigeon, 1301;
    Browning|A5, Maxus II, BPS, Citori, Cynergy, Silver;
    Winchester|SX4, SXP, Model 12;
    Franchi|Affinity 3, Affinity 3.5, Instinct;
    Stoeger|M3000, M3500, P3000, P3500, Condor, Coach Gun;
    CZ|Sharp-Tail, Drake, Redhead, 1012;
    Weatherby|Element, SA-08, PA-08;
    Retay|Masai Mara, Gordion`),
  Muzzleloader: M(`CVA|Accura V2, Accura LR-X, Wolf, Optima V2, Paramount;
    Thompson/Center|Encore Pro Hunter, Triumph, Impact, Omega;
    Traditions|Vortek StrikerFire, Buckstalker, Pursuit, NitroFire, Hawken;
    Knight|Disc Extreme, Mountaineer, Littlehorn`),
  'Rimfire rifle': M(`Ruger|10/22, 10/22 Takedown, American Rimfire, Precision Rimfire;
    CZ|457 American, 457 Varmint, 457 Lux;
    Savage|Mark II, Rascal, A17, A22, 93R17;
    Marlin|Model 60, XT-22, 795;
    Henry|Classic Lever Action, Frontier, Golden Boy;
    Tikka|T1x;
    Anschutz|1416, 1712;
    Browning|T-Bolt, Buck Mark;
    Remington|597`),
  Handgun: M(`Glock|17, 19, 20;
    Ruger|Mark IV, Super Redhawk, Blackhawk;
    Smith & Wesson|Model 29, Model 686, M&P;
    Sig Sauer|P320, P365`),
  'Air rifle': M(`Gamo|Swarm, Varmint, Whisper;
    Crosman|Fury, Benjamin Marauder, Benjamin Trail;
    Umarex|Synergis, Gauntlet;
    Hatsan|Edge, Mod 125`),
};
const CAL = {
  Rifle: L('.223 Rem, .22-250 Rem, .243 Win, 6mm Creedmoor, 6.5 Creedmoor, 6.5 PRC, 6.5x55 Swede, .25-06 Rem, .270 Win, .270 WSM, 7mm-08 Rem, 7mm Rem Mag, 7mm PRC, .280 Ackley Improved, .308 Win, .30-06 Sprg, .300 Win Mag, .300 WSM, .300 PRC, .30-30 Win, .303 British, 7.62x39, 8mm Mauser, .338 Win Mag, .35 Whelen, .350 Legend, .375 H&H, .444 Marlin, .45-70 Govt, .450 Bushmaster'),
  Shotgun: L('12 gauge, 20 gauge, 16 gauge, 28 gauge, .410 bore, 10 gauge'),
  Muzzleloader: L('.50 cal, .45 cal, .54 cal, .58 cal'),
  'Rimfire rifle': L('.22 LR, .22 WMR, .17 HMR, .17 WSM, .22 Short'),
  Handgun: L('9mm, .357 Mag, .44 Mag, .45 ACP, .22 LR, 10mm'),
  'Air rifle': L('.177, .22, .25'),
};
const SCOPES = L(`Vortex Crossfire II 3-9x40, Vortex Crossfire II 4-12x44, Vortex Diamondback 3-9x40, Vortex Diamondback 4-12x40, Vortex Viper HD 3-15x44, Vortex Strike Eagle 1-8x24,
  Leupold VX-Freedom 3-9x40, Leupold VX-Freedom 4-12x40, Leupold VX-3HD 3.5-10x40, Leupold VX-5HD 3-15x44,
  Bushnell Banner 3-9x40, Bushnell Trophy 3-9x40, Bushnell Engage 3-9x40, Bushnell Prime 3-12x40,
  Burris Fullfield E1 3-9x40, Burris Droptine 3-9x40, Burris Signature HD 3-15x44,
  Zeiss Conquest V4 3-12x56, Zeiss Conquest V4 4-16x44, Zeiss V6 2.5-15x56,
  Swarovski Z3 3-9x36, Swarovski Z5 3.5-18x44, Sig Sauer Whiskey3 3-9x40, Sig Sauer Whiskey5 3-15x44,
  Athlon Argos BTR 6-24x50, Athlon Talos 4-16x40, Trijicon AccuPoint 3-9x40, Meopta Optika6 3-18x56,
  Holosun red dot, Vortex Venom red dot, Aimpoint red dot, Iron sights, Peep sight, Ghost ring sights`);

/* ---- bows ---- */
const BOWS = {
  Compound: M(`Mathews|V3X 29, V3X 33, Lift 29.5, Lift 33, Phase4, Atlas, Triax, VXR;
    Hoyt|RX-8 Ultra, RX-7, Ventum Pro 33, Torrex XT, Carbon RX-5, Redwrx;
    PSE|Evolve NXT, Drive NXT, Stinger ATK, Fortis, Brute;
    Bear Archery|Legit, Species EV, Cruzer G3, Royale, Execute, Inspire;
    Bowtech|Realm SR6, SR350, Core SR, Solution SS, Amplify;
    Elite|Era, Omni, Envision, Ritual;
    Prime|Revex 4, Revex 6, Logic;
    Diamond|Edge 320, Infinite 305, Edge Max;
    Xpedition|Xcursion, Mxr;
    Obsession|Def-Con M6, Fusion 7;
    Darton|Sequel ST2`),
  Crossbow: M(`TenPoint|Viper S440, Titan 400, Flatline 460, Siege RS410, Nitro 505, Havoc RS440;
    Ravin|R10, R10X, R26, R29X, R500;
    Barnett|Whitetail Hunter STR, XP380, Hyper Ghost 425, Explorer XP400, Wildcat;
    Excalibur|Micro 360 TD, Micro 380, Assassin 420 TD, Twinstrike TAC360;
    Wicked Ridge|M-370, Rampage XS, Invader 400;
    CenterPoint|Sniper Elite 385, Amped 425, Wrath 430;
    Killer Instinct|Swat X1, Lethal 405, Ripper 425;
    Mission|Sub-1, Sub-1 Lite;
    Bear X|Constrictor, Intense CDX, Torrix FFT`),
  Recurve: M(`Samick|Sage, Discovery, Journey;
    Bear Archery|Grizzly, Kodiak, Super Kodiak, Cub;
    Hoyt|Satori, Buffalo;
    PSE|Night Hawk, Kingfisher;
    Martin|Hunter, Jaguar;
    SAS|Courage, Explorer;
    Southwest Archery|Spyder`),
  Longbow: M(`Bear Archery|Montana, Patriot, Takedown Longbow;
    Martin|Savannah;
    Bodnik|Slick Stick;
    Three Rivers|Ozark Hunter;
    Damon Howatt|Hunter`),
};
const DRAW = { Crossbow: L('150 lb, 165 lb, 175 lb, 185 lb, 200 lb, 225 lb'), other: L('40 lb, 45 lb, 50 lb, 55 lb, 60 lb, 65 lb, 70 lb, 75 lb, 80 lb') };

/* ---- ammunition ---- */
const AMMO = {
  centrefire: L(`Federal Fusion, Federal Power-Shok, Federal Terminal Ascent, Federal Trophy Copper, Federal Premium Nosler Partition,
    Hornady American Whitetail, Hornady Precision Hunter ELD-X, Hornady Superformance SST, Hornady Custom InterLock, Hornady Outfitter CX, Hornady LEVERevolution,
    Winchester Power-Point, Winchester Deer Season XP, Winchester Ballistic Silvertip, Winchester Copper Impact, Winchester Expedition Big Game,
    Remington Core-Lokt, Remington Core-Lokt Tipped, Remington Premier AccuTip,
    Nosler Ballistic Tip, Nosler AccuBond, Nosler Partition, Nosler E-Tip, Barnes VOR-TX TTSX, Barnes VOR-TX TSX,
    Norma Whitetail, Norma Ecostrike, Norma Bondstrike, Sellier & Bellot SP, PPU Soft Point, Browning BXR, Sako Hammerhead, Handload`),
  shotgun: L(`Federal Black Cloud, Federal Speed-Shok, Federal Prairie Storm, Federal 3rd Degree, Federal Heavyweight TSS, Federal TruBall slug,
    Winchester Blind Side, Winchester Xpert, Winchester Super-X, Winchester Long Beard XR, Winchester Rackmaster slug, Winchester Deer Season XP slug,
    Kent Fasteel, Kent Bismuth, Kent Ultimate Turkey, Remington Nitro Steel, Remington Hypersonic, Remington Slugger,
    Hevi-Shot Hevi-Metal, Hevi-Shot Hevi-Hammer, Boss Shotshells, Hornady SST slug, Hornady American Gunner, Rio Game Load, Handload`),
  muzzle: L(`Hornady SST-ML, Hornady MonoFlex, Federal B.O.R. Lock MZ, Powerbelt AeroTip, Powerbelt Platinum, Thompson/Center Shockwave, Barnes T-EZ,
    Blackhorn 209 powder, Pyrodex pellets, Triple Seven pellets, Triple Seven powder`),
  rimfire: L('CCI Mini-Mag, CCI Stinger, CCI Velocitor, CCI A17, CCI Maxi-Mag, Federal AutoMatch, Federal Hunter Match, Winchester Super-X, Winchester 333, Hornady V-Max, Remington Thunderbolt, Eley Subsonic'),
  other: L('Federal HST, Hornady Critical Defense, Speer Gold Dot, Crosman Premier pellets, JSB Exact pellets, H&N Baracuda pellets'),
};
const GR = {
  '.223 Rem': '55,62,64', '.22-250 Rem': '50,55', '.243 Win': '80,90,95,100', '6mm Creedmoor': '95,103,108', '6.5 Creedmoor': '120,129,130,140,143', '6.5 PRC': '143,147,156',
  '6.5x55 Swede': '129,140,156', '.25-06 Rem': '100,110,117,120', '.270 Win': '130,140,145,150', '.270 WSM': '130,140,150', '7mm-08 Rem': '120,139,140,150',
  '7mm Rem Mag': '150,154,160,162,175', '7mm PRC': '160,175,180', '.280 Ackley Improved': '140,150,160', '.308 Win': '150,165,168,178,180', '.30-06 Sprg': '150,165,168,180,220',
  '.300 Win Mag': '150,165,180,190,200', '.300 WSM': '150,165,180', '.300 PRC': '190,200,212', '.30-30 Win': '150,160,170', '.303 British': '150,174,180', '7.62x39': '123,154',
  '8mm Mauser': '170,196', '.338 Win Mag': '200,225,250', '.35 Whelen': '200,225,250', '.350 Legend': '150,160,170,180', '.375 H&H': '270,300', '.444 Marlin': '240,265',
  '.45-70 Govt': '300,325,405', '.450 Bushmaster': '250,260', '.50 cal': '250,270,290,300,350', '.45 cal': '195,250', '.54 cal': '295,425', '.58 cal': '425',
  '.22 LR': '36,40', '.22 WMR': '30,40', '.17 HMR': '17,20', '.17 WSM': '20,25', '.22 Short': '29', '9mm': '115,124,147', '.357 Mag': '125,158', '.44 Mag': '240,300', '.45 ACP': '185,230', '10mm': '180,200',
};
const SHOT = L('BBB, BB, 1, 2, 3, 4, 5, 6, 7.5, 8, 9, T, TSS 7, TSS 9, #4 buck, #1 buck, 00 buck, 1 oz slug, 7/8 oz slug, Sabot slug');
const gaugeOf = c => /gauge|bore/i.test(c || '');
const ammoKind = c => gaugeOf(c) ? 'shotgun' : CAL.Muzzleloader.includes(c) ? 'muzzle' : CAL['Rimfire rifle'].includes(c) ? 'rimfire' : CAL.Handgun.includes(c) || CAL['Air rifle'].includes(c) ? 'other' : c ? 'centrefire' : '';

/* ---- broadheads and arrowheads ---- */
const HEADS = M(`G5|Montec, Montec CS, Striker V2, Megameat, DeadMeat, T3;
  Rage|Hypodermic NC, Hypodermic Trypan, 2-Blade, Xtreme, Trypan, Chisel Tip;
  Muzzy|Trocar, Trocar HBX, Trocar Crossbow, One, MX-3, 4-Blade;
  NAP|Spitfire, Spitfire Maxx, Killzone, Thunderhead, Thunderhead Edge, Bloodrunner;
  Slick Trick|Magnum, Viper Trick, Raptor Trick, Standard;
  QAD|Exodus, Exodus Full Blade, Exodus Swept;
  Swhacker|2-Blade, Levi Morgan, Hybrid;
  Grim Reaper|Razortip, Hybrid, Pro Series;
  SEVR|1.5, Titanium 2.0, Ripper;
  Wasp|Drone, Jak-Hammer, Hammer SST;
  Iron Will|Single Bevel, Solid, Wide;
  Magnus|Black Hornet, Stinger, Classic;
  Ramcat|Hydroshock, Diamondback;
  Zwickey|Eskimo, Delta, Black Diamond;
  Easton|Field point, Judo point, Bullet point;
  Saunders|Judo point, Small game point;
  Gold Tip|Field point`);
const HEADKIND = L('Fixed blade, Mechanical, Hybrid, Single bevel, Field point, Judo point, Small game point, Bowfishing point');
const GRAIN = L('85 gr, 100 gr, 125 gr, 150 gr, 175 gr, 200 gr');

/* ---- bait ---- */
const BAIT = {
  Live: L('Emerald shiners, Fathead minnows, Golden shiners, Creek chubs, Suckers, Dew worms, Red worms, Leeches, Crayfish, Wax worms, Spikes, Mealworms, Frogs, Grasshoppers'),
  Prepared: L('PowerBait dough, PowerBait eggs, Gulp! Minnow, Gulp! Alive leeches, Gulp! Waxies, Salmon eggs, Roe bags, Corn, Marshmallows, Dough balls'),
  Cut: L('Cut herring, Cut sucker, Smelt, Shrimp, Squid, Chicken liver, Cut bait'),
  'Scent and attractant': L('Pro-Cure gel, Smelly Jelly, Gulp! Alive juice, Anise oil, Bait fish scent'),
  'Deer bait': L('Corn, Apples, Sugar beets, Carrots, Mineral lick, Salt block, Acorn Rage, C\'mere Deer, Deer Cane, Molasses'),
  'Bear bait': L('Bakery sweets, Grease, Molasses, Oats, Trail mix, Meat scraps, Beaver, Fish, Candy, Popcorn'),
};
const AMOUNT = L('1 dozen, 2 dozen, 3 dozen, 1 lb, 5 lb, 25 lb, 50 lb, 1 pail, 1 bag, 1 jar');

/* ---- rods ---- */
const RODS = M(`Ugly Stik|GX2, Elite, Lite, Tiger, Carbon;
  St. Croix|Triumph, Premier, Eyecon, Mojo Bass, Bass X, Legend Tournament, Avid, Legend Ice;
  Shimano|Sojourn, Clarus, Solora, Convergence, SLX, Zodias, Teramar;
  Fenwick|HMG, Eagle, Elite, Aetos, HMX;
  Abu Garcia|Vendetta, Veritas, Zenon, Ike, Fantasista;
  Daiwa|Fuego, Tatula, Ardito, Procyon;
  Okuma|Celilo, SST, Reflexions, Ice Blue;
  G.Loomis|E6X, IMX-PRO, NRX;
  Lew's|Mach, Classic Pro, American Hero;
  13 Fishing|Fate, Omen, Defy, Tickle Stick;
  Berkley|Lightning Rod, Cherrywood, Shock, Air IM8;
  Clam|Dave Genz Legacy, Jason Mitchell Meat Stick, Scepter;
  Frabill|Bro Series, Straight Line;
  HT Enterprises|Ice Blue, Polar Lite;
  Redington|Classic Trout, Path, Vice;
  Orvis|Clearwater, Recon;
  Sage|Foundation, Payload;
  Temple Fork Outfitters|Pro II, NXT, Professional;
  Zebco|Dock Demon, Platinum`);
const ROD_LEN = L('24 in, 28 in, 30 in, 32 in, 36 in, 4 ft 6 in, 5 ft, 5 ft 6 in, 6 ft, 6 ft 6 in, 6 ft 10 in, 7 ft, 7 ft 3 in, 7 ft 6 in, 8 ft, 8 ft 6 in, 9 ft, 10 ft, 10 ft 6 in');
const ROD_POWER = L('Ultralight, Light, Medium-light, Medium, Medium-heavy, Heavy, Extra heavy, 3 wt, 4 wt, 5 wt, 6 wt, 7 wt, 8 wt, 9 wt');
const ROD_ACTION = L('Extra fast, Fast, Moderate-fast, Moderate, Slow');

/* ---- reels ---- */
const REELS = M(`Shimano|Stradic, Stradic FL, Sedona, Sahara, Vanford, Nasci, Ultegra, Curado, SLX, Tranx, Tekota line counter;
  Penn|Battle III, Spinfisher VII, Fierce IV, Pursuit IV, Warfare line counter, Squall;
  Daiwa|BG, Revros, Fuego, Tatula, Lexa, Legalis, Sealine line counter;
  Abu Garcia|Revo SX, Revo X, Max Pro, Silver Max, Black Max, Ambassadeur 6500;
  Pflueger|President, Trion, Supreme, Arbor;
  Okuma|Ceymar, Inspira, Coldwater line counter, Convector;
  13 Fishing|Concept A, Black Betty, Descent inline;
  Lew's|Mach Speed Spool, Classic Pro, Laser;
  Zebco|33, Omega, 202;
  KastKing|Sharky III, Megatron;
  Piscifun|Carbon X, Flame;
  Clam|Spooler, Straight Line;
  Redington|Behemoth, Crosswater, Zero;
  Orvis|Clearwater, Battenkill`);
const REEL_SIZE = L('500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 100, 150, 200, 300, 6500, 3/4 wt, 5/6 wt, 7/8 wt');
const LINE = L('4 lb mono, 6 lb mono, 8 lb mono, 10 lb mono, 12 lb mono, 14 lb mono, 17 lb mono, 20 lb mono, 10 lb braid, 15 lb braid, 20 lb braid, 30 lb braid, 50 lb braid, 4 lb fluoro, 6 lb fluoro, 8 lb fluoro, 10 lb fluoro, 12 lb fluoro, 15 lb fluoro, Lead core, Wire, WF5F fly line, WF6F fly line, WF8F fly line, Sinking fly line');

/* ---- lures ---- */
const LURES = {
  Spoon: M(`Williams|Wabler, Whitefish, Thinfish, Ice Jig;
    Len Thompson|Five of Diamonds, Yellow Red Eye, Original;
    Eppinger|Dardevle, Dardevle Imp;
    Acme|Kastmaster, Little Cleo;
    Johnson|Silver Minnow;
    Northland|Buck-Shot Rattle Spoon, Forage Minnow;
    Lindy|Rattl'r Flyer`),
  Spinner: M(`Mepps|Aglia, Black Fury, Comet, Syclops;
    Blue Fox|Vibrax;
    Worden's|Rooster Tail;
    Panther Martin|Classic;
    Northland|Baitfish-Image Spinner`),
  Crankbait: M(`Rapala|Shad Rap, Original Floating, Tail Dancer, DT, Countdown;
    Storm|Wiggle Wart, Hot 'N Tot;
    Berkley|Flicker Shad, Flicker Minnow;
    Strike King|KVD 1.5, Red Eye Shad;
    Reef Runner|Deep Diver;
    Bandit|300 Series`),
  Jerkbait: M(`Rapala|X-Rap, Husky Jerk, Shadow Rap;
    Smithwick|Rogue;
    Bomber|Long A;
    Storm|ThunderStick;
    Lucky Craft|Pointer`),
  Jig: M(`Northland|Fire-Ball, Slurpies;
    Lindy|Fuzz-E-Grub, Little Nipper;
    Z-Man|Ned RigZ;
    VMC|Moon Eye;
    Strike King|Bitsy Bug`),
  'Soft plastic': M(`Berkley|PowerBait Minnow, PowerBait Ripple Shad, Gulp! Minnow, Havoc Pit Boss;
    Z-Man|Diezel MinnowZ, Finesse TRD, Slim SwimZ;
    Yamamoto|Senko;
    Zoom|Super Fluke, Trick Worm;
    Yum|Dinger;
    Strike King|Rage Craw;
    Keitech|Swing Impact`),
  Spinnerbait: M(`Booyah|Blade;
    Strike King|KVD Spinnerbait;
    War Eagle|Spinnerbait;
    Northland|Thumper Jig`),
  Topwater: M(`Rapala|Skitter Pop, Skitter Walk;
    Heddon|Zara Spook, Torpedo;
    Arbogast|Jitterbug, Hula Popper;
    Booyah|Pad Crasher;
    River2Sea|Whopper Plopper`),
  'Ice jig': M(`Rapala|Jigging Rap, Jigging Shad Rap;
    Northland|Puppet Minnow, Buck-Shot Rattle Spoon;
    Lindy|Perch Talker, Darter;
    Clam|Pinhead Pro;
    Williams|Ice Jig;
    Acme|Kastmaster`),
  'Blade bait': M(`Rapala|Rippin' Rap;
    Silver Buddy|Original;
    Johnson|ThinFisher`),
  Fly: M(`Woolly Bugger|Black, Olive, Brown;
    Elk Hair Caddis|Tan, Olive;
    Adams|Parachute;
    Clouser Minnow|Chartreuse and white;
    Muddler Minnow|Natural`),
  Bucktail: M(`Mepps|Musky Killer;
    Musky Mayhem|Double Cowgirl;
    Northland|Bucktail Jig`),
};
const COLOUR = L('Silver, Gold, Copper, Firetiger, Chartreuse, Perch, Black and gold, Red and white, Five of Diamonds, Clown, Shad, Rainbow trout, Smelt, Pink, Orange, Glow, Black, White, Purple, Blue and silver, Green pumpkin, Watermelon, Brown, Olive');
const LURE_SIZE = L('1/16 oz, 1/8 oz, 1/4 oz, 3/8 oz, 1/2 oz, 3/4 oz, 1 oz, #0, #1, #2, #3, #4, #5, 5 cm, 7 cm, 9 cm, 11 cm, 13 cm, 2 in, 3 in, 4 in, 5 in');

/* ---- what each kind of item asks for ---- */
// f: [key, label, options (list, or function of what is filled in so far and the guns you own)]
export const GEAR = {
  gun: {
    f: [['type', 'Type', Object.keys(GUNS)], ['make', 'Make', v => makesOf(GUNS, v.type)], ['model', 'Model', v => modelsOf(GUNS, v.type, v.make)],
      ['cal', 'Calibre or gauge', v => CAL[v.type] || uniq(Object.values(CAL).flat())], ['optic', 'Scope or sights', SCOPES]],
    title: v => mm(v) || v.type, det: v => join(v.cal, v.optic),
  },
  bow: {
    f: [['type', 'Type', Object.keys(BOWS)], ['make', 'Make', v => makesOf(BOWS, v.type)], ['model', 'Model', v => modelsOf(BOWS, v.type, v.make)],
      ['draw', 'Draw weight', v => v.type === 'Crossbow' ? DRAW.Crossbow : v.type ? DRAW.other : [...DRAW.other, ...DRAW.Crossbow]], ['len', 'Draw length', v => v.type === 'Crossbow' ? [] : L('26 in, 26.5 in, 27 in, 27.5 in, 28 in, 28.5 in, 29 in, 29.5 in, 30 in, 30.5 in, 31 in')]],
    title: v => mm(v) || v.type, det: v => join(v.type, v.draw, v.len && v.len + ' draw'),
  },
  ammo: {
    f: [['cal', 'Calibre or gauge', (v, own) => uniq([...own.cal, ...Object.values(CAL).flat()])], ['line', 'Brand and load', v => AMMO[ammoKind(v.cal)] || uniq(Object.values(AMMO).flat())],
      ['wt', 'Bullet weight or shot size', v => gaugeOf(v.cal) ? SHOT : GR[v.cal] ? GR[v.cal].split(',').map(g => g + ' gr') : []]],
    title: v => join(v.line, v.cal), det: v => v.wt,
  },
  head: {
    f: [['kind', 'Kind', HEADKIND], ['make', 'Make', Object.keys(HEADS)], ['model', 'Model', v => modelsOf({ a: HEADS }, 'a', v.make)], ['grain', 'Grain', GRAIN]],
    title: v => mm(v) || v.kind, det: v => join(v.grain, v.kind),
  },
  bait: {
    f: [['kind', 'Kind', Object.keys(BAIT)], ['what', 'Bait', v => BAIT[v.kind] || uniq(Object.values(BAIT).flat())], ['amt', 'How much', AMOUNT]],
    title: v => v.what || v.kind, det: v => join(v.kind, v.amt),
  },
  rod: {
    f: [['type', 'Type', L('Spinning, Casting, Spincast, Fly, Ice, Trolling, Ultralight')], ['make', 'Make', Object.keys(RODS)], ['model', 'Model', v => modelsOf({ a: RODS }, 'a', v.make)],
      ['len', 'Length', ROD_LEN], ['power', 'Power or weight', ROD_POWER], ['action', 'Action', ROD_ACTION]],
    title: v => mm(v) || v.type, det: v => join(v.len, v.power, v.action, v.type),
  },
  reel: {
    f: [['type', 'Type', L('Spinning, Baitcasting, Spincast, Fly, Line counter, Inline ice')], ['make', 'Make', Object.keys(REELS)], ['model', 'Model', v => modelsOf({ a: REELS }, 'a', v.make)],
      ['size', 'Size', REEL_SIZE], ['line', 'Line', LINE]],
    title: v => mm(v) || v.type, det: v => join(v.size && 'size ' + v.size, v.line, v.type),
  },
  lure: {
    f: [['type', 'Type', Object.keys(LURES)], ['make', 'Make', v => makesOf(LURES, v.type)], ['model', 'Model', v => modelsOf(LURES, v.type, v.make)], ['colour', 'Colour', COLOUR], ['size', 'Size', LURE_SIZE]],
    title: v => mm(v) || v.type, det: v => join(v.colour, v.size, v.type),
  },
};
