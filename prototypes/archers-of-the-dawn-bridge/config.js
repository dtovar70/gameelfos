// PROTOTYPE - NOT FOR PRODUCTION
// Question: is the grow-or-defend choice between three lanes tense and fun for a 90-second run?
// Date: 2026-11-12
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Units: "d" is depth along the bridge (0 = the squad's line, 100 = where things appear);
// "lx" is across the bridge (-1 left edge, 0 centre, +1 right edge; each lane is 2/3 wide).
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- The squad ----
  startArchers: { value: 3, min: 1, max: 30, step: 1 },        // archers at the start of a run
  maxArchers: { value: 999, min: 50, max: 5000, step: 10 },    // hard cap on the squad
  moveSpeed: { value: 2.4, min: 0.5, max: 6, step: 0.1 },      // lx per second with keys
  dragGain: { value: 1.05, min: 0.3, max: 3, step: 0.05 },     // lx moved per half-screen dragged
  archerBrightness: { value: 1.6, min: 0.5, max: 3, step: 0.05 },  // multiplies the elf archers' texture colour
  archerGlow: { value: 0.35, min: 0, max: 1, step: 0.05 },         // the texture again as self-light, so shade stays readable
  bowSize: { value: 1.3, min: 0.6, max: 2, step: 0.05 },           // the bow's length, 1 = 1.6 m
  bowThickness: { value: 1.5, min: 0.5, max: 3, step: 0.1 },       // the bow's limb thickness
  orcBrightness: { value: 1.5, min: 0.5, max: 3, step: 0.05 },     // multiplies the orcs' texture colour (their armour reads dark)
  orcGlow: { value: 0.2, min: 0, max: 1, step: 0.05 },             // the orc texture again as self-light
  hyenaBrightness: { value: 1.35, min: 0.5, max: 3, step: 0.05 },   // keep the mount readable against its rider
  hyenaGlow: { value: 0.15, min: 0, max: 1, step: 0.05 },
  elephantBrightness: { value: 1.45, min: 0.5, max: 3, step: 0.05 },
  elephantGlow: { value: 0.18, min: 0, max: 1, step: 0.05 },
  eagleBrightness: { value: 1.45, min: 0.5, max: 3, step: 0.05 },
  eagleGlow: { value: 0.18, min: 0, max: 1, step: 0.05 },
  trollBrightness: { value: 1.4, min: 0.5, max: 3, step: 0.05 },  // multiplies the troll's texture colour
  trollGlow: { value: 0.15, min: 0, max: 1, step: 0.05 },          // the troll texture again as self-light
  trollClubSize: { value: 1.25, min: 0.5, max: 2, step: 0.05 },     // the club in the troll's right hand, 1 = 1.6 m
  hornSize: { value: 1.3, min: 0.5, max: 2.5, step: 0.05 },        // the war horn, 1 = 0.7 m
  ogreBrightness: { value: 1.7, min: 0.5, max: 3, step: 0.05 },   // multiplies the ogre's texture colour (his iron reads dark)
  ogreGlow: { value: 0.2, min: 0, max: 1, step: 0.05 },            // the ogre texture again as self-light
  ogreHammerSize: { value: 1.2, min: 0.5, max: 2.5, step: 0.05 },  // the hammer in the ogre's right hand, 1 = 2 m
  orcAxeSize: { value: 1.4, min: 0.5, max: 2.5, step: 0.05 },      // the axe in each orc's right hand, 1 = 0.6 m handle
  fireInterval: { value: 0.55, min: 0.15, max: 2, step: 0.05 },// seconds between shots, per archer
  arrowSpeed: { value: 165, min: 60, max: 400, step: 5 },      // d per second
  arrowDamage: { value: 1, min: 0.25, max: 10, step: 0.25 },   // damage per arrow
  arrowsPerSecondCap: { value: 160, min: 30, max: 600, step: 10 }, // drawn arrows; extra damage is folded in
  formationSpacing: { value: 0.056, min: 0.03, max: 0.15, step: 0.005 }, // lx between archers

  // ---- The bridge and its lanes ----
  bridgeHalfWidth: { value: 8.4, min: 5, max: 10, step: 0.1 },  // metres; wider pushes the side lanes off screen (read at load)
  centreLaneHalf: { value: 0.50, min: 0.3, max: 0.6, step: 0.01 }, // lx: the centre lane spans -this..this (read at load)
  squadReach: { value: 0.92, min: 0.6, max: 0.95, step: 0.01 },   // lx: how far to each side the squad can slide
  camFollow: { value: 0.88, min: 0.5, max: 1, step: 0.02 },       // how much the camera follows the squad sideways

  // ---- The run ----
  trollAt: { value: 45, min: 10, max: 120, step: 1 },          // seconds: the Cave Troll walks in
  ogreAt: { value: 80, min: 20, max: 180, step: 1 },           // seconds: the Iron Ogre, final boss
  elephantAt: { value: 54, min: 20, max: 120, step: 1 },      // seconds: first armoured elephant formation
  spawnD: { value: 108, min: 60, max: 150, step: 1 },          // d where everything appears
  golemAt: { value: 32, min: 15, max: 60, step: 1 },
  golemHp: { value: 600, min: 100, max: 1500, step: 10 },
  levelTwoChargeAt: { value: 20, min: 12, max: 30, step: 0.5 },
  siegeFirstAt: { value: 6, min: 2, max: 20, step: 0.5 },
  siegeSecondAt: { value: 16.5, min: 8, max: 26, step: 0.5 },
  siegeHp: { value: 28, min: 8, max: 140, step: 1 },
  siegeShotEvery: { value: 3.5, min: 2.5, max: 8, step: 0.1 },
  siegeDamage: { value: 2, min: 1, max: 5, step: 1 },

  // ---- The horde (centre lane) ----
  hordeBase: { value: 1.15, min: 0, max: 5, step: 0.05 },      // orcs per second at 0 s
  hordeGrowth: { value: 0.15, min: 0, max: 0.5, step: 0.01 },   // extra orcs per second, per second
  hordeMax: { value: 14, min: 1, max: 30, step: 0.5 },          // base orcs per second, at most
  hordeBossFactor: { value: 0.5, min: 0, max: 1, step: 0.05 }, // horde rate while a boss walks
  hordeArcherThreshold: { value: 12, min: 3, max: 40, step: 1 }, // archers before they trigger reinforcements
  hordePressureSpan: { value: 64, min: 15, max: 150, step: 1 }, // extra squad strength needed for full pressure
  hordeEagleWeight: { value: 10, min: 0, max: 25, step: 1 },    // each eagle's contribution to squad strength
  hordePressureRate: { value: 16, min: 0, max: 25, step: 0.5 }, // extra enemies per second at full pressure
  hordeWaveBonus: { value: 1.1, min: 0, max: 2, step: 0.05 },  // extra fraction of a surge at full pressure
  hordePressureSpread: { value: 0.16, min: 0, max: 0.3, step: 0.01 }, // extra room across the bridge at full pressure
  hordeActiveCap: { value: 150, min: 50, max: 220, step: 5 },   // maximum ordinary horde enemies alive
  waveEvery: { value: 15, min: 5, max: 60, step: 1 },          // seconds between surge waves
  waveFirstAt: { value: 30, min: 5, max: 90, step: 1 },        // seconds: first surge (the "real trouble")
  waveSize: { value: 16, min: 0, max: 60, step: 1 },           // orcs in the first surge
  waveGrowth: { value: 8, min: 0, max: 30, step: 1 },          // extra orcs per later surge
  hordeSpreadStart: { value: 0.15, min: 0, max: 0.5, step: 0.01 }, // lx half-spread of orcs at 0 s
  hordeSpreadEnd: { value: 0.43, min: 0.05, max: 0.55, step: 0.01 }, // lx half-spread from 40 s
  hpGrowth: { value: 0.012, min: 0, max: 0.05, step: 0.001 },  // orc hp multiplier gain per second
  gruntHp: { value: 2, min: 1, max: 20, step: 1 },
  gruntSpeed: { value: 9, min: 2, max: 30, step: 0.5 },        // d per second
  wolfFrom: { value: 12, min: 0, max: 90, step: 1 },           // seconds: hyena riders join
  wolfShare: { value: 0.5, min: 0, max: 1, step: 0.05 },       // share of horde and wave spawns after wolfFrom
  wolfHp: { value: 2, min: 1, max: 20, step: 1 },
  wolfSpeed: { value: 19, min: 5, max: 40, step: 0.5 },
  hyenaFrom: { value: 38, min: 0, max: 90, step: 1 },          // seconds: riderless hyenas join
  hyenaHp: { value: 5, min: 2, max: 60, step: 1 },
  hyenaSpeed: { value: 14, min: 1, max: 20, step: 0.5 },
  sprinterSpeed: { value: 34, min: 25, max: 55, step: 1 },     // d per second for the flanking hyena
  sprinterHp: { value: 9, min: 4, max: 60, step: 1 },
  giantHyenaHp: { value: 150, min: 40, max: 400, step: 5 },
  giantHyenaSpeed: { value: 22, min: 20, max: 32, step: 1 },
  elephantHp: { value: 36, min: 15, max: 180, step: 1 },
  elephantSpeed: { value: 4.8, min: 3, max: 9, step: 0.1 },
  throwerFrom: { value: 18, min: 0, max: 90, step: 1 },        // seconds: axe throwers join
  throwerHp: { value: 4, min: 1, max: 30, step: 1 },
  throwerSpeed: { value: 8, min: 2, max: 20, step: 0.5 },
  throwerStopD: { value: 42, min: 10, max: 90, step: 1 },      // d where throwers plant their feet
  axeEvery: { value: 2.8, min: 0.5, max: 10, step: 0.1 },      // seconds between axes, per thrower
  axeSpeed: { value: 42, min: 10, max: 120, step: 1 },         // d per second
  trollHp: { value: 650, min: 50, max: 5000, step: 10 },
  trollSpeed: { value: 3.0, min: 0.5, max: 10, step: 0.1 },
  ogreHp: { value: 2400, min: 100, max: 20000, step: 50 },
  ogreSpeed: { value: 4.4, min: 0.5, max: 10, step: 0.1 },
  ogreChaseFrom: { value: 42, min: 10, max: 90, step: 1 },     // d where the ogre starts tracking the squad sideways
  ogreChaseSpeed: { value: 0.32, min: 0.05, max: 1, step: 0.01 }, // lx per second
  ogreHitReach: { value: 0.18, min: 0.05, max: 0.45, step: 0.01 }, // lx beyond the squad's edge
  ogreWindup: { value: 0.85, min: 0.55, max: 1.4, step: 0.05 }, // seconds to dodge a committed slam
  orcAttackD: { value: 1.6, min: 0.5, max: 6, step: 0.1 },       // d where an orc stops to strike the squad
  orcChaseFrom: { value: 32, min: 12, max: 60, step: 1 },        // d where melee orcs start turning toward the squad
  orcChaseSpeed: { value: 0.35, min: 0, max: 1.5, step: 0.05 },   // lateral pursuit in lx per second at the grunt's pace
  orcHitReach: { value: 0.08, min: 0.02, max: 0.3, step: 0.01 },   // lx beyond the squad's edge an orc can still strike
  orcHitEvery: { value: 1.0, min: 0.3, max: 3, step: 0.1 },       // seconds between strikes; each kills archers equal to its strength
  bossHitEvery: { value: 1.6, min: 0.5, max: 5, step: 0.1 },      // seconds between a boss's blows at the squad
  bossHitArchers: { value: 6, min: 1, max: 50, step: 1 },          // archers each boss blow kills
  bossLine: { value: 2, min: 0, max: 10, step: 0.5 },          // d where a boss can hit the squad

  // ---- Rune banners (left lane) ----
  runeEvery: { value: 2.3, min: 0.5, max: 8, step: 0.1 },      // seconds between banner rows
  runeSpeed: { value: 11, min: 3, max: 30, step: 0.5 },        // d per second
  runeHpBase: { value: 3, min: 1, max: 30, step: 1 },          // arrows to break a banner at 0 s
  runeHpGrowth: { value: 0.24, min: 0, max: 2, step: 0.02 },   // extra arrows per second of run
  runeMultHp: { value: 1.7, min: 1, max: 4, step: 0.1 },       // x2 / x3 banners are this much tougher
  runePairChance: { value: 0.6, min: 0, max: 1, step: 0.05 },  // chance a row holds two banners
  runeSwapDepth: { value: 40, min: 20, max: 56, step: 1 },    // paired banners cross after reaching this depth in Level 2
  runeSwapSeconds: { value: 0.55, min: 0.35, max: 1.8, step: 0.05 },

  // ---- Cages (right lane) ----
  cageEvery: { value: 6.5, min: 2, max: 20, step: 0.5 },       // seconds between cages
  cageFirstAt: { value: 4, min: 0, max: 30, step: 0.5 },       // seconds: the first cage
  cageSpeed: { value: 8, min: 2, max: 30, step: 0.5 },         // d per second
  cageHpBase: { value: 22, min: 2, max: 100, step: 1 },        // base resistance of the first cage
  cageHpGrowth: { value: 12, min: 0, max: 50, step: 1 },       // additional resistance per later cage
  cageElves: { value: 2, min: 1, max: 6, step: 1 },             // prisoners in an archer cage at 0 s
  cageElvesGrowth: { value: 0.055, min: 0, max: 0.2, step: 0.005 }, // extra prisoners per second of run
  rescueSpeed: { value: 8, min: 3, max: 14, step: 0.5 },         // metres per second toward the formation
  fireBonus: { value: 1, min: 0, max: 5, step: 0.25 },         // damage added per fire bow
  eagleEvery: { value: 1.8, min: 0.3, max: 6, step: 0.1 },     // seconds between dives, per eagle
  eagleDamage: { value: 10, min: 1, max: 100, step: 1 },       // per dive, to everything it lands on
  eaglePassTime: { value: 0.35, min: 0.15, max: 0.8, step: 0.05 }, // seconds of flight after hitting
  eaglePassDistance: { value: 4, min: 1, max: 8, step: 0.5 },   // metres travelled beyond the impact

  // ---- The war horn (before each run) ----
  hornIntro: { value: 3.6, min: 0, max: 8, step: 0.1 },            // seconds before the battle starts (0 skips it; a tap skips it too)
  hornLength: { value: 2.8, min: 0.8, max: 6, step: 0.1 },         // seconds the horn blast lasts
  hornPitch: { value: 87, min: 50, max: 220, step: 1 },            // Hz of the horn's note (lower = deeper)
  hornD: { value: 30, min: 8, max: 90, step: 1 },                  // d where the horn orc stands
  hornerScale: { value: 1.25, min: 0.6, max: 2.5, step: 0.05 },    // the horn orc's size against a grunt

  // ---- Feel ----
  shake: { value: 1, min: 0, max: 3, step: 0.1 },              // screen shake strength
  hitStop: { value: 0.12, min: 0, max: 0.5, step: 0.01 },      // seconds frozen on a boss kill
};
