// Both Refuge missions share the bridge combat engine.
const refugeBridge = (() => {
  const lanes = [0, -.78, .75, -.40, .37, -.61, .61, -.18, .19];
  const banners = ['+4', '+6', '-3', 'x2', '+7', '-5', '+8', 'x2', '-6', '+10', '+7', '-8'];
  const supplies = ['ice', 'wind', 'rocket', 'superBlast', 'ice', 'rocket', 'wind', 'superBlast'];
  const powers = ['ice', 'wind', 'superBlast', 'rocket', 'zigzag', 'vortex'];
  const nightBanners = ['+6', 'mine', 'x2', '-3', 'storm', '+8', '-5', '+4',
    'mine', '+10', '+7', 'storm', 'x2', '-6', '+7', '-8'];
  const nightSupplies = ['zigzag', 'vortex', 'ice', 'wind', 'rocket', 'superBlast', 'vortex', 'zigzag', 'wind', 'ice', 'superBlast', 'rocket'];
  const nightCyclopes = [3, 0, 4, 1, 2];
  const firstBuffalo = 1.15, giantDelay = 7.5, rangedDelay = 5, nextPairDelay = 9;
  const maxNightGiants = 2;
  const meleeContact = .84, meleeTime = 1.48, meleeRadius = 2.35, meleeRecovery = .85;
  const kharunLanes = [-.18,.52,-.52,.22,-.04], cyclopsLanes = [0,-.46,.46];
  const kickContact = .36, kickTime = .84, iceFace = .40;
  const volleyRecovery = .66, volleySpacing = 1.12, volleyStepSpeed = .21, volleyLaneOffset = .16;
  const holdsCyclopsRock = e => e.swing?.age >= CYCLOPS_MOTION.windupStart && e.swing.age < CYCLOPS_MOTION.releaseAt;
  const powerLabels = {
    ice: ['Flechas de hielo', 'Ice arrows'],
    wind: ['Flechas de viento', 'Wind arrows'],
    superBlast: ['Flechas superexplosivas', 'Super-explosive arrows'],
    rocket: ['Flecha cohete', 'Rocket arrow'],
    zigzag: ['Flecha en zigzag', 'Zigzag arrow'],
    vortex: ['Flechas circulares', 'Circular arrows'],
    tripleBlast: ['Flecha triple explosiva', 'Triple explosive arrow'],
    magicArrow: ['Flecha mágica', 'Magic arrow'],
  };
  const night = T => T.refuge?.mission === 2 || stormwood.firstLevel(T) || Boolean(T.refuge?.stormwoodFinale);
  const active = T => T.refuge?.mission === 1 || night(T);
  const powerLabel = type => languageText(...powerLabels[type]);
  const wallTime = 5.0, wallWidthScale = 1.27, wallHalf = 3.32 * wallWidthScale;
  const introId = 'refuge-kharun-arrival', roarAt = .92, introEnd = 5.90, kharunDepth = 194;
  const bossEntrance = { close:.72, roarAt:.45, returnAt:1.80, end:3.10 };
  const squadLimit = 54, finalOrcs = 260, iceRecovery = .44;
  const flightTime = 1.84, rushTime = .98, rocketRadius = () => BR_WIDTH * .88;
  let sky, barrier, wallModels, mistTexture, trail, scorchModels, shatter;
  let loading;
  const fadedMaterials = new Map();
  const shatterModels = [];
  const colors = { ice: 0x87efff, wind: 0xd3faff };

  function initialize(T) {
    const woods = stormwood.firstLevel(T);
    const afterDark = night(T);
    const selection = woods ? stormwood.powers : powers;
    Object.assign(T.refuge, {
      nextBanner: .30, nextChest: 3.6, bannerIndex: 0, chestIndex: 0, walls: [], wind: [],
      flights: [], scars: [], lastStand: null, shattered: [],
      kharuns: [], cyclopes: [], rocks: [], nextRock: 0, nextKharun: 44, nextCyclops: 106,
      nextNightBoss: stormwood.active(T) ? .85 : firstBuffalo,
      charges: Object.fromEntries(selection.map(power => [power, 0])), nextPower: 0, powerIndex: 0,
    });
    T.archers = T.peak = T.shown = T.refuge.stormwoodFinale ? T.archers + 4 : 4;
    if (stormwood.active(T)) prepareStormwoodBosses(!woods);
    else prepareRefugeBosses(afterDark);
    if (!woods) loadBarrier();
    if (afterDark) refugeNight.initialize(T, !woods);
    if (T.refuge.stormwoodFinale) return;
    spawnBanner(T, afterDark && !woods, true);
    T.refuge.nextBanner += afterDark ? 2.45 : 2.8;
    if (afterDark && !woods) {
      const openingOrcs = stormwood.active(T) ? 84 : 68;
      for (let i = 0; i < openingOrcs; i++) {
        const orc = spawnOrc('grunt', ((i % 10) - 4.5) * .189 + (rng() - .5) * .10);
        orc.d = 102 + Math.floor(i / 10) * 15 + rng() * 11;
      }
      return;
    }
    const boss = createKharun(0);
    boss.lx = 0;
    boss.d = kharunDepth + 8;
    boss.refugeIntro = true;
    if (woods) stormwood.markTiger(boss, 0);
    const army = Array.from({length: woods ? 96 : 60}, (_, i) => {
      const orc = spawnOrc('grunt', ((i % 10) - 4.5) * .18 + (rng() - .5) * .12);
      if (woods) stormwood.mixOrc(orc, (i + Math.floor(i / 10)) % 2 === 0);
      orc.d = kharunDepth + 16 + Math.floor(i / 10) * 12 + rng() * 8;
      return { orc, depth: orc.d, phase: orc.ph };
    });
    const id = woods ? stormwood.arrivalId : introId;
    T.refuge.intro = { age: 0, boss, army, id, roarStarted: false, canSkip: watchedCinematic(id) };
  }

  function placeIntroArmy(intro, age) {
    const { smoothstep } = THREE.MathUtils;
    const march = age * .67 + Math.max(0, age - 1.45) * .43 * smoothstep(age, 1.45, 2.55);
    for (const { orc, depth, phase } of intro.army) {
      orc.d = depth - march * orc.speed;
      orc.ph = phase + march;
      if (orc.woodland) orc.forestTravel = march * orc.speed * DZ;
    }
  }
  function updateIntro(T, dt) {
    const intro = T.refuge.intro;
    const { boss } = intro;
    const woods = stormwood.firstLevel(T);
    const actor = woods ? stormwoodActors.tiger[0] : KHARUN;
    const clip = woods ? audio?.clips.tigerRoar : audio?.clips.kharunRoar;
    const waiting = intro.age < roarAt && intro.age + dt >= roarAt && (intro.waited ?? 0) < .85 &&
      (!actor.userData.rigged || (!muted && audio?.out && !clip));
    intro.age = waiting ? roarAt - dt * .5 : intro.age + dt;
    if (waiting) intro.waited = (intro.waited ?? 0) + dt;
    const age = intro.age;
    const leaving = age >= roarAt + BOSS_ROAR.finish;
    if (age < roarAt) {
      boss.d = kharunDepth + 8 * (1 - THREE.MathUtils.smoothstep(age, 0, roarAt));
      if (!waiting) advanceBossWalk(boss, dt);
    } else if (!intro.roarStarted) {
      intro.roarStarted = true;
      boss.roar = { age: 0 };
      events.push({ refugeIntroRoar: true, t: age + BOSS_ROAR.sound });
    }
    if (boss.roar) advanceBossRoar(boss, dt);
    if (leaving) {
      const retreat = age - roarAt - BOSS_ROAR.finish;
      boss.yaw = Math.PI * THREE.MathUtils.smoothstep(retreat, 0, .58);
      boss.d = kharunDepth + 15.5 * Math.max(0, retreat - .27);
      advanceBossWalk(boss, dt);
    }
    placeIntroArmy(intro, Math.min(age, introEnd));
    updateFx(dt);
    if (age >= introEnd) finishIntro(T);
  }
  function canSkipIntro() {
    return scene === 'refugeArrival' && !graphicsLost && state.refuge.intro?.canSkip;
  }
  function finishIntro(T) {
    const intro = T.refuge.intro;
    if (!intro || (intro.age < introEnd && !canSkipIntro())) return;
    placeIntroArmy(intro, introEnd);
    if (stormwood.firstLevel(T)) T.stormwood.weatherLead = intro.age;
    T.ents = T.ents.filter(e => e !== intro.boss);
    T.refuge.intro = null;
    T.shakeT = T.shakeM = 0;
    down.clear(); hit.clear(); drag.dx = 0;
    scene = 'play'; sceneT = 0;
    if (intro.age >= introEnd) rememberCinematic(intro.id);
    events.push({ refugeArrival: true, t: T.t });
  }
  function introFrame(intro) {
    const { smoothstep } = THREE.MathUtils;
    const pullback = smoothstep(intro.age, 3.35, introEnd);
    return {
      blend: 1 - pullback,
      opacity: 1 - smoothstep(intro.age, 3.87, 5.71),
    };
  }

  function advance(T, dt) {
    const R = T.refuge;
    const finale = Boolean(R.stormwoodFinale);
    const foes = T.ents.reduce((count, e) => count + Number(e.type === 'orc' && !e.dead), 0);
    const afterDark = night(T);
    const woods = stormwood.firstLevel(T);
    const moreOrcs = T.refuge.mission === 2 && stormwood.active(T);
    if (afterDark && !stormwood.active(T)) advanceNightBosses(T);
    const bossesCleared = finale ? stormwoodJourney.advanceBattle(T, createCyclops, announceBoss)
      : woods ? stormwood.advanceBosses(T, T.stormwood, createKharun, createCyclops, announceBoss)
      : moreOrcs ? stormwood.advanceNightBosses(T, createKharun, createCyclops, announceBoss)
      : afterDark && R.kharuns.length === nightCyclopes.length &&
        R.cyclopes.length === nightCyclopes.length && R.kharuns.every(boss => boss.dead) && R.cyclopes.every(boss => boss.dead);
    if (woods) stormwood.advanceEagles(T, bossesCleared);
    if (bossesCleared && foes === 0 && (!woods || !T.stormwood.eagles.length) &&
        (!(woods || finale) || R.rocks.every(rock => rock.landed))) { win(); return; }
    if (!afterDark && R.cyclopes.length === cyclopsLanes.length && R.cyclopes.every(boss => boss.dead) && !R.lastStand) {
      R.lastStand = { remaining: finalOrcs };
      T.banner = { txt: languageText('¡La horda sigue llegando!', 'The horde is still coming!'), t: 2.5, col: '#ffdbad' };
      events.push({ refugeLastStand: finalOrcs, t: T.t });
    }
    const last = R.lastStand;
    if (last?.remaining === 0 && foes === 0) { win(); return; }

    if (!afterDark && R.kharuns.length < kharunLanes.length && T.t >= R.nextKharun) {
      const boss = createKharun(R.kharuns.length);
      R.kharuns.push(boss);
      R.nextKharun = T.t + 4;
      T.trollIn = true;
      announceBoss(T, boss, 'roar');
    }
    if (!afterDark && R.cyclopes.length < cyclopsLanes.length && T.t >= R.nextCyclops &&
        R.kharuns.length === kharunLanes.length && R.kharuns.every(boss => boss.dead)) {
      const boss = createCyclops(T, R.cyclopes.length);
      R.cyclopes.push(boss);
      R.nextCyclops = T.t + 6;
      T.ogreIn = true;
      announceBoss(T, boss, boss.refugeSlot === 0 ? 'cutaway' : 'roar');
    }
    if (R.bossEntrance) return;

    if (!finale && !bossesCleared && (!last || last.remaining > 0)) {
      const pressure = squadPressure(T);
      const rate = hordeArrivalRate(T, pressure, false, false);
      const arrivalRate = woods ? Math.max(18.5, rate * 3.55) : afterDark ? Math.max(13, rate * 2.56) * (moreOrcs ? 1.22 : 1)
        : last ? Math.max(16, rate * 1.86) : Math.max(8.3, rate * 2.16);
      T.hordeAcc += arrivalRate * dt;
      const arrivals = Math.floor(T.hordeAcc);
      T.hordeAcc -= arrivals;
      const spread = Math.min(.89, Math.max(.72, hordeSpread() + tune.hordePressureSpread * pressure));
      const cap = woods ? (MOBILE ? 158 : 184) : afterDark ? (MOBILE ? 124 : 148) + (moreOrcs ? 24 : 0) : (MOBILE ? 120 : 138);
      const count = Math.max(0, Math.min(arrivals, cap - foes, last?.remaining ?? Infinity));
      const axeThrowerChance = moreOrcs ? .095 : woods ? .061 : .038;
      for (let i = 0; i < count; i++) {
        const kind = T.t >= tune.throwerFrom && rng() < axeThrowerChance ? 'thrower' : 'grunt';
        const lane = (rng() * 2 - 1) * spread;
        const orc = spawnKeepOrc(kind, lane, Math.max(-.9, Math.min(.9, lane * 1.23)));
        if (moreOrcs && kind === 'thrower') {
          orc.axeThrowDepth = tune.throwerStopD + 8;
          orc.cd *= .8;
        }
        if (woods) stormwood.mixOrc(orc, rng() < .5);
      }
      if (last) last.remaining -= count;
    }
    if (T.t >= R.nextBanner && T.ents.filter(e => e.type === 'rune' && !e.dead).length < 5) {
      spawnBanner(T, afterDark && !woods);
      R.nextBanner = T.t + (afterDark ? 2.45 : 2.8);
    }
    if (T.t >= R.nextChest && T.ents.filter(e => e.type === 'cage' && !e.dead).length < 4) {
      spawnSupply(R, woods ? stormwood.supplies : afterDark ? nightSupplies : supplies);
      R.nextChest = T.t + (woods ? 3.05 : T.t >= 40 ? 3.65 : 4.25);
    }
    R.walls = R.walls.filter(wall => wall.until > T.t);
    R.shattered = R.shattered.filter(effect => T.t - effect.t < (shatter?.clip.duration ?? 1.45));
    R.wind = R.wind.filter(gust => T.t - gust.t < 1.18);
    R.scars = R.scars.filter(scar => T.t - scar.t < 4.6);
    advanceFlights(T);
    if (woods) stormwood.advanceBlasts(T, detonateFlight);
    advanceCyclopsRocks(T, dt);
    if (afterDark) refugeNight.advance(T, dt, isTarget);
  }

  function advanceNightBosses(T) {
    const R = T.refuge, pair = R.cyclopes.length;
    if (pair >= nightCyclopes.length || T.t < R.nextNightBoss) return;
    const buffaloNext = R.kharuns.length === pair;
    const cyclopsSlot = nightCyclopes[pair], giant = cyclopsSlot < cyclopsLanes.length;
    if (buffaloNext || giant) {
      const activeGiants = R.kharuns.filter(e => !e.dead).length + R.cyclopes.filter(e => e.melee && !e.dead).length;
      if (activeGiants >= maxNightGiants) return;
    }
    if (buffaloNext) {
      const buffalo = createKharun(pair);
      R.kharuns.push(buffalo);
      R.nextNightBoss = T.t + (giant ? giantDelay : rangedDelay);
      T.trollIn = true;
      announceBoss(T, buffalo, pair === 0 ? 'cutaway' : 'roar');
    } else {
      const cyclops = createCyclops(T, cyclopsSlot, pair);
      R.cyclopes.push(cyclops);
      R.nextNightBoss = T.t + nextPairDelay;
      T.ogreIn = true;
      announceBoss(T, cyclops, 'roar');
    }
  }

  function createKharun(slot) {
    spawnBoss('troll', false);
    const boss = state.ents.at(-1);
    boss.refugeBoss = true;
    boss.refugeSlot = slot;
    delete boss.baseHp;
    boss.lx = kharunLanes[slot];
    boss.refugeNight = night(state);
    boss.d = (boss.refugeNight ? 219 : 164) + (slot % 2) * 4;
    boss.speed *= 1.36;
    boss.hp = boss.max = 370 + 1.8 * state.archers;
    if (KHARUN_MOTION) boss.walkPhase = -KHARUN_MOTION.walkLead / KHARUN_MOTION.walkCycle;
    return boss;
  }
  function createCyclops(T, slot, pair) {
    const afterDark = night(T), small = slot >= cyclopsLanes.length;
    const melee = afterDark && !small, height = CYCLOPS_HEIGHTS[slot];
    const baseHp = small ? 444 + 4.1 * T.archers : 830 + 64 * slot + 4.4 * T.archers;
    const max = Math.round(baseHp * (melee ? 1.16 : 1));
    const boss = { type: 'boss', kind: 'cyclops', refugeBoss: true, refugeSlot: slot,
      lx: afterDark ? [.43, -.54, .54, -.34, .38][pair] : cyclopsLanes[slot],
      d: afterDark ? 228 + (pair % 2) * 4 : 146 + slot * 3.5,
      speed: melee ? 17.7 + slot * .7 : small ? 8.6 : 9 - slot * .45,
      stopD: melee ? 1.6 + Math.hypot(CYCLOPS_MOTION.kickPoint[0], CYCLOPS_MOTION.kickPoint[2]) * height / DZ
        : small ? 65 + (slot - 3) * 11 : 38 + slot * 7,
      hp: max, max, hw: small ? .235 : .31, dep: small ? 6.5 : 8.1,
      flash: 0, yaw: 0, walkPhase: 0, healthHeight: height,
      melee, longRange: small, firstThrow: small, nextThrow: small ? T.t : T.t + 3 };
    if (!afterDark) boss.volleyThrows = 0;
    T.ents.push(boss);
    return boss;
  }
  function announceBoss(T, boss, entrance = 'cutaway') {
    events.push({ refugeBoss: boss.kind, slot: boss.refugeSlot, hp: boss.hp, t: T.t });
    if (entrance === 'roar') boss.roar = { age: 0 };
    if (entrance !== 'cutaway') return;
    T.refuge.bossEntrance = { boss, age:0, waited:0 };
    cancelBannerAim();
    drag.dx = 0; drag.on = false;
  }
  function bossEntranceBlend(age) {
    const { smoothstep } = THREE.MathUtils;
    return smoothstep(age, 0, bossEntrance.close) * (1 - smoothstep(age, bossEntrance.returnAt, bossEntrance.end));
  }
  function updateBossEntrance(T, dt) {
    const entrance = T.refuge.bossEntrance, { boss, age } = entrance;
    drag.dx = 0;
    if (T.shakeT > 0) T.shakeT -= dt;
    else T.shakeM = 0;
    if (boss.dead) { T.refuge.bossEntrance = null; return; }
    if (age >= .27 && entrance.waited < .75 && !bridgeBossActor(boss).userData.rigged) {
      entrance.waited += dt;
      return;
    }
    entrance.age += dt;
    if (age < bossEntrance.roarAt && entrance.age >= bossEntrance.roarAt) boss.roar = { age:0 };
    if (boss.roar) advanceBossRoar(boss, dt);
    if (entrance.age >= bossEntrance.end) T.refuge.bossEntrance = null;
  }
  function advanceCyclops(T, boss, dt) {
    const R = T.refuge, volley = boss.volleyThrows !== undefined;
    const travel = rearPace(boss, boss.faunStrike ? .10 : .59) * dt;
    if (boss.meleeKick) { advanceMeleeCyclops(T, boss, dt, travel); return; }
    const rangedIceKick = boss.longRange && R.mission === 2 && !stormwood.active(T);
    if ((!boss.longRange || rangedIceKick) && advanceCyclopsKick(T, boss, dt, travel)) return;
    if (advanceBossRoar(boss, dt)) return;
    if (boss.melee) { advanceMeleeCyclops(T, boss, dt, travel); return; }
    const { lerp, clamp } = THREE.MathUtils;
    const motion = boss.fireThrow ? stormwoodJourney.throwMotion : CYCLOPS_MOTION;
    const { releaseAt, throwTime } = motion;
    const { releasePoint, walkStride } = CYCLOPS_MOTION;
    const attack = boss.swing;
    if (attack) {
      const before = attack.age;
      attack.age += dt;
      if (before < releaseAt && attack.age >= releaseAt) {
        const height = boss.healthHeight;
        const [x, y, z] = releasePoint;
        const sin = Math.sin(boss.yaw), cos = Math.cos(boss.yaw);
        const from = boss.fireThrow ? stormwoodJourney.releaseOrigin(boss) : { x: WX(boss.lx) + (x * cos + z * sin) * height, y: y * height,
          z: WZ(boss.d) + (z * cos - x * sin) * height };
        T.refuge.rocks.push({ from,
          lx: attack.lx, d: attack.d, radius: boss.longRange ? .78 : 1.03, age: 0, flight: Math.min(2.25, .91 + boss.d * .012),
          seed: attack.seed, landed: false, slot: boss.refugeSlot, fiery: boss.fireThrow });
        playCombat('stoneCrash', .41, 0, 'ogreFall', 1.11);
        events.push({ cyclopsRock: 'launched', slot: boss.refugeSlot, lx: attack.lx, t: T.t });
      }
      if (attack.age >= throwTime) {
        boss.swing = null;
        boss.nextThrow = T.t + (volley ? volleyRecovery : 3.4 + boss.refugeSlot * .46);
        if (volley) {
          boss.volleyThrows++;
          const rally = !stormwood.firstLevel(T) && (boss.volleyThrows + boss.refugeSlot) % 3 === 0;
          if (rally && !R.cyclopes.some(ally => !ally.dead && ally.roar) &&
              R.cyclopes.some(ally => !ally.dead && ally.swing?.age < releaseAt)) {
            boss.roar = { age: 0 };
            events.push({ cyclopsVolleyRoar: boss.refugeSlot, t: T.t });
          }
        }
      }
      return;
    }
    const blockade = boss.longRange ? barrierDepth(T, boss, travel) : -Infinity;
    const retreat = Math.min(boss.d, Math.max(boss.stopD, blockade, boss.d - travel));
    let sidestep = 0;
    if (volley && boss.volleyThrows > 0) {
      const to = cyclopsLanes[boss.refugeSlot] + (boss.volleyThrows % 2 ? volleyLaneOffset : -volleyLaneOffset);
      sidestep = clamp(to - boss.lx, -volleyStepSpeed * dt, volleyStepSpeed * dt);
      boss.lx += sidestep;
    }
    boss.walkPhase += Math.hypot((boss.d - retreat) * DZ, WX(sidestep)) / (walkStride * boss.healthHeight);
    boss.d = retreat;
    const yaw = clamp(Math.atan2(WX(T.px - boss.lx), boss.d * DZ), -.57, .57);
    boss.yaw = lerp(boss.yaw, yaw, Math.min(1, dt * 5));
    if ((!boss.longRange && boss.d > boss.stopD + 15) ||
        T.t < boss.nextThrow || (!boss.firstThrow && T.t < R.nextRock) || R.rocks.length >= 4) return;
    boss.firstThrow = false;
    boss.rockHand = null;
    boss.swing = { cyclops: true, throwFaun: boss.fireThrow, age: 0, lx: clamp(T.px, -.84, .84), d: 1.6, seed: rng() * 7 };
    R.nextRock = T.t + (volley ? volleySpacing : 1.7);
    playCombat('woodCreak', .39, 0, 'wood', .78);
    events.push({ cyclopsRock: 'marked', slot: boss.refugeSlot, lx: boss.swing.lx, t: T.t });
  }
  function advanceMeleeCyclops(T, boss, dt, travel) {
    const { clamp, lerp, smoothstep } = THREE.MathUtils;
    const faunStrike = boss.faunStrike;
    const kick = boss.meleeKick;
    if (kick) {
      const previous = kick.age;
      kick.age += dt;
      boss.yaw = lerp(kick.fromYaw, kick.yaw, smoothstep(kick.age, 0, kick.contact * .60));
      if (previous < kick.contact && kick.age >= kick.contact) {
        const reason = faunStrike ? languageText('El fauno alcanzó al escuadrón', 'The faun hit the squad')
          : languageText('El cíclope gigante alcanzó al escuadrón', 'The giant cyclops hit the squad');
        const loss = boss.smallFaun ? Math.max(3, Math.ceil(drawn() * .16)) : Math.max(6, Math.ceil(drawn() * .25));
        const hits = forestImpact(T, kick.lx, kick.d, kick.radius, 2.7, loss, reason, 0);
        const [x, y] = sp(kick.lx, kick.d, .28);
        burst(x, y, 23, '#f2c69e', 277, .51, 2.7, 'shard');
        kickDust(kick.lx, kick.d, 2.15);
        playCombat('stoneCrash', .97, 0, 'ogreFall', .86);
        shake(6.1, .35);
        events.push({ cyclopsMelee: 'impact', clip: kick.clip ?? 'kick', slot: boss.refugeSlot, hits, t: T.t });
      }
      if (kick.age >= kick.duration) {
        boss.meleeKick = null;
        boss.nextStrike = T.t + meleeRecovery;
        stormwood.rotateFaunStrike(boss);
        const previousSide = boss.stepSide ?? (boss.refugeSlot % 2 ? -1 : 1);
        boss.stepSide = Math.abs(T.px) > .56 ? -Math.sign(T.px) : -previousSide;
      }
      return;
    }
    const oldDepth = boss.d, oldLane = boss.lx, gap = T.px - boss.lx;
    const tracking = 1 - smoothstep(boss.d, 28, 90);
    const recovery = clamp(((boss.nextStrike ?? 0) - T.t) / meleeRecovery, 0, 1);
    const step = (boss.stepSide ?? 0) * .19 * Math.sin(Math.PI * recovery) * (1 - smoothstep(Math.abs(gap), .16, .36));
    boss.lx += clamp(gap + step, -1.05 * tracking * dt, 1.05 * tracking * dt);
    boss.backpedaling = Boolean(boss.alternatesFaunStrikes && boss.d < boss.stopD);
    boss.d = boss.backpedaling ? Math.min(boss.stopD, boss.d + travel * .56) : Math.max(boss.stopD, boss.d - travel);
    const yaw = Math.atan2(WX(T.px - boss.lx), Math.max(2.2, (boss.d - 1.6) * DZ));
    const forward = (oldDepth - boss.d) * DZ, sideways = WX(boss.lx - oldLane);
    const movingYaw = boss.backpedaling ? yaw : clamp(Math.atan2(sideways, forward + dt * 2), -.98, .98);
    const moved = Math.hypot(forward, sideways);
    boss.yaw = lerp(boss.yaw, moved > .004 ? movingYaw : yaw * tracking, Math.min(1, dt * 8));
    const stride = faunStrike ? STORMWOOD_MOTION.faun.walkStride : CYCLOPS_MOTION.walkStride;
    boss.walkPhase += moved / (stride * boss.healthHeight);
    if (boss.d !== boss.stopD || T.t < (boss.nextStrike ?? 0) || Math.abs(T.px - boss.lx) > .39) return;
    if (T.refuge.cyclopes.some(other => other !== boss && !other.dead &&
        other.meleeKick?.age < other.meleeKick?.contact + .24)) return;
    const [kickX, , kickZ] = CYCLOPS_MOTION.kickPoint;
    const [contactX, contactZ] = faunStrike?.point ?? [kickX, kickZ];
    const strikeYaw = clamp(yaw - Math.atan2(contactX, contactZ), -.84, .84);
    const reach = boss.healthHeight;
    const dx = (contactX * Math.cos(strikeYaw) + contactZ * Math.sin(strikeYaw)) * reach;
    const dz = (contactZ * Math.cos(strikeYaw) - contactX * Math.sin(strikeYaw)) * reach;
    boss.meleeKick = { age: 0, clip: faunStrike?.clip, frame: faunStrike?.frame,
      contact: faunStrike?.contact ?? meleeContact, duration: faunStrike?.duration ?? meleeTime,
      radius: boss.smallFaun ? 1.62 : meleeRadius,
      lx: boss.lx + dx / BWW, d: boss.d - dz / DZ, fromYaw: boss.yaw, yaw: strikeYaw };
    playCombat('wing', .46, 0, 'wing', .81);
    events.push({ cyclopsMelee: 'marked', clip: boss.meleeKick.clip ?? 'kick', slot: boss.refugeSlot, t: T.t });
  }
  function iceStrikePoint(boss) {
    if (!boss.faunStrike) return CYCLOPS_MOTION.kickPoint;
    const { point, height } = stormwood.faunSwipe;
    return [point[0], height, point[1]];
  }
  function cyclopsKickReach(boss) {
    const [x, , z] = iceStrikePoint(boss);
    return Math.hypot(x, z) * boss.healthHeight;
  }
  function advanceCyclopsKick(T, boss, dt, travel) {
    const { clamp, lerp, smoothstep } = THREE.MathUtils;
    let kick = boss.iceKick;
    if (!kick) {
      const reach = cyclopsKickReach(boss);
      const block = blockingWall(T, boss, Math.max(travel, (reach + iceFace) / DZ - 3.7 + travel));
      if (!block) return false;
      const { wall } = block;
      const lateral = Math.min(.42, wallHalf * .83 / BWW);
      const lx = clamp(boss.lx, wall.lx - lateral, wall.lx + lateral);
      const x = WX(lx - boss.lx);
      const z = Math.sqrt(Math.max(.25, reach * reach - x * x));
      const [footX, , footZ] = iceStrikePoint(boss);
      const heading = Math.atan2(x, z) - Math.atan2(footX, footZ);
      const swipe = boss.faunStrike && stormwood.faunSwipe;
      kick = boss.iceKick = { age: 0, contact: swipe ? .52 : kickContact, duration: swipe ? 1.15 : kickTime,
        clip: swipe?.clip, frame: swipe?.frame, wall, lx, fromD: boss.d,
        plantedD: wall.d + (z + iceFace) / DZ, fromYaw: boss.yaw, heading };
      wall.until = Math.max(wall.until, T.t + kick.contact + .2);
      boss.swing = null;
      boss.roar = null;
      boss.rockHand = null;
      const readyToThrow = T.t + kick.duration + .35;
      boss.nextThrow = boss.longRange ? readyToThrow : Math.max(boss.nextThrow, readyToThrow);
      playCombat('wing', .28, 0, 'wing', .96);
      events.push({ cyclopsIceKick: 'started', slot: boss.refugeSlot, t: T.t });
    }
    const previous = kick.age;
    kick.age += dt;
    if (previous < kick.contact) {
      const plant = smoothstep(kick.age, 0, kick.contact);
      boss.d = lerp(kick.fromD, kick.plantedD, plant);
      boss.yaw = lerp(kick.fromYaw, kick.heading, plant);
      if (kick.age >= kick.contact && T.refuge.walls.includes(kick.wall)) {
        shatterIce(T, kick.wall, kick.lx, iceStrikePoint(boss)[1] * boss.healthHeight, boss);
        playCombat('ogreStep', .56, 0, 'ogreFall', .89);
        events.push({ cyclopsIceKick: 'impact', slot: boss.refugeSlot, t: T.t });
      }
    }
    if (kick.age < kick.duration) return true;
    boss.iceKick = null;
    return false;
  }
  function advanceCyclopsRocks(T, dt) {
    for (const rock of T.refuge.rocks) {
      rock.age += dt;
      if (rock.landed || rock.age < rock.flight) continue;
      rock.landed = true;
      if (T.end || T.retryAt !== null) continue;
      const { lx, d } = rock;
      const reason = rock.eagle ? languageText('Una roca de águila negra alcanzó al escuadrón', 'A black eagle’s rock hit the squad')
        : rock.fiery ? languageText('Una roca ardiente alcanzó al escuadrón', 'A burning boulder hit the squad')
        : languageText('La roca del cíclope alcanzó al escuadrón', 'The cyclops’ boulder hit the squad');
      const hits = forestImpact(T, lx, d, rock.eagle ? rock.radius : 1.73, 2.5,
        rock.eagle ? 6 : 4 + (rock.slot === 2 ? 1 : 0), reason, 0);
      const [x, y] = sp(lx, d, .43);
      burst(x, y, 23, rock.fiery ? '#ff6644' : '#ffc185', 249, .48, 2.55, 'shard');
      kickDust(lx, d, 1.5);
      playCombat('stoneCrash', .82, 0, 'ogreFall', .79);
      shake(4.2, .28);
      if (rock.eagle) events.push({ stormwoodEagle: 'impact', index:rock.slot, hits, lx, t:T.t });
      else events.push({ cyclopsRock: 'landed', slot: rock.slot, hits, lx, t: T.t });
    }
    T.refuge.rocks = T.refuge.rocks.filter(rock => rock.age < rock.flight + .82);
  }

  function spawnBanner(T, afterDark, opening = false) {
    const i = T.refuge.bannerIndex++;
    const options = afterDark ? nightBanners : banners;
    const val = opening ? '+4' : options[i % options.length];
    const refugeRune = val === 'mine' || val === 'storm' ? val : undefined;
    const lx = opening ? 0 : lanes[(i * 4) % lanes.length];
    const to = opening ? 0 : lanes[(i * 4 + (i % 2 ? 5 : 3)) % lanes.length];
    const d = opening ? 24 : i === 0 ? 39 : 58 + i % 3 * 7;
    const hp = Math.ceil((opening ? 2 : refugeRune ? 9 : val === 'x2' ? 15 : val[0] === '-' ? 8 : 5) * tune.arrowDamage);
    T.ents.push({ type: 'rune', val, refugeRune, good: val[0] !== '-', lx, d, hw: .20 * LXS, dep: 1.2, hp, max: hp, flash: 0,
      refugeTravel: { from: lx, to, depth: d, pace: tune.runeSpeed } });
    events.push({ refugeBanner: val, lx, to, t: T.t });
  }
  function spawnSupply(R, options) {
    const i = R.chestIndex++;
    const reward = options[i % options.length];
    const from = lanes[(i * 5 + 1) % lanes.length], to = lanes[(i * 5 + (i % 2 ? 7 : 5)) % lanes.length];
    const d = 53 + i % 3 * 6;
    const heavy = ['superBlast', 'rocket', 'tripleBlast', 'magicArrow'].includes(reward);
    spawnCage({ reward, lx: from, d, hp: heavy ? 8 : 5 });
    state.ents.at(-1).refugeTravel = { from, to, depth: d, pace: 7.5 };
    events.push({ refugeSupply: reward, from, to, t: state.t });
  }
  function moveSupply(prop, dt) {
    const { from, to, depth, pace } = prop.refugeTravel;
    prop.d -= pace * dt;
    const progress = 1 - THREE.MathUtils.smoothstep(prop.d, 4, depth + 9);
    prop.lx = THREE.MathUtils.lerp(from, to, progress);
  }

  function grant(T, power) {
    const stock = T.refuge.charges;
    stock[power] = Math.min(5, stock[power] + (['superBlast', 'rocket', 'tripleBlast', 'magicArrow'].includes(power) ? 1 : 2));
    events.push({ refugePower: power, stock: stock[power], t: T.t });
  }
  const isTarget = e => (e.type === 'orc' || e.type === 'boss') && !e.dead && e.hp > 0 && !protectedEnemy(e);
  function hordeCenter(T, ahead = 0) {
    const crowd = [];
    let boss;
    for (const e of T.ents) {
      if (e.d > 143 || e.d < 3 || !isTarget(e)) continue;
      const pace = e.kind === 'thrower' ? Math.min(rearPace(e), Math.max(0, e.d - orcThrowDepth(e)) / Math.max(ahead, .01))
        : rearPace(e);
      const depth = Math.max(tune.orcAttackD, e.d - pace * ahead, barrierDepth(T, e, pace * ahead));
      if (e.type === 'orc') crowd.push({ lx: e.lx, d: depth });
      else boss = { lx: e.lx, d: depth };
    }
    if (!crowd.length) return boss;
    let peak = 0, center;
    for (const point of crowd) {
      let mass = 0, x = 0, z = 0;
      for (const neighbor of crowd) {
        const horizontal = WX(point.lx - neighbor.lx);
        const longitudinal = (point.d - neighbor.d) * DZ;
        const weight = 1 - (horizontal ** 2 + longitudinal ** 2) / 45;
        if (weight <= 0) continue;
        mass += weight;
        x += neighbor.lx * weight;
        z += neighbor.d * weight;
      }
      const score = mass + (143 - point.d) * .006;
      if (score <= peak) continue;
      peak = score;
      center = { lx: x / mass, d: z / mass };
    }
    return center;
  }
  function arm(T, a) {
    const R = T.refuge;
    if (!R?.charges || T.t < R.nextPower) return;
    const selection = stormwood.firstLevel(T) ? stormwood.powers : powers;
    if (!selection.some(power => R.charges[power] > 0)) return;
    for (let i = 0; i < selection.length; i++) {
      const index = (R.powerIndex + i) % selection.length, power = selection[index];
      if (!R.charges[power]) continue;
      if (power === 'rocket' || power === 'superBlast' || power === 'tripleBlast') {
        if (!launchFlight(T, a, power)) continue;
      } else if (power === 'magicArrow') {
        if (!stormwood.castMagic(T, a)) continue;
      } else if (power === 'zigzag' || power === 'vortex') {
        if (!refugeNight.shoot(T, a, power, isTarget)) continue;
      } else {
        const target = T.ents.some(e => e.d > a.d && e.d < 112 && Math.abs(e.lx - a.lx) < (a.aimed ? .28 : .16) && isTarget(e));
        if (!target) continue;
        a.refugePower = power;
        a.draw = true;
      }
      R.charges[power]--;
      R.powerIndex = (index + 1) % selection.length;
      R.nextPower = T.t + (power === 'ice' ? 2.25 : power === 'rocket' ? 2.45 : 1.65);
      break;
    }
  }
  function launchFlight(T, arrow, power) {
    const rocket = power === 'rocket', duration = rocket ? flightTime : power === 'tripleBlast' ? .64 : .78;
    const aim = hordeCenter(T, duration);
    if (!aim) return false;
    T.refuge.flights.push({ from: arrow.lx, start: arrow.d, ...aim, t: T.t, rocket, power, duration, nextAim: 0 });
    arrow.dead = true;
    if (rocket) {
      const [x, y] = sp(arrow.lx, arrow.d, 1.8);
      burst(x, y, 12, '#ffd49b', 174, .44, 2.5);
      sfx('refugeRocketLaunch');
      events.push({ refugeRocketLaunch: true, ...aim, t: T.t });
    } else playCombat('wing', .44, 0, 'wing', 1.23);
    return true;
  }
  function advanceFlights(T) {
    const R = T.refuge, pending = [];
    for (const flight of R.flights) {
      const age = T.t - flight.t, remaining = flight.duration - age;
      if (remaining > 0) {
        if (age >= flight.nextAim) {
          const aim = hordeCenter(T, remaining);
          if (aim) {
            const follow = THREE.MathUtils.lerp(.46, .85, age / flight.duration);
            flight.lx = THREE.MathUtils.lerp(flight.lx, aim.lx, follow);
            flight.d = THREE.MathUtils.lerp(flight.d, aim.d, follow);
          }
          flight.nextAim = age + (remaining > .21 ? .14 : .05);
        }
        if (flight.rocket && age >= rushTime && !flight.descending) {
          flight.descending = true;
          sfx('refugeRocketFall');
        }
        pending.push(flight);
        continue;
      }
      const aim = hordeCenter(T) ?? flight;
      if (flight.power === 'tripleBlast') stormwood.scheduleBlasts(T, aim);
      else detonateFlight(T, aim, flight.power);
    }
    R.flights = pending;
  }
  function detonateFlight(T, { lx, d, index }, power) {
    const R = T.refuge;
    const rocket = power === 'rocket', triple = power === 'tripleBlast';
    const radius = rocket ? rocketRadius() : BR_WIDTH * (triple ? .29 : .59);
    let kills = 0, bosses = 0;
    for (const enemy of T.ents) {
      if (!isTarget(enemy) || Math.hypot(WX(enemy.lx - lx), (enemy.d - d) * DZ) > radius) continue;
      const boss = enemy.type === 'boss';
      dealEnemyDamage(T, enemy, boss ? Math.max(28, enemy.max * (rocket ? .18 : triple ? .10 : .16)) : enemy.hp);
      enemy.flash = .18;
      if (enemy.hp <= 0) killEnt(enemy, false, boss || kills < 5);
      if (boss) bosses++;
      else kills++;
    }
    if (T.arrowBlasts.length >= 6) T.arrowBlasts.shift();
    T.arrowBlasts.push({ lx, d, h: .75, age: 0, super: !triple, rocket, radius, effectTime: rocket ? 1.55 : triple ? .83 : .95 });
    if (rocket) {
      if (R.scars.length >= 3) R.scars.shift();
      R.scars.push({ lx: THREE.MathUtils.clamp(lx, -.70, .70), d, t: T.t });
    }
    const [x, y] = sp(lx, d, .42);
    burst(x, y, triple ? 17 : 28, '#ffad62', triple ? 290 : 416, .78, 3.5, 'shard');
    burst(x, y, triple ? 14 : 23, '#ffe5a2', triple ? 275 : 395, .59, 2.5);
    kickDust(lx, d, rocket ? 2.9 : triple ? 1.65 : 2.45);
    sfx(rocket ? 'refugeRocketImpact' : 'superArrowBlast');
    shake(rocket ? 7.6 : triple ? 4.7 : 6.6, rocket ? .48 : .38);
    if (rocket) events.push({ refugeRocketImpact: true, kills, bosses, radius, lx, d, t: T.t });
    else events.push({ refugeArrow: power, index, hits: kills + bosses, lx, d, radius, t: T.t });
  }
  function makeRocketDescent(ac) {
    const rate = 24000, duration = flightTime - rushTime;
    const buffer = ac.createBuffer(1, Math.ceil(rate * duration), rate);
    const samples = buffer.getChannelData(0);
    const cutoff = frequency => 1 - Math.exp(-2 * Math.PI * frequency / rate);
    const airFilter = cutoff(2900), motorFilter = cutoff(390), bassFilter = cutoff(102);
    let seed = 29813, air = 0, motor = 0, bass = 0, phase = 0, flutter = 0;
    for (let i = 0; i < samples.length; i++) {
      const p = i / samples.length;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      air += airFilter * (noise - air);
      motor += motorFilter * (noise - motor);
      bass += bassFilter * (noise - bass);
      flutter += .004 * (noise - flutter);
      const frequency = 1110 - 735 * p ** .71 + 168 * flutter;
      phase += 2 * Math.PI * frequency / rate;
      const attack = Math.min(1, p / .09);
      const tail = Math.min(1, (1 - p) / .023);
      const approach = (.20 + .80 * p ** .59) * attack * tail;
      const turbulence = 1 + 1.5 * flutter + Math.sin(phase * .073) * .10;
      const whistle = (.11 + .07 * flutter) * Math.sin(phase + 1.4 * noise) + .024 * Math.sin(phase * 2.01);
      samples[i] = Math.tanh(approach * (turbulence * (1.26 * (air - motor) + 1.21 * (motor - bass)) + whistle + bass * 2.06));
    }
    return buffer;
  }
  function refund(T, arrow) {
    const power = arrow.refugePower;
    if (power) T.refuge.charges[power] = Math.min(5, T.refuge.charges[power] + 1);
  }
  function impact(T, a, target) {
    if (!a.refugePower || !isTarget(target)) return false;
    const { refugePower: power } = a;
    const R = T.refuge, h = a.h ?? 1.25;
    const lx = THREE.MathUtils.clamp(a.lx, -(BWW - wallHalf) / BWW, (BWW - wallHalf) / BWW);
    const d = Math.max(5.3, target.d - Math.min(1.45, target.dep * .66));
    a.dead = true;
    delete a.refugePower;
    if (power === 'ice') {
      if (R.walls.length >= 3) R.walls.shift();
      const depth = target.kind === 'cyclops' ? Math.max(5.3, target.d - (cyclopsKickReach(target) + iceFace) / DZ + .24) : d;
      R.walls.push({ lx, d: depth, start: T.t, until: T.t + wallTime });
      const [x,y] = sp(lx, depth, h);
      burst(x, y, 18, '#b8f0ff', 194, .54, 2.5, 'shard');
      playCombat('runePlate', .74, 0, 'splinter', .86);
      events.push({ refugeWall: true, lx, d: depth, t: T.t });
      return true;
    }
    const origin = a.lx, radius = 5.5;
    const [px,py] = sp(origin, d, h);
    let hits = 0;
    const foes = T.ents.filter(isTarget)
      .filter(e => Math.abs(WX(e.lx - origin)) < 4.65 && e.d >= d - 4 && e.d < d + 44)
      .sort((a,b) => Math.abs(a.d-d) - Math.abs(b.d-d));
    for (const e of foes) {
      if (hits >= 12 && e.type === 'orc') continue;
      dealEnemyDamage(T, e, e.type === 'boss' ? Math.max(12, e.max * .07) : e.hp);
      e.flash = .14;
      if (e.hp <= 0) killEnt(e, false);
      hits++;
    }
    R.wind.push({ lx: origin, d, t: T.t, seed: fxr() * 6.28 });
    burst(px, py, 21, '#d4fbff', 238, .48, 2.3);
    playCombat('wing', .48, 0, 'wing', 1.24);
    events.push({ refugeArrow: power, hits, radius, t: T.t });
    return true;
  }
  function blockingWall(T, e, travel) {
    let block;
    for (const wall of T.refuge.walls) {
      if (T.t >= wall.until || Math.abs(WX(e.lx - wall.lx)) > wallHalf + WX(e.hw) * .28) continue;
      const edge = wall.d + Math.min(3.7, e.dep * .67);
      if (e.d >= wall.d - .55 && e.d - travel <= edge && (!block || edge > block.edge)) block = { wall, edge };
    }
    return block;
  }
  function barrierDepth(T, e, travel) {
    return blockingWall(T, e, travel)?.edge ?? -Infinity;
  }
  function advanceIceStrike(T, boss, dt, travel) {
    const block = blockingWall(T, boss, travel);
    if (!block) {
      const swing = boss.swing;
      if (!swing?.ice) return false;
      swing.age += dt;
      if (swing.age < swing.duration) return true;
      boss.swing = null;
      boss.nextStrike = T.t + .24;
      return false;
    }
    const { wall } = block;
    boss.d = Math.min(boss.d, block.edge);
    const hitLane = THREE.MathUtils.clamp(boss.lx, wall.lx - .28, wall.lx + .28);
    const heading = Math.atan2(WX(boss.lx - hitLane), (boss.d - wall.d) * DZ + .9);
    boss.yaw = THREE.MathUtils.lerp(boss.yaw || 0, heading, Math.min(1, dt * 9));
    boss.roar = null;
    boss.swing = { ice: true, lx: hitLane, age: 0, windup: 0, duration: iceRecovery };
    shatterIce(T, wall, hitLane, 1.12, boss);
    return true;
  }
  function shatterIce(T, wall, hitLane, height, boss) {
    const R = T.refuge;
    R.walls = R.walls.filter(other => other !== wall);
    if (R.shattered.length >= 3) R.shattered.shift();
    R.shattered.push({ lx: wall.lx, d: wall.d, t: T.t });
    const [x, y] = sp(hitLane, wall.d, height);
    burst(x, y, 25, '#c3faff', 293, .69, 2.6, 'shard');
    burst(x, y + 12, 17, '#e4feff', 215, .46, 2);
    sfx('refugeIceShatter');
    shake(4.2, .29);
    events.push({ refugeIceShattered: true, by: boss.kind, slot: boss.refugeSlot, d: wall.d, t: T.t });
  }

  function dress(T) {
    if (!active(T)) return;
    if (night(T)) { refugeNight.dress(); return; }
    sky ??= canvasTex(320, 512, (g,w,h) => {
      const stops = [[0,'#10172f'], [.12,'#202640'], [.26,'#4a395a'],
        [.42,'#81506b'], [.55,'#c77d72'], [.78,'#70506a'], [1,'#33314d']];
      const gradient = g.createLinearGradient(0, 0, 0, h);
      for (const [offset,color] of stops) gradient.addColorStop(offset, color);
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
      const sunlight = g.createRadialGradient(w * .76, h * .44, 0, w * .76, h * .44, 94);
      sunlight.addColorStop(0, '#f5a37f72');
      sunlight.addColorStop(.33, '#e7887959');
      sunlight.addColorStop(1, '#9d687e00');
      g.fillStyle = sunlight;
      g.fillRect(0, 0, w, h);
      for (const [x,y,rx,ry] of [[32,46,134,11], [271,108,93,8], [168,25,81,6], [122,84,71,5]]) {
        g.save();
        g.translate(x,y);
        g.rotate(-.075);
        g.scale(rx,ry);
        const cloud = g.createRadialGradient(0,0,0,0,0,1);
        cloud.addColorStop(0,'#f4a9a74d');
        cloud.addColorStop(1,'#daa8a700');
        g.fillStyle = cloud;
        g.fillRect(-1,-1,2,2);
        g.restore();
      }
    });
    world.background = sky;
    world.fog.color.setHex(0x705674);
    world.fog.near = 44;
    world.fog.far = 169;
    SUN.color.setHex(0xffb891);
    SUN.intensity = 1.29;
    bridgeLight.color.setHex(0xb3bee9);
    bridgeLight.intensity = .83;
    RIM.color.setHex(0xed9079);
    RIM.intensity = 1.15;
    sunGlow.material.opacity = .08;
  }
  function loadBarrier() {
    if (loading) return;
    const loader = new THREE.GLTFLoader();
    loading = loader.parseAsync(glbBuffer(window.REFUGE_ICE_WALL_GLB), '').then(({scene}) => {
      barrier = scene;
    }).catch(error => console.warn('Refuge ice wall', error));
    loader.parseAsync(glbBuffer(window.REFUGE_ICE_SHATTER_GLB), '').then(({scene, animations}) => {
      const tracks = animations.flatMap(clip => clip.tracks);
      if (!tracks.length) throw new Error('Missing Blender ice shatter animation');
      shatter = { scene, clip: new THREE.AnimationClip('Estallido de escarcha', -1, tracks) };
    }).catch(error => console.warn('Refuge ice shatter', error));
  }
  function prepareMist() {
    if (mistTexture) return;
    mistTexture = canvasTex(64, 64, (g,w,h) => {
      const gradient = g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
      gradient.addColorStop(0,'rgba(238,251,255,.94)');
      gradient.addColorStop(.38,'rgba(206,245,255,.49)');
      gradient.addColorStop(1,'rgba(151,221,255,0)');
      g.fillStyle = gradient;
      g.fillRect(0,0,w,h);
    });
    trail = Array.from({length: 18}, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture, depthWrite: false,
        transparent: true, blending: THREE.AdditiveBlending, toneMapped: false }));
      sprite.visible = false;
      world.add(sprite);
      return sprite;
    });
  }
  function prepareScorches() {
    const map = canvasTex(128, 128, (g, w, h) => {
      const gradient = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, 58);
      gradient.addColorStop(0, '#2d1722ca');
      gradient.addColorStop(.48, '#35222c7f');
      gradient.addColorStop(1, '#36243100');
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
      g.lineJoin = 'bevel';
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.39996, dx = Math.cos(angle), dy = Math.sin(angle);
        const points = [[5,0],[15,4],[24,-3],[35,2],[48,0]];
        g.beginPath();
        for (const [ahead, side] of points) {
          const x = w / 2 + dx * ahead - dy * side;
          const y = h / 2 + dy * ahead + dx * side;
          if (ahead === 5) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.strokeStyle = '#4f2f2a'; g.lineWidth = 4; g.stroke();
        g.strokeStyle = '#180f18'; g.lineWidth = 1.7; g.stroke();
      }
    });
    const plane = new THREE.PlaneGeometry(5.1, 4.45);
    plane.rotateX(-Math.PI / 2);
    scorchModels = Array.from({length: 3}, () => {
      const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
        map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      }));
      mesh.visible = false;
      world.add(mesh);
      return mesh;
    });
  }
  function render(T) {
    renderIntroFade(T.refuge?.intro);
    if (wallModels) for (const model of wallModels) model.visible = false;
    if (trail) for (const sprite of trail) sprite.visible = false;
    if (scorchModels) for (const mesh of scorchModels) mesh.visible = false;
    for (const model of shatterModels) model.effect.visible = false;
    refugeNight.render(T);
    if (!active(T)) return;
    if (barrier && !wallModels && T.refuge.walls.length) {
      wallModels = Array.from({length: 3}, () => {
        const model = barrier.clone();
        model.visible = false;
        world.add(model);
        return model;
      });
    }
    if (wallModels) T.refuge.walls.forEach((wall,i) => {
      const model = wallModels[i];
      const up = THREE.MathUtils.smoothstep(T.t - wall.start, 0, .20);
      const melt = THREE.MathUtils.smoothstep(wall.until - T.t, 0, .70);
      model.visible = true;
      model.position.set(WX(wall.lx), -.13 * (1 - melt), WZ(wall.d));
      model.scale.set(wallWidthScale, Math.max(.01, 1.48 * up * melt), 1.05);
    });
    if (shatter) T.refuge.shattered.forEach((broken, i) => {
      if (T.t - broken.t >= shatter.clip.duration) return;
      if (!shatterModels[i]) {
        const effect = shatter.scene.clone();
        const mixer = new THREE.AnimationMixer(effect);
        const action = mixer.clipAction(shatter.clip).setLoop(THREE.LoopOnce, 0);
        action.clampWhenFinished = true;
        world.add(effect);
        shatterModels[i] = { effect, mixer, action };
      }
      const { effect, mixer, action } = shatterModels[i];
      effect.visible = true;
      effect.position.set(WX(broken.lx), 0, WZ(broken.d));
      effect.scale.set(wallWidthScale, 1.48, 1.05);
      action.reset().play();
      mixer.setTime(T.t - broken.t);
    });
    if (T.refuge.scars.length && !scorchModels) prepareScorches();
    T.refuge.scars.forEach((scar, i) => {
      const mesh = scorchModels[i];
      mesh.position.set(WX(scar.lx), .036, WZ(scar.d));
      mesh.rotation.y = scar.lightning ? .28 : scar.t;
      mesh.scale.set(scar.lightning ? 1.38 : 1, 1, scar.lightning ? 1.65 : 1);
      mesh.material.opacity = .94 * (1 - THREE.MathUtils.smoothstep(T.t - scar.t, 2.5, 4.6));
      mesh.visible = true;
    });
    const powered = T.arrows.filter(a => a.refugePower);
    if (!powered.length) return;
    prepareMist();
    let i = 0;
    for (const a of powered) {
      for (let dot = 0; dot < 6 && i < trail.length; dot++) {
        const sprite = trail[i++], d = a.d - 2.45 * dot;
        if (d < 0) continue;
        sprite.visible = true;
        sprite.position.set(WX(a.lx - a.vlx * dot * .017), a.h ?? 1.25 + Math.sin(dot*.82+T.t*7)*.12, WZ(d));
        const size = .30 + dot * .20;
        sprite.scale.set(size*.9, size*.69, 1);
        sprite.material.color.setHex(colors[a.refugePower]);
        sprite.material.opacity = .66 - dot * .093;
      }
    }
  }
  function renderIntroFade(intro) {
    const opacity = intro ? introFrame(intro).opacity : 1;
    const actor = intro && bridgeBossActor(intro.boss);
    for (const [material, original] of fadedMaterials) {
      if (opacity < 1 && actor.userData.mats.includes(material)) continue;
      Object.assign(material, original);
      material.needsUpdate = true;
      fadedMaterials.delete(material);
    }
    if (opacity >= 1) return;
    if (opacity <= 0) actor.visible = false;
    for (const material of actor.userData.mats) {
      if (!fadedMaterials.has(material)) {
        fadedMaterials.set(material, {
          opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite,
        });
        material.transparent = true;
        material.depthWrite = false;
        material.needsUpdate = true;
      }
      material.opacity = fadedMaterials.get(material).opacity * opacity;
    }
  }
  function drawEffects(T) {
    if (!active(T)) return;
    if (night(T)) refugeNight.draw(T);
    ctx.save();
    const { releaseAt } = CYCLOPS_MOTION;
    for (const boss of T.refuge.cyclopes) {
      const swing = boss.swing;
      if (!boss.dead && swing && swing.age < releaseAt) drawCyclopsMark(swing, swing.age / releaseAt);
      const kick = boss.meleeKick;
      if (!boss.dead && kick && kick.age < kick.contact)
        drawCyclopsMark(kick, kick.age / kick.contact, kick.radius, '#ff965a');
    }
    for (const rock of T.refuge.rocks) {
      if (!rock.landed) drawCyclopsMark(rock, rock.age / rock.flight, rock.eagle ? rock.radius : undefined);
    }
    for (const flight of T.refuge.flights) drawFlight(T.t - flight.t, flight);
    for (const gust of T.refuge.wind) {
      const life = (T.t - gust.t) / 1.18;
      const fade = (1 - life) ** .93;
      const front = gust.d + 6 + life * 40;
      for (let row = 0; row < 9; row++) {
        const depth = front - row * 2.45;
        ctx.beginPath();
        for (let i = 0; i <= 20; i++) {
          const t = i / 20, lane = gust.lx + (t - .5) * (.67 + life * .63);
          const wave = Math.sin(t * 6.3 + gust.seed + row * .22 + life * 6);
          const [x,y] = sp(lane, depth + wave * (1.8 + row * .35), .47 + row * .16 + wave * .26);
          if (i === 0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
        }
        ctx.lineCap = 'round';
        ctx.globalAlpha = fade * (.29 - row * .018);
        ctx.lineWidth = Math.max(3, (17 - row) * sAt(depth));
        ctx.strokeStyle = '#76f4e6';
        ctx.stroke();
        ctx.globalAlpha = fade * (.88 - row * .055);
        ctx.lineWidth = Math.max(1.4, (5.8 - row * .45) * sAt(depth));
        ctx.strokeStyle = row % 2 ? '#9debeb' : '#f0ffeb';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawCyclopsMark({ lx, d }, progress, radius = 1.84, color = '#ff803f') {
    ctx.save();
    traceArrowShockwave(lx, d, radius, .034);
    ctx.globalAlpha = .24 + progress * .25;
    ctx.fillStyle = '#a71c13'; ctx.fill();
    ctx.globalAlpha = .74 + .22 * progress;
    ctx.strokeStyle = '#ffe1a4'; ctx.lineWidth = 2.3; ctx.stroke();
    traceArrowShockwave(lx, d, radius * (.24 + progress * .66), .045);
    ctx.strokeStyle = color; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.restore();
  }
  function flightPosition(flight, age) {
    const { clamp, lerp } = THREE.MathUtils;
    const airborne = clamp(age / flight.duration, 0, 1);
    const h = flight.rocket ? age < rushTime
      ? 1.75 + 30 * (age / rushTime) ** 1.35
      : 31.75 * (1 - ((age - rushTime) / (flightTime - rushTime)) ** 1.42)
      : 1.75 * (1 - airborne) + Math.sin(airborne * Math.PI) * 8.5;
    return sp(lerp(flight.from, flight.lx, airborne), lerp(flight.start, flight.d, airborne), h);
  }
  function drawFlight(age, flight) {
    for (let i = flight.rocket ? 10 : 4; i > 0; i--) {
      const past = age - i * .041;
      if (past < 0) continue;
      const [x, y] = flightPosition(flight, past);
      const size = 8 + 2.7 * i;
      ctx.globalAlpha = .74 * (1 - i / 12);
      ctx.drawImage(arrowBlastSmoke, x - size, y - size, size * 2, size * 2);
    }
    const [x, y] = flightPosition(flight, age);
    const [tx, ty] = flightPosition(flight, Math.max(0, age - .038));
    const size = (flight.rocket ? 22 : 14) + Math.sin(age * 80) * 4;
    ctx.globalAlpha = .95;
    ctx.drawImage(arrowBlastFlare, x - size, y - size, size * 2, size * 2);
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
    ctx.strokeStyle = flight.rocket ? '#ff963e' : '#ffc978'; ctx.lineWidth = flight.rocket ? 8 : 5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = '#fff4c5'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function drawBossHealth(bosses) {
    const { clamp } = THREE.MathUtils;
    const near = bosses.filter(e => e.refugeBoss && e.hp > 0 && bridgeBossActor(e).userData.rigged).sort((a,b) => a.d - b.d);
    const drawnBars = [], heads = [];
    const hudTop = BTN.pause.y + iconButtonHeight() / 2 + 6;
    for (const boss of near) {
      const h = boss.healthHeight ?? LARGE_ENEMY_HEALTH[boss.kind].height;
      const [faceX, faceY] = sp(boss.lx, boss.d, h * .93);
      const frontal = Math.cos(boss.yaw ?? 0);
      const offset = h * .115;
      const lx = boss.lx + Math.sin(boss.yaw ?? 0) * offset / BWW;
      const depth = boss.d - frontal * offset / DZ;
      const [x, y] = sp(lx, depth, h * .69);
      const [edge] = sp(lx + h * .075 / BWW, depth, h * .69);
      const w = clamp(Math.abs(edge - x) * 2, 22, 53), half = w / 2;
      const head = { x: faceX, y: faceY, half: half * .84, height: clamp(Math.abs(y-faceY) * .56, 9, 39) };
      const blocked = y => heads.some(p => Math.abs(p.x-x) < p.half + half && Math.abs(p.y-y) < p.height + 5)
        || drawnBars.some(p => Math.abs(p.x-x) < p.half + half + 3 && Math.abs(p.y-y) < 10);
      const below = sp(lx, depth, h * .59)[1];
      const row = blocked(y) ? below : y;
      const visible = !blocked(row);
      heads.push(head);
      if (x<half+2 || x>W-half-2 || row<hudTop || row>H-26 || !visible) continue;
      const hp = clamp(boss.hp / boss.max, 0, 1), thick = w > 37 ? 6 : 5;
      ctx.fillStyle = '#28191fee';
      ctx.fillRect(x-half-1, row-thick/2-1, w+2, thick+2);
      ctx.strokeStyle = '#eacb9ad4';
      ctx.lineWidth = 1;
      ctx.strokeRect(x-half-1, row-thick/2-1, w+2, thick+2);
      ctx.fillStyle = boss.flash > 0 ? '#ffd18f' : '#d96050';
      ctx.fillRect(x-half, row-thick/2, w*hp, thick);
      drawnBars.push({ x, y:row, half });
    }
  }
  function drawNightHud(T) {
    const label = T.banner?.txt;
    if (!label) return;
    const width = Math.min(260, W * .57), x = 12, y = H - 66;
    ctx.save();
    ctx.globalAlpha = Math.min(1, T.banner.t * 3);
    ctx.fillStyle = '#151321de';
    ctx.strokeStyle = '#9e846d8c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, width, 29, 7);
    else ctx.rect(x, y, width, 29);
    ctx.fill(); ctx.stroke();
    ctx.font = `bold 14px ${FONT}`;
    const size = Math.min(14, 14 * (width - 14) / Math.max(1, ctx.measureText(label).width));
    text(label, x+width/2, y+14, size, '#ffe9c8', 'center', 'bold');
    ctx.restore();
  }

  function activateBanner(T, e) {
    refugeNight.activateBanner(T, e, isTarget, hordeCenter(T));
  }

  return { active, night, initialize, activateBanner, advance, updateIntro, canSkipIntro, finishIntro, introFrame,
    bossEntranceBlend, updateBossEntrance, moveSupply, grant, arm, refund, makeRocketDescent,
    advanceCyclops, holdsCyclopsRock, impact, barrierDepth, advanceIceStrike, dress, render, drawEffects,
    drawNightHud, drawBossHealth, powerLabel, squadLimit };
})();
