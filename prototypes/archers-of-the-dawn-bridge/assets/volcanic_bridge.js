const VOLCANIC_BRIDGE = {
  start: -22, eagleDelay: 5, eagleCount: 4, eagleGate: 45,
  eruption: 66, revealTime: 5.4, meteorCheckpoint: 154,
  gates: [184, 223], duel: 243, finish: 282,
  peaks: [{ x: -31, d: 630, height: 45, width: 35 }, { x: 33, d: 667, height: 51, width: 37 }],
};
const VOLCANIC_METEORS = {
  impactRadius: 1.43, fissureRadius: 0.96, heatDelay: 0.38, heatTime: 3.30, maxFissures: 56,
};
const VOLCANIC_EAGLE_DIVE = {
  firstAt: 2.35, stagger: 1.05, lockAt: 0.42, strikeAt: 1.22, finishAt: 2.16, rest: 2.40, restStep: 0.30,
};
const VOLCANIC_RIDERS = {
  lanes: [-3.32, 0, 3.32], ranks: [[0, 1, 2], [2, 1, 0], [1, 0, 2]],
  pause: 1.78, draw: 0.59, stagger: 0.095, recovery: 0.31, arrowSpeed: 20.5, impactRadius: 0.88,
  advanceBetweenWaves: 2.0,
  targetSpacing: 1.40, mountYaw: [0.14, -0.09, -0.14],
  pace: 3.7, firstDistance: 6.6, rankSpacing: 2.65, mountScale: 0.86, seatHeight: 3.62, seatZ: -0.57,
};
const VOLCANIC_RIDER_FALL = { offSaddle: 0.82, hold: 0.20, sink: 0.48 };
function volcanicRiderFallEnd() {
  return VOLCANIC_RIDER_FALL.offSaddle + window.HORSE_GUARD_ANIMATIONS.death.duration +
    VOLCANIC_RIDER_FALL.hold + VOLCANIC_RIDER_FALL.sink;
}
const VOLCANIC_MAGE = {
  entry: 300, stand: 275, height: 3.06, maxLife: 12,
  deathTime: 1.78, hitTime: 0.34, bindingTime: 3, crystalRadius: 0.61,
  crystalCycle: 3.25, crystalLitTime: 2.12, shockInterval: 0.76,
  shieldCycle: ['fixed', 'moving', 'blink'],
  crystalLayouts: [
    [[-4.15, 1.63, -1.35], [4.10, 2.22, -0.85], [0.10, 4.37, -1.6]],
    [[-3.62, 2.95, -1.85], [2.80, 1.41, -0.78], [1.30, 4.65, -1.57]],
    [[-2.48, 1.38, -0.72], [3.63, 2.80, -1.92], [-1.20, 3.98, -0.65]],
  ],
  order: ['orb', 'lightning', 'sky', 'wave', 'lightning', 'blades'],
  spells: {
    orb: { clip: 'orb', time: 1.88, releases: [0.71, 0.91, 1.11] },
    sky: { clip: 'sky', time: 1.63, releases: [0.59] },
    lightning: { clip: 'lightning', time: 1.82, releases: [0.81, 1.50] },
    wave: { clip: 'orb', time: 1.64, releases: [0.78] },
    blades: { clip: 'sky', time: 1.66, releases: [0.65] },
  },
};
const VOLCANIC_DUEL = {
  maxHealth: 100, recovery: 0.68,
  damage: { orb: 16, wave: 24, blade: 18, lightning: 30, sky: 12, guard: 16 },
};

let volcanicMusic = null, volcanicMusicDecode = null;
function preloadVolcanicMusic() {
  if (!audio || audio.clips.volcanicDuel || volcanicMusicDecode || !window.STORM_MAGE_BATTLE_RECORDING) return;
  const bytes = glbBuffer(window.STORM_MAGE_BATTLE_RECORDING);
  volcanicMusicDecode = audio.ac.decodeAudioData(bytes).then(clip => { audio.clips.volcanicDuel = clip; })
    .catch(error => console.warn('Storm Mage music did not load', error));
}
function stopVolcanicMusic() {
  if (!volcanicMusic) return;
  const { source, gain } = volcanicMusic, now = audio.ac.currentTime;
  volcanicMusic = null;
  gain.gain.setTargetAtTime(0, now, 0.064);
  source.stop(now + 0.24);
}
function updateVolcanicMusic(T) {
  const musicAt = T.volcanic?.mage.startedAt, clip = audio?.clips.volcanicDuel;
  if (musicAt == null || scene !== 'crossing' || T.end || T.volcanic?.mage.deadAt != null || document.hidden || muted) {
    stopVolcanicMusic();
    return;
  }
  if (volcanicMusic || !clip || !audio.out || audio.ac.state !== 'running') return;
  const source = audio.ac.createBufferSource(), gain = audio.ac.createGain();
  const now = audio.ac.currentTime;
  source.buffer = clip; source.loop = true;
  source.connect(gain).connect(audio.out);
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(0.64, now + 0.72);
  source.onended = () => { source.disconnect(); gain.disconnect(); };
  source.start(now, (T.t - musicAt) % clip.duration);
  volcanicMusic = { source, gain };
}

function startVolcanicBridge(T) {
  T.crossing.crossed = true;
  T.volcanic = {
    walked: 0, eaglesSpawned: false, eaglesLeft: VOLCANIC_BRIDGE.eagleCount, fallenEagles: [],
    riders: { wave: 0, defeated: 0, pairs: [], fallen: [], shots: [], at: Infinity, limit: null,
      nextWaveD: null, startedAt: null, clearedAt: null },
    cinematicAt: null, eruptedAt: null, nextMeteor: Infinity, meteorCount: 0,
    fissures: [], graceUntil: 0,
    gates: VOLCANIC_BRIDGE.gates.map((d, i) => ({
      d, hits: 0, need: i === 0 ? 4 : 5, openedAt: null, hitAt: -Infinity,
      diamonds: (i === 0 ? [1.24, 2.10, 2.96, 3.82] : [2.32]).map((h, slot) => ({
        lx: 0, d: d - (i ? 2.7 : 1.42), h, size: i ? 0.30 : 0.43, slot, hitAt: null,
      })),
    })),
    mage: { kind: 'volcanicMage', d: VOLCANIC_MAGE.entry, lx: 0, hw: 0.108, dep: 2.2, hp: VOLCANIC_MAGE.maxLife, max: VOLCANIC_MAGE.maxLife,
      startedAt: null, deadAt: null, nextCast: Infinity, flashAt: -Infinity, spell: 0, cast: null,
      yaw: 0, gait: null, stride: 0, crystals: [], crystalRound: 0, shieldStep: 0, binding: null, shieldHitAt: -Infinity },
    duel: { health: VOLCANIC_DUEL.maxHealth, beforeHit: VOLCANIC_DUEL.maxHealth, hitAt: -Infinity },
    nextGuardWave: Infinity, guardWave: 0, hazards: [], impacts: [],
  };
  initializeSeaFinale(T);
}
function volcanicForwardLimit(T) {
  const V = T.volcanic;
  if (V.eaglesLeft) return VOLCANIC_BRIDGE.eagleGate;
  if (V.riders.defeated < VOLCANIC_RIDERS.ranks.length * VOLCANIC_RIDERS.lanes.length) {
    return V.riders.limit ?? VOLCANIC_BRIDGE.eagleGate;
  }
  const gate = V.gates.find(gate => gate.openedAt === null || T.t - gate.openedAt < 0.80);
  if (gate) return gate.d - 7;
  return V.mage.deadAt === null ? VOLCANIC_BRIDGE.finish - 14 : seaForwardLimit(T);
}
function volcanicCheckpoint(T, d) {
  T.crossing.safeD = d;
  T.crossing.safeLx = 0;
}
function resetVolcanicThreats(T) {
  const V = T.volcanic;
  V.graceUntil = T.t + 1.25;
  V.hazards.length = 0;
  V.impacts.length = 0;
  V.riders.shots.length = 0;
  if (V.riders.limit !== null && V.riders.pairs.some(pair => pair.deadAt === null)) V.riders.at = T.t + 1.9;
  V.mage.cast = null;
  if (V.mage.binding) raiseVolcanicShield(T);
  V.mage.nextCast = T.t + 1.4;
  Object.assign(V.duel, { health: VOLCANIC_DUEL.maxHealth, beforeHit: VOLCANIC_DUEL.maxHealth, hitAt: -Infinity });
  resetSeaThreats(T);
  for (const enemy of T.ents) {
    if (enemy.kind === 'forestEagle') {
      enemy.dive = null;
      enemy.nextDive = T.t + 2 + enemy.index * 0.9;
      enemy.h = Math.max(enemy.h, 5);
    } else if (enemy.duelGuard) {
      enemy.d = Math.max(enemy.d, T.crossing.d + 30);
      enemy.swing = null;
      enemy.atk = false;
    }
  }
}
function updateVolcanicDiamonds(T) {
  const [gate, bombGate] = T.volcanic.gates;
  for (const gem of gate.diamonds) {
    if (gem.hitAt !== null) continue;
    const phase = THREE.MathUtils.euclideanModulo(T.t * (0.36 + 0.018 * gem.slot) + gem.slot * 0.47, 2);
    gem.lx = (Math.abs(phase - 1) * 2 - 1) * (0.70 + 0.038 * gem.slot);
  }
  const bomb = bombGate.diamonds[0];
  bomb.d = bombGate.d - (2.7 + bombGate.hits * 0.32);
  bomb.size = 0.30 + bombGate.hits * 0.035;
  updateVolcanicCrystals(T);
}
function awakenVolcanicEagles(T) {
  const V = T.volcanic, C = T.crossing;
  V.eaglesSpawned = true;
  for (let i = 0; i < VOLCANIC_BRIDGE.eagleCount; i++) {
    T.ents.push({ type: 'bird', kind: 'forestEagle', index: i, lx: (i - 1.5) * 0.37,
      d: C.d + 91 + i * 6, h: 8 + i * 0.44, hw: 0.145, dep: 3.1, hp: 1, max: 1,
      born: T.t, yaw: 0, pitch: 0.06, bank: 0, flash: 0,
      nextDive: T.t + VOLCANIC_EAGLE_DIVE.firstAt + i * VOLCANIC_EAGLE_DIVE.stagger, dive: null });
  }
  sfx('eagleCry');
  events.push({ volcanicEagles: VOLCANIC_BRIDGE.eagleCount, t: T.t });
}
function advanceVolcanicEagles(T, dt) {
  const { lerp, smoothstep } = THREE.MathUtils;
  const { lockAt, strikeAt, finishAt, rest, restStep } = VOLCANIC_EAGLE_DIVE;
  const C = T.crossing, V = T.volcanic;
  V.fallenEagles = V.fallenEagles.filter(eagle => T.t - eagle.deathAt < FOREST_EAGLES.fallTime);
  if (!V.eaglesLeft) return;
  for (const eagle of T.ents) {
    const { index } = eagle, lane = (index - 1.5) * 0.41;
    const orbit = T.t * 0.85 + index * 1.48;
    const altitude = 4.55 + 0.50 * index + 0.59 * Math.sin(orbit * 1.29);
    if (!eagle.dive && T.t >= eagle.nextDive) {
      eagle.dive = { at: T.t, lx: eagle.lx, d: eagle.d, h: eagle.h, targetLx: T.px, targetD: C.d };
      sfx('eagleCry');
    }
    if (eagle.dive) {
      const dive = eagle.dive, age = T.t - dive.at;
      if (age < lockAt) {
        dive.targetLx = T.px;
        dive.targetD = C.d;
      }
      const approach = smoothstep(age, lockAt, strikeAt), recovery = smoothstep(age, strikeAt, finishAt);
      const target = dive.targetLx + (lane < 0 ? -1 : 1) * recovery * 0.30;
      eagle.lx = lerp(dive.lx, target, approach);
      eagle.d = lerp(dive.d, dive.targetD, approach) - recovery * 14;
      eagle.h = lerp(dive.h, 0.94, approach) + 3.8 * recovery + 0.62 * Math.sin(Math.PI * approach);
      eagle.pitch = -0.57 * Math.sin(Math.PI * approach) + recovery * 0.55;
      eagle.bank = Math.sin(orbit) * 0.18;
      if (!dive.checked && age >= strikeAt) {
        dive.checked = true;
        if (volcanicNearPlayer(T, dive.targetLx, dive.targetD, 1.27) && C.lift < 0.65) {
          loseCrossingLife(T, 'Un águila negra alcanzó a la arquera');
        }
      }
      if (age >= finishAt) {
        eagle.dive = null;
        eagle.nextDive = T.t + rest + index * restStep;
      }
      continue;
    }
    const settle = 1 - Math.exp(-dt * 1.37);
    const distance = 29 + index * 6.2 + 6.6 * Math.cos(orbit);
    const side = lane + 0.32 * Math.sin(orbit), depth = C.d + distance;
    const targetYaw = Math.atan2(WX(side - eagle.lx), Math.max(0.3, (eagle.d - depth) * DZ + 4.2));
    eagle.yaw = lerp(eagle.yaw, targetYaw, settle);
    eagle.lx = lerp(eagle.lx, side, settle);
    eagle.d = lerp(eagle.d, depth, settle);
    eagle.h = lerp(eagle.h, altitude, settle);
    eagle.bank = Math.cos(orbit) * 0.33;
    eagle.pitch = lerp(eagle.pitch, 0.08, settle);
  }
}
function volcanicNearPlayer(T, lx, d, radius) {
  return Math.hypot(WX(T.px - lx), (T.crossing.d - d) * DZ) < radius;
}

function spawnVolcanicRiders(T) {
  const raid = T.volcanic.riders, { ranks, lanes } = VOLCANIC_RIDERS;
  const formation = ranks[raid.wave++];
  raid.nextWaveD = null;
  raid.startedAt ??= T.t;
  raid.pairs = lanes.map((x, slot) => {
    const rank = formation.indexOf(slot);
    const hp = raid.wave === 1 ? 3 : 4;
    const d = raid.limit + 59 + rank * 8.6;
    return { slot, rank, lx: x / BWW, d, yaw: VOLCANIC_RIDERS.mountYaw[slot], ready: false,
      walk: 0, motion: 0, deadAt: null, hitAt: -Infinity, hp, max: hp };
  });
  raid.at = T.t + 2.14;
  sfx('elephantTrumpet');
  events.push({ volcanicRiderWave: raid.wave, count: raid.pairs.length, t: T.t });
}

function volcanicRiderSeatHeight(pair) {
  return VOLCANIC_RIDERS.seatHeight + Math.sin(pair.walk * 5.2) * pair.motion * 0.07;
}
const volcanicRiderUp = new THREE.Vector3(0, 1, 0);
function volcanicRiderBowOffset(draw, point) {
  return point.set(0.39, 0.29 + draw * 0.38, 0.35 + draw * 0.07);
}
function volcanicRiderBow(pair, draw, point) {
  volcanicRiderBowOffset(draw, point);
  point.z += VOLCANIC_RIDERS.seatZ;
  point.applyAxisAngle(volcanicRiderUp, pair.yaw);
  point.x += WX(pair.lx);
  point.y += volcanicRiderSeatHeight(pair);
  point.z += WZ(pair.d);
  return point;
}

function volcanicRiderArrow(shot, time, point) {
  const progress = THREE.MathUtils.clamp((time - shot.release) / shot.flight, 0, 1);
  point.lerpVectors(shot.start, shot.end, progress);
  point.y += 1.66 * Math.sin(Math.PI * progress);
  return point;
}

function advanceVolcanicRiders(T, dt) {
  const V = T.volcanic, raid = V.riders;
  const rules = VOLCANIC_RIDERS, total = rules.ranks.length * rules.lanes.length;
  if (raid.limit === null || raid.defeated === total) return;
  if (raid.pairs.every(pair => pair.deadAt !== null)) {
    if (T.t >= raid.at && (raid.nextWaveD === null || T.crossing.d >= raid.nextWaveD - 1e-6)) spawnVolcanicRiders(T);
    return;
  }
  const { clamp, lerp } = THREE.MathUtils;
  const x = WX(T.px), d = T.crossing.d;
  const reach = WX(seaMovementReach(T));
  const center = clamp(x, -reach + 3.45, reach - 3.45);
  const sweep = Math.sin((T.t - raid.startedAt) * 0.88);
  for (const pair of raid.pairs) {
    if (pair.deadAt !== null) continue;
    const front = rules.firstDistance + pair.rank * rules.rankSpacing;
    const oscillation = Math.sin((T.t - raid.startedAt) * 1.32 + pair.rank * 0.8);
    const targetX = clamp(center + rules.lanes[pair.slot] + 1.08 * sweep, -reach, reach);
    const dx = targetX - WX(pair.lx), dz = (pair.d - d) * DZ - front - 0.67 * oscillation;
    const distance = Math.hypot(dx, dz);
    const travel = Math.min(distance, rules.pace * dt);
    if (distance > 1e-5) {
      pair.lx += dx * travel / (distance * BWW);
      pair.d -= dz * travel / (distance * DZ);
    }
    const yaw = Math.atan2(x - WX(pair.lx) + 1.1 * dx, Math.max(4.1, (pair.d - d) * DZ));
    pair.yaw = lerp(pair.yaw, clamp(yaw, -0.81, 0.81), Math.min(1, dt * 4.2));
    pair.motion = lerp(pair.motion, Math.min(1, travel / (dt * 1.6)), Math.min(1, dt * 9));
    pair.walk += travel / rules.pace;
    pair.ready ||= (pair.d - d) * DZ <= front + 3.5;
  }
  if (raid.shots.length) {
    updateVolcanicRiderVolley(T, raid, rules);
    return;
  }
  if (T.t < Math.max(raid.at, V.graceUntil)) return;
  const living = raid.pairs.filter(pair => pair.deadAt === null);
  if (!living.every(pair => pair.ready)) return;
  const spread = (living.length - 1) * rules.targetSpacing / 2;
  const volleyCenter = clamp(x, -reach + spread, reach - spread);
  raid.shots = living.map((pair, i) => {
    const x = volleyCenter - spread + i * rules.targetSpacing;
    const at = T.t + pair.rank * rules.stagger;
    return { pair, lx: x / BWW, d, at, release: at + rules.draw, start: null, flight: null,
      end: new THREE.Vector3(x, 0.23, WZ(d)) };
  });
}

function updateVolcanicRiderVolley(T, raid, rules) {
  for (const shot of raid.shots) {
    if (!shot.start && T.t >= shot.release) {
      shot.start = volcanicRiderBow(shot.pair, 1, new THREE.Vector3());
      shot.flight = THREE.MathUtils.clamp(shot.start.distanceTo(shot.end) / rules.arrowSpeed, 0.47, 0.91);
      bowSound(1);
      events.push({ volcanicRiderArrow: shot.pair.slot, wave: raid.wave, lx: shot.lx, d: shot.d, t: T.t });
    }
    if (!shot.start || T.t < shot.release + shot.flight) continue;
    shot.landed = true;
    T.volcanic.impacts.push({ kind: 'fire', lx: shot.lx, d: shot.d, h: 0.18, at: T.t, size: 1.5 });
    if (soundAllowed('riderArrowImpact', 0.13)) {
      playCombat('splinter', 0.36);
      playCombat('wing', 0.22, 0.025);
    }
    if (T.crossing.lift < 0.60 && volcanicNearPlayer(T, shot.lx, shot.d, rules.impactRadius)) {
      loseCrossingLife(T, 'Una flecha de fuego alcanzó a la arquera');
      raid.shots.length = 0;
      return;
    }
  }
  raid.shots = raid.shots.filter(shot => !shot.landed);
  if (!raid.shots.length) raid.at = T.t + rules.recovery;
}

function launchVolcanicMeteor(T, scenic) {
  const V = T.volcanic, i = V.meteorCount++, peak = VOLCANIC_BRIDGE.peaks[i % 2];
  const lane = FOREST_BRIDGE_LANE - 0.19, direct = i % 3 === 0;
  const d = scenic ? 235 + rng() * 170 : T.crossing.d + (direct ? 1 + rng() * 6 : 10 + rng() * 22);
  const lx = scenic ? Math.sign(peak.x) * lane * (0.32 + rng() * 0.66)
    : THREE.MathUtils.clamp(T.px + (rng() - 0.5) * (direct ? 0.10 : 1.0), -lane, lane);
  T.meteors.push({ lx, d, age: 0, scenic, origin: scenic ? peak.x / BWW : lx + Math.sign(peak.x) * (1.4 + rng() * 2.2),
    fromD: scenic ? peak.d : d + 134 + rng() * 57, fromY: scenic ? peak.height - 8.5 : 23 + rng() * 13,
    flight: scenic ? 2.9 : 1.75 + rng() * 0.43, variant: i % slamCrackMaterials.length });
}
function addVolcanicFissure(T, shot) {
  const { fissures } = T.volcanic, x = WX(shot.lx), z = WZ(shot.d);
  const prior = fissures.findIndex(crack => Math.hypot(crack.x - x, crack.z - z) < 0.78);
  if (prior >= 0) fissures.splice(prior, 1);
  else if (fissures.length >= VOLCANIC_METEORS.maxFissures) fissures.shift();
  fissures.push({ x, z, lx: shot.lx, d: shot.d, at: T.t, size: 3.8, variant: shot.variant,
    angle: Math.sin((shot.d + shot.lx) * 0.71) * Math.PI });
}
function advanceVolcanicMeteors(T, dt) {
  const V = T.volcanic, C = T.crossing;
  if (V.eruptedAt === null || V.gates[0].openedAt !== null || T.end) return;
  const scenic = V.cinematicAt !== null;
  if (T.t >= V.nextMeteor && T.meteors.length < meteorBodies.length) {
    launchVolcanicMeteor(T, scenic);
    V.nextMeteor = T.t + (scenic ? 0.78 : 0.94 + rng() * 0.26);
  }
  const { impactRadius, fissureRadius, heatDelay, heatTime } = VOLCANIC_METEORS;
  const vulnerable = !C.death && !scenic && T.t >= V.graceUntil;
  let impactSound = false;
  T.meteors = T.meteors.filter(shot => {
    shot.age += dt;
    if (shot.age < shot.flight) {
      if (levelFourVolcanicArt && !shot.warned && !shot.scenic && shot.age >= shot.flight * 0.41) {
        shot.warned = true;
        if (volcanicNearPlayer(T, shot.lx, shot.d, 11) && soundAllowed('volcanicMeteorWarning', 0.37)) {
          playCombat('wing', 0.37, 0, 'wing', 0.82);
        }
      }
      return true;
    }
    addVolcanicFissure(T, shot);
    V.impacts.push({ kind: 'fire', meteor: true, lx: shot.lx, d: shot.d, h: shot.scenic ? 0.6 : 0.38, at: T.t,
      size: shot.scenic ? 2.7 : 1.55 });
    if (!shot.scenic) {
      const [x, y] = sp(shot.lx, shot.d, 0.20);
      burst(x, y, 14, '#ff9836', 168, 0.47, 2.7);
      if (!impactSound && volcanicNearPlayer(T, shot.lx, shot.d, 17)) {
        sfx('meteorImpact');
        impactSound = true;
      }
      if (vulnerable && volcanicNearPlayer(T, shot.lx, shot.d, impactRadius)) {
        loseCrossingLife(T, 'Una roca volcánica alcanzó a la arquera');
      }
    }
    return false;
  });
  if (vulnerable && !C.death && C.lift < 0.25 && V.fissures.some(crack =>
      T.t - crack.at >= heatDelay && T.t - crack.at < heatTime &&
      volcanicNearPlayer(T, crack.lx, crack.d, fissureRadius))) {
    loseCrossingLife(T, 'La arquera pisó una grieta ardiente');
  }
}
function visibleVolcanicFissures(T) {
  const depth = T.crossing.d;
  const reach = T.volcanic.cinematicAt === null ? 175 : 325;
  const priority = crack => Math.abs(crack.d - depth) -
    (T.t - crack.at < VOLCANIC_METEORS.heatTime ? 24 : 0);
  return T.volcanic.fissures.filter(crack => crack.d >= depth - 26 && crack.d <= depth + reach)
    .sort((a, b) => priority(a) - priority(b));
}
function finishVolcanicEruption(T) {
  rememberCinematic('volcanic-eruption');
  T.volcanic.cinematicAt = null;
  down.clear();
  events.push({ volcanicEruption: 'end', t: T.t });
}
function advanceVolcanicBridge(T, dt, previousD) {
  const C = T.crossing, V = T.volcanic, route = VOLCANIC_BRIDGE;
  V.impacts = V.impacts.filter(impact => T.t - impact.at < 1.20);
  if (V.riders.fallen.length) V.riders.fallen = V.riders.fallen.filter(pair => T.t - pair.deadAt < volcanicRiderFallEnd());
  if (V.cinematicAt !== null) {
    const age = T.t - V.cinematicAt;
    advanceVolcanicMeteors(T, dt);
    if (age >= route.revealTime) finishVolcanicEruption(T);
    return;
  }
  if (!V.eaglesSpawned) {
    if (C.d > previousD + 0.001) V.walked += dt;
    if (V.walked >= route.eagleDelay - 1e-6) awakenVolcanicEagles(T);
  }
  advanceVolcanicEagles(T, dt);
  if (C.death) return;
  advanceVolcanicRiders(T, dt);
  if (C.death) return;
  if (V.eruptedAt === null && C.d >= route.eruption) {
    V.cinematicAt = V.eruptedAt = T.t;
    V.nextMeteor = T.t + 0.93;
    volcanicCheckpoint(T, route.eruption + 1);
    T.arrows.length = 0;
    cancelCrossingInput(); down.clear();
    shake(5.2, 0.93); sfx('divineThunder');
    events.push({ volcanicEruption: 'start', t: T.t });
    return;
  }
  advanceVolcanicMeteors(T, dt);
  if (C.death) return;
  if (V.eruptedAt !== null && C.d >= route.meteorCheckpoint && C.safeD < route.meteorCheckpoint) {
    volcanicCheckpoint(T, route.meteorCheckpoint);
  }
  for (const gate of V.gates) {
    if (gate.openedAt !== null && C.d > gate.d + 5 && C.safeD < gate.d) volcanicCheckpoint(T, gate.d + 5);
  }
  if (V.mage.deadAt !== null) {
    advanceSeaFinale(T, dt);
    return;
  }
  if (V.mage.startedAt === null && C.d >= route.duel) startVolcanicDuel(T);
  advanceVolcanicMage(T, dt);
  if (V.mage.startedAt !== null && !C.death && !T.end) advanceVolcanicGuardWave(T, dt);
}

function raiseVolcanicShield(T) {
  const M = T.volcanic.mage, { crystalLayouts, shieldCycle } = VOLCANIC_MAGE;
  const { clamp } = THREE.MathUtils;
  if (M.binding && M.hp < M.binding.startHp) M.shieldStep = (M.shieldStep + 1) % shieldCycle.length;
  const mode = shieldCycle[M.shieldStep];
  const x = clamp(WX(M.lx), -1.25, 1.25);
  const d = clamp(M.d, VOLCANIC_MAGE.stand, VOLCANIC_MAGE.stand + 10);
  M.binding = null;
  M.crystals = crystalLayouts[0].map(([offset, h, forward], slot) => {
    const lx = (x + offset) / BWW, depth = d + forward / DZ;
    return { lx, h, d: depth, baseLx: lx, baseH: h, baseD: depth, mode, slot,
      born: T.t, phase: slot * 0.76, hitAt: null };
  });
  updateVolcanicCrystals(T);
  M.nextCast = T.t + 0.8;
  events.push({ volcanicMageShield: ++M.crystalRound, mode, t: T.t });
}

function volcanicCrystalAge(gem, time) {
  return Math.max(0, time - gem.born) + gem.phase;
}

function volcanicCrystalLit(gem, time) {
  const { crystalCycle, crystalLitTime } = VOLCANIC_MAGE;
  return gem.hitAt === null && (gem.mode !== 'blink' || volcanicCrystalAge(gem, time) % crystalCycle < crystalLitTime);
}

function updateVolcanicCrystals(T) {
  const { crystalLayouts, crystalCycle } = VOLCANIC_MAGE;
  for (const gem of T.volcanic.mage.crystals) {
    if (gem.hitAt !== null) continue;
    const age = volcanicCrystalAge(gem, T.t);
    if (gem.mode === 'moving') {
      const inward = gem.slot === 2 ? 0 : gem.slot === 0 ? 0.54 : -0.54;
      gem.lx = gem.baseLx + (inward + Math.sin(age * 1.53) * 1.10) / BWW;
      gem.h = gem.baseH + Math.sin(age * 1.93) * 0.48;
    } else if (gem.mode === 'blink') {
      const cycle = Math.floor(age / crystalCycle);
      const [baseX, baseH, baseD] = crystalLayouts[0][gem.slot];
      const [x, h, d] = crystalLayouts[(cycle + 1) % crystalLayouts.length][gem.slot];
      gem.lx = gem.baseLx + (x - baseX) / BWW;
      gem.h = gem.baseH + h - baseH;
      gem.d = gem.baseD + (d - baseD) / DZ;
    }
  }
}

function bindVolcanicMage(T) {
  const V = T.volcanic, M = V.mage;
  M.binding = { at: T.t, until: T.t + VOLCANIC_MAGE.bindingTime, nextShockAt: T.t, startHp: M.hp };
  M.cast = M.gait = null;
  V.hazards.length = 0;
  V.impacts.push({ kind: 'blue', lx: M.lx, d: M.d, h: 1.25, at: T.t, size: 2.15 });
  sfx('runeGate'); shake(3.1, 0.31);
  events.push({ volcanicMageBound: true, t: T.t });
}

function volcanicShockPulse(T) {
  const binding = T.volcanic.mage.binding;
  if (!binding) return 0;
  const age = (T.t - binding.at) % VOLCANIC_MAGE.shockInterval;
  return 1 - THREE.MathUtils.smoothstep(age, 0.08, 0.39);
}

function startVolcanicDuel(T) {
  const { crossing: C, volcanic: V } = T;
  V.mage.startedAt = T.t;
  raiseVolcanicShield(T);
  V.mage.nextCast = T.t + 0.65;
  V.nextGuardWave = T.t + 0.50;
  volcanicCheckpoint(T, VOLCANIC_BRIDGE.duel);
  const { clamp } = THREE.MathUtils;
  for (const [i, offset] of [-0.49, 0.49, -0.78, 0.78].entries()) {
    addFriendlyHyena(T, clamp(T.px + offset, -1.14, 1.14), C.d - 15 - i % 2 * 5, T.t + i * 0.18, true);
  }
  sfx('hyenaSnarl');
  events.push({ volcanicMage: 'start', t: T.t });
}
const VOLCANIC_GUARD_CAP = 4;
function hitVolcanicDuelArcher(T, kind, reason) {
  const { crossing: C, volcanic: V } = T;
  if (C.death || T.end || T.t < V.graceUntil) return;
  const duel = V.duel;
  duel.beforeHit = duel.health;
  duel.health = Math.max(0, duel.health - VOLCANIC_DUEL.damage[kind]);
  duel.hitAt = T.t;
  V.graceUntil = T.t + VOLCANIC_DUEL.recovery;
  events.push({ volcanicDuelHit: kind, health: duel.health, t: T.t });
  if (duel.health === 0) loseCrossingLife(T, reason);
  else {
    playCombat('armour', 0.30, 0, 'armour', 0.77);
    shake(2.5, 0.17);
  }
}
function advanceVolcanicGuardWave(T, dt) {
  const { clamp } = THREE.MathUtils;
  const { crossing: C, volcanic: V } = T;
  if (T.t >= V.nextGuardWave) {
    const alive = T.ents.filter(e => e.duelGuard && !e.dead).length;
    const count = Math.min(V.guardWave % 3 === 2 ? 3 : 2, VOLCANIC_GUARD_CAP - alive);
    if (count > 0) {
      for (let i = 0; i < count; i++) {
        const side = (V.guardWave + i) % 2 ? 1 : -1;
        const guard = spawnOrc('grunt', side * (0.61 + rng() * 0.40));
        Object.assign(guard, { duelGuard: true, woodland: true, d: Math.max(C.d + 62, V.mage.d + 17) + i * 8,
          hp: 10, max: 10, speed: 2.6 + rng() * 0.51, forestTravel: 0, swing: null, nextSwing: T.t + 1 });
      }
      events.push({ volcanicGuards: count, t: T.t });
      V.guardWave++;
      V.nextGuardWave = T.t + 6.8 + rng() * 1.4;
    } else V.nextGuardWave = T.t + 1.4;
  }

  for (const orc of T.ents) {
    if (!orc.duelGuard || orc.dead) continue;
    orc.flash = Math.max(0, orc.flash - dt);
    if (orc.swing) {
      const age = T.t - orc.swing.at;
      orc.hitCd = Math.max(0, tune.orcHitEvery * 0.51 - age);
      if (!orc.swing.checked && age >= 0.47) {
        orc.swing.checked = true;
        if (orc.swing.player && C.lift < 0.63 && T.t >= V.graceUntil && volcanicNearPlayer(T, orc.lx, orc.d, 1.44)) {
          hitVolcanicDuelArcher(T, 'guard', 'Un orco del bosque alcanzó a la arquera');
        }
      }
      if (age >= 0.80) { orc.swing = null; orc.atk = false; }
      continue;
    }
    const defender = T.allies.find(a => a.readyAt <= T.t && a.target === orc &&
      Math.hypot(WX(orc.lx - a.lx), (orc.d - a.d) * DZ) < 1.83);
    const dx = WX((defender?.lx ?? T.px) - orc.lx), dz = WZ(defender?.d ?? C.d) - WZ(orc.d);
    const distance = Math.hypot(dx, dz), reach = defender ? 1.65 : 1.26;
    if (distance > 0.01) {
      const heading = Math.atan2(dx, dz), turn = heading - (orc.yaw ?? 0);
      orc.yaw = (orc.yaw ?? 0) + clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -dt * 6, dt * 6);
    }
    if (distance <= reach) {
      if (T.t >= orc.nextSwing) {
        orc.swing = { at: T.t, player: !defender, checked: false };
        orc.atk = true; orc.hitCd = tune.orcHitEvery * 0.51;
        orc.nextSwing = T.t + 1.17;
      }
    } else {
      const step = Math.min(orc.speed * dt, distance - reach * 0.86);
      orc.lx += dx * step / (distance * BWW);
      orc.d -= dz * step / (distance * DZ);
      orc.forestTravel += step;
    }
  }
  if (!C.death) for (const ally of T.allies) advanceFriendlyHyena(T, ally, dt, C.d - 32);
  T.ents = T.ents.filter(e => !e.dead);
}

function prepareVolcanicSpell(T, cast) {
  const M = T.volcanic.mage, { clamp } = THREE.MathUtils;
  const releases = VOLCANIC_MAGE.spells[cast.kind].releases;
  const hazard = (volley, properties, offset = 0) => ({
    kind: cast.kind, at: cast.at + releases[volley] + offset, ...properties,
  });
  if (cast.kind === 'orb') {
    return [0, -0.087, 0.087].map((offset, volley) => hazard(volley, {
      time: Math.max(0.52, (M.d - cast.d) * DZ / 13),
      fromLx: M.lx, fromD: M.d - 3, fromY: 1.80,
      lx: cast.lx + offset, d: cast.d - 6, y: 0.92, radius: 0.80,
    }));
  }
  if (cast.kind === 'sky') {
    const spread = [0, -0.17, 0.18, -0.31, 0.33, -0.43, 0.45, -0.54, 0.57, -0.67, 0.69];
    return spread.map((offset, i) => {
      const lx = clamp(cast.lx + offset, -1.22, 1.22);
      const d = cast.d + (i % 3 - 1) * 6 + Math.floor(i / 5) * 3;
      return hazard(0, {
        time: 1.26, fromLx: lx + (i % 2 ? -0.82 : 0.86),
        fromD: d + 105 + i * 2.7, fromY: 20 + i * 0.9, lx, d, y: 0.10, radius: 0.74,
      }, i * 0.052);
    });
  }
  if (cast.kind === 'lightning') {
    return [hazard(0, { time: 0.93, lx: cast.lx, d: cast.d, radius: 1.31 }),
      hazard(1, { time: 0.93, lx: clamp(cast.lx + (cast.lx > 0 ? -0.23 : 0.23), -1.1, 1.1), d: cast.d + 3, radius: 1.31 })];
  }
  if (cast.kind === 'wave') {
    return [hazard(0, { time: 1.52, fromLx: M.lx, fromD: M.d - 4, fromY: 0.15,
      lx: clamp(cast.lx, -0.91, 0.91), d: Math.max(VOLCANIC_BRIDGE.duel - 25, cast.d - 17), y: 0.15, radius: 0.60 })];
  }
  return [-1, 1].map(side => hazard(0, { time: 1.50,
    fromLx: side * 1.05, fromD: cast.d + 18, fromY: 0.92, lx: -side * 1.14, d: cast.d - 17,
    y: 0.78, radius: 0.77,
  }, side > 0 ? 0.22 : 0));
}

function positionVolcanicOrb(T, orb, volley) {
  const M = T.volcanic.mage;
  const launch = volcanicArt?.mage.rig?.orbRelease[volley];
  const x = launch ? launch.x * Math.cos(M.yaw) + launch.z * Math.sin(M.yaw) : -0.45;
  const z = launch ? launch.z * Math.cos(M.yaw) - launch.x * Math.sin(M.yaw) : 0.90;
  orb.fromLx = M.lx + x / BWW;
  orb.fromD = M.d - z / DZ;
  orb.fromY = launch?.y ?? 1.80;
}

function cueVolcanicSpell(T, cast, volley) {
  if (cast.kind === 'orb') {
    const orb = cast.hazards[volley];
    T.volcanic.impacts.push({ kind: 'blue', lx: orb.fromLx, d: orb.fromD, h: orb.fromY, at: T.t, size: 0.68 });
    playCombat('wing', 0.43, 0, 'runeCloth', 1.18);
    tone(310 + volley * 76, 0.30, 'sine', 0.12, 0.71);
  } else if (cast.kind === 'sky') {
    playCombat('wing', 0.57, 0.03, 'runeCloth', 1.02);
  } else if (cast.kind === 'lightning') {
    tone(155 + volley * 45, 0.76, 'sine', 0.16, 1.68);
  } else if (cast.kind === 'wave') {
    playCombat('runeCloth', 0.72, 0.01, 'wing', 0.78);
  } else {
    playCombat('wing', 0.63, 0.03, 'runeCloth', 0.83);
  }
}
function volcanicSpellPoint(hazard, p, out) {
  const { lerp } = THREE.MathUtils;
  return out.set(WX(lerp(hazard.fromLx, hazard.lx, p)), lerp(hazard.fromY, hazard.y, p),
    WZ(lerp(hazard.fromD, hazard.d, p)));
}
function advanceVolcanicMage(T, dt) {
  const { crossing: C, volcanic: V } = T, M = V.mage, gate = V.gates[1];
  if (gate.openedAt === null || M.deadAt !== null) return;
  const { clamp, lerp } = THREE.MathUtils;
  const age = M.startedAt === null ? 0 : T.t - M.startedAt;
  const active = M.startedAt !== null;
  const reacting = T.t - M.flashAt < VOLCANIC_MAGE.hitTime;
  M.gait = null;
  if (M.binding) {
    if (T.t < M.binding.until) {
      if (T.t >= M.binding.nextShockAt) {
        M.binding.nextShockAt += VOLCANIC_MAGE.shockInterval;
        tone(165, 0.16, 'triangle', 0.14, 1.3);
        tone(385, 0.10, 'sawtooth', 0.05, 0.52);
      }
      return;
    }
    raiseVolcanicShield(T);
  }
  if (T.t - gate.openedAt > 0.62) {
    const targetLx = active ? 0.63 * Math.sin(age * 0.61) : 0;
    const targetD = active ? clamp(C.d + 29 + 8 * Math.sin(age * 0.40), 273, 304) : VOLCANIC_MAGE.stand;
    const dx = WX(targetLx - M.lx), dd = (targetD - M.d) * DZ;
    const distance = Math.hypot(dx, dd), pace = reacting ? 0.72 : M.cast ? 1.43 : active ? 2.37 : 1.56;
    const lap = Math.min(distance, pace * dt);
    if (lap > 0.001) {
      M.lx += dx * lap / (distance * BWW);
      M.d += dd * lap / (distance * DZ);
      const localX = Math.cos(M.yaw) * dx + Math.sin(M.yaw) * dd;
      const localZ = Math.sin(M.yaw) * dx - Math.cos(M.yaw) * dd;
      const sideways = Math.abs(localX) > Math.abs(localZ) * 0.94;
      M.gait = sideways ? localX < 0 ? 'strafeLeft' : 'strafeRight' : localZ > 0 ? 'walk' : 'retreat';
      M.stride += lap / (sideways ? 2.05 : localZ > 0 ? 2.80 : 2.18);
    }
  }
  const yaw = Math.atan2(WX(T.px - M.lx), Math.max(1.2, (M.d - C.d) * DZ));
  M.yaw = lerp(M.yaw, clamp(yaw, -0.93, 0.93), 1 - Math.exp(-dt * 6.2));
  if (!active) return;
  if (!M.cast && T.t >= M.nextCast && !reacting) {
    const order = VOLCANIC_MAGE.order, kind = order[M.spell++ % order.length];
    M.cast = { kind, at: T.t, fired: 0, lx: T.px, d: C.d };
    M.cast.hazards = prepareVolcanicSpell(T, M.cast);
    V.hazards.push(...M.cast.hazards);
    events.push({ volcanicSpell: kind, t: T.t });
  }
  const cast = M.cast;
  if (cast) {
    const elapsed = T.t - cast.at, timing = VOLCANIC_MAGE.spells[cast.kind];
    if (cast.kind === 'orb') {
      for (let volley = cast.fired; volley < cast.hazards.length; volley++) positionVolcanicOrb(T, cast.hazards[volley], volley);
    }
    if (cast.fired < timing.releases.length && elapsed >= timing.releases[cast.fired]) {
      cueVolcanicSpell(T, cast, cast.fired++);
    }
    if (elapsed >= timing.time) {
      M.cast = null; M.nextCast = T.t + (M.hp <= M.max * 0.45 ? 0.58 : 0.83);
    }
  }
  advanceVolcanicSpells(T);
}

function advanceVolcanicSpells(T) {
  const { crossing: C, volcanic: V } = T;
  for (const hazard of V.hazards) {
    const age = T.t - hazard.at;
    if (age < 0 || hazard.checked) continue;
    const canHit = !C.death && T.t >= V.graceUntil;
    const kind = hazard.kind;
    if (kind === 'orb' || kind === 'wave' || kind === 'blade') {
      const p = Math.min(1, age / hazard.time), { lerp } = THREE.MathUtils;
      const lx = lerp(hazard.fromLx, hazard.lx, p);
      const d = lerp(hazard.fromD, hazard.d, p);
      const h = lerp(hazard.fromY, hazard.y, p);
      const waveX = WX(T.px - lx) / volcanicWaveHalfWidth(p);
      const waveHit = Math.abs(waveX) < 1 && C.lift < 0.47 &&
        Math.abs((C.d - d) * DZ + waveX * waveX * 0.90) < hazard.radius;
      if (canHit && (kind === 'wave' ? waveHit
        : Math.abs(h - (C.lift + 0.83)) < 0.71 && volcanicNearPlayer(T, lx, d, hazard.radius))) {
        hazard.checked = true;
        V.impacts.push({ kind: 'blue', lx: T.px, d: C.d, h, at: T.t, size: 1.68 });
        hitVolcanicDuelArcher(T, kind, kind === 'wave' ? 'La onda de tormenta alcanzó a la arquera' : kind === 'blade'
          ? 'Una cuchilla de tormenta alcanzó a la arquera' : 'La magia azul alcanzó a la arquera');
      }
    } else if (age >= hazard.time) {
      hazard.checked = true;
      const lightning = kind === 'lightning';
      V.impacts.push({ kind: lightning ? 'bolt' : 'blue', lx: hazard.lx, d: hazard.d,
        h: 0.12, at: T.t, size: lightning ? 2.2 : 0.92 });
      if (lightning) {
        if (soundAllowed('mageThunder', 0.34)) sfx('divineThunder');
        shake(3.25, 0.25);
      }
      if (canHit && volcanicNearPlayer(T, hazard.lx, hazard.d, hazard.radius)) {
        hitVolcanicDuelArcher(T, kind, lightning ? 'El rayo del mago alcanzó a la arquera' : 'Una flecha azul alcanzó a la arquera');
      }
    }
  }
  V.hazards = V.hazards.filter(hazard => !hazard.checked && T.t - hazard.at <= hazard.time);
}
function volcanicWaveHalfWidth(progress) {
  return 2.25 + progress * 1.32;
}
const volcanicBox = new THREE.Box3(), volcanicHit = new THREE.Vector3();
const volcanicCrystalBounds = new THREE.Sphere();
const volcanicShotRay = new THREE.Ray(), volcanicShotDelta = new THREE.Vector3();
const volcanicMountRay = new THREE.Ray(), volcanicMountCenter = new THREE.Vector3(), volcanicMountHit = new THREE.Vector3();
function traceVolcanicShot(T, ray, range, aiming = false) {
  const V = T.volcanic, { origin, direction } = ray;
  let distance = range, surface = 'air', target = null;
  if (direction.y < 0) {
    const onDeck = seaOnDeck(T);
    const floorY = onDeck ? seaDeckFloor(T, T.crossing.d) : 0;
    const floor = (floorY - origin.y) / direction.y;
    const x = origin.x + floor * direction.x, d = -(origin.z + floor * direction.z) / DZ;
    const onGround = onDeck ? Math.abs(x) < SEA_BOARD.deckHalf && d >= seaBoardDepth() && d <= seaFrontDepth()
      : Math.abs(x) < FOREST_BRIDGE_WIDTH * 0.50 && d <= FOREST_BRIDGE_END;
    if (floor > 0 && floor < distance && onGround) { distance = floor; surface = 'stone'; }
  }
  const gate = V.gates.find(gate => gate.openedAt === null);
  if (gate && direction.z !== 0) {
    const front = (WZ(gate.d) + 0.30 - origin.z) / direction.z;
    if (front >= 0 && front < distance && Math.abs(origin.x + front * direction.x) < FOREST_BRIDGE_WIDTH * 0.50 &&
        origin.y + front * direction.y >= 0 && origin.y + front * direction.y < 5.2) {
      distance = front; surface = 'gate';
    }
    for (const gem of gate.diamonds) {
      if (gem.hitAt !== null) continue;
      const depth = (WZ(gem.d) - origin.z) / direction.z;
      if (depth < 0 || depth > distance + 1e-5) continue;
      const dx = Math.abs(origin.x + direction.x * depth - WX(gem.lx)), dy = Math.abs(origin.y + direction.y * depth - gem.h);
      if (dx + dy * 0.78 > gem.size * 1.19) continue;
      distance = depth; surface = 'diamond'; target = { gate, gem };
    }
  }
  for (const gem of V.mage.crystals) {
    if (!volcanicCrystalLit(gem, T.t)) continue;
    const center = volcanicCrystalBounds.center.set(WX(gem.lx), gem.h, WZ(gem.d));
    volcanicCrystalBounds.radius = VOLCANIC_MAGE.crystalRadius;
    const hit = ray.intersectSphere(volcanicCrystalBounds, volcanicHit);
    if (!hit) continue;
    const depth = origin.distanceTo(hit);
    if (depth > distance) continue;
    distance = aiming ? Math.min(distance, origin.distanceTo(ray.closestPointToPoint(center, volcanicHit))) : depth;
    surface = 'mageCrystal'; target = gem;
  }
  for (const entity of [...T.ents, V.mage]) {
    const bird = entity.kind === 'forestEagle';
    const mage = entity === V.mage;
    if (mage ? entity.startedAt === null || entity.deadAt !== null : entity.dead) continue;
    volcanicBox.min.set(WX(entity.lx - entity.hw), bird ? entity.h - FOREST_EAGLES.halfHeight : 0.12, WZ(entity.d + entity.dep));
    volcanicBox.max.set(WX(entity.lx + entity.hw), bird ? entity.h + FOREST_EAGLES.halfHeight : mage ? 3.14 : 2.12, WZ(entity.d - entity.dep));
    const hit = ray.intersectBox(volcanicBox, volcanicHit);
    if (!hit) continue;
    let depth = origin.distanceTo(hit);
    if (depth > distance + 1e-5) continue;
    if (aiming && Math.abs(direction.z) > 1e-6) {
      const center = (WZ(entity.d) - origin.z) / direction.z;
      depth = Math.min(distance, Math.max(depth, center));
    }
    distance = depth; surface = bird ? 'eagle' : mage ? 'mage' : 'orc'; target = entity;
  }
  let riderAim = null;
  const mountScale = VOLCANIC_RIDERS.mountScale;
  for (const pair of V.riders.pairs) {
    if (pair.deadAt !== null) continue;
    const x = WX(pair.lx), z = WZ(pair.d), saddle = volcanicRiderSeatHeight(pair);
    volcanicMountCenter.set(x, 0, z);
    volcanicMountRay.origin.copy(origin).sub(volcanicMountCenter).applyAxisAngle(volcanicRiderUp, -pair.yaw);
    volcanicMountRay.direction.copy(direction).applyAxisAngle(volcanicRiderUp, -pair.yaw);
    for (const [width, bottom, top, back, front] of [
      [1.08 * mountScale, 0.10, 4.12 * mountScale, -2.22 * mountScale, 2.25 * mountScale],
      [1.62 * mountScale, 2.35 * mountScale, 4.12 * mountScale, 0.97 * mountScale, 2.16 * mountScale],
      [0.59, saddle - 0.28, saddle + 0.93, VOLCANIC_RIDERS.seatZ - 0.29, VOLCANIC_RIDERS.seatZ + 0.53],
    ]) {
      volcanicBox.min.set(-width, bottom, back);
      volcanicBox.max.set(width, top, front);
      const hit = volcanicMountRay.intersectBox(volcanicBox, volcanicMountHit);
      if (!hit) continue;
      const depth = volcanicMountRay.origin.distanceTo(hit);
      if (depth > distance) continue;
      distance = depth; surface = 'rider'; target = pair;
      volcanicHit.copy(hit).applyAxisAngle(volcanicRiderUp, pair.yaw).add(volcanicMountCenter);
      // The archer fires from below the camera. Aim just inside the surface so the arrow reaches the target.
      if (aiming) {
        riderAim ??= new THREE.Vector3();
        riderAim.copy(hit).clamp(volcanicBox.min.addScalar(0.08), volcanicBox.max.addScalar(-0.08))
          .applyAxisAngle(volcanicRiderUp, pair.yaw).add(volcanicMountCenter);
      }
    }
  }
  for (const entity of seaShotTargets(T)) {
    seaShotBounds(T, entity, volcanicBox);
    const hit = ray.intersectBox(volcanicBox, volcanicHit);
    if (!hit) continue;
    const depth = origin.distanceTo(hit);
    if (depth > distance + 1e-5) continue;
    distance = depth; surface = entity.type; target = entity;
  }
  if (surface === 'rider' && riderAim) volcanicHit.copy(riderAim);
  else ray.at(distance, volcanicHit);
  return { lx: volcanicHit.x / BWW, d: -volcanicHit.z / DZ, h: volcanicHit.y, surface, target };
}
function volcanicAimPoint(T, ray) {
  return traceVolcanicShot(T, ray, 58, true);
}
function volcanicAimCue(T, hit) {
  const M = T.volcanic.mage;
  if (hit.surface === 'mageCrystal' || hit.surface === 'mage') {
    const ready = hit.surface === 'mageCrystal' ? volcanicCrystalLit(hit.target, T.t)
      : M.binding !== null && T.t < M.binding.until;
    return { color: ready ? '#9df0ff' : '#ded3c7', blocked: !ready };
  }
  if (['eagle', 'diamond', 'orc', 'rider'].includes(hit.surface)) return { color: '#aaf4dd', blocked: false };
  return null;
}
function damageVolcanicTarget(T, hit, arrow) {
  const V = T.volcanic;
  const [x, y] = sp(hit.lx, hit.d, hit.h);
  if (hit.surface === 'eagle') {
    const eagle = hit.target;
    eagle.dead = true; eagle.deathAt = T.t;
    T.kills++; awardScore(210);
    V.fallenEagles.push(eagle);
    V.eaglesLeft--;
    T.ents = T.ents.filter(e => !e.dead);
    if (!V.eaglesLeft) {
      volcanicCheckpoint(T, T.crossing.d);
      V.riders.limit = Math.min(VOLCANIC_BRIDGE.eagleGate + 6, T.crossing.d + 18);
      V.riders.at = T.t + VOLCANIC_RIDERS.pause;
    }
    sfx('eagle'); burst(x, y, 12, '#847087', 150, 0.50, 2.4, 'shard');
    events.push({ volcanicEagleKilled: eagle.index, remaining: V.eaglesLeft, t: T.t });
  } else if (hit.surface === 'diamond') {
    const { gate, gem } = hit.target, bomb = gate.need === 5;
    if (!bomb) gem.hitAt = T.t;
    gate.hitAt = T.t;
    sfx('rubyCrack'); burst(x, y, 12, '#ff897a', 157, 0.55, 2.5, 'shard');
    gate.hits++;
    events.push({ volcanicGateHit: gate.d, hits: gate.hits, t: T.t });
    if (gate.hits === gate.need) {
      gate.openedAt = T.t;
      if (gate === V.gates[0]) {
        T.meteors.length = 0;
        V.fissures.length = 0;
        V.impacts = V.impacts.filter(impact => !impact.meteor);
        V.nextMeteor = Infinity;
      }
      V.impacts.push({ kind: 'fire', lx: hit.lx, d: hit.d, h: hit.h, at: T.t, size: bomb ? 5.7 : 2.8 });
      sfx(bomb ? 'shieldBurst' : 'runeGate'); shake(bomb ? 9 : 3.1, 0.47);
      if (bomb) burst(x, y, 39, '#ffb23e', 305, 0.85, 4.0);
      awardScore(bomb ? 430 : 320);
      events.push({ volcanicGateOpened: gate.d, t: T.t });
    }
  } else if (hit.surface === 'rider') {
    const pair = hit.target, raid = V.riders;
    if (pair.deadAt !== null) return;
    pair.hitAt = T.t;
    playCombat('armour', 0.33);
    burst(x, y, 6, '#ffd49e', 110, 0.28, 1.9, 'shard');
    if (--pair.hp === 0) {
      pair.deadAt = T.t;
      pair.fall = startEnemyFall({ kind: 'elephant', lx: pair.lx, d: pair.d, yaw: pair.yaw }, VOLCANIC_RIDERS.mountScale);
      raid.fallen.push(pair);
      T.kills++; awardScore(320);
      raid.defeated++;
      if (raid.pairs.every(other => other.deadAt !== null)) {
        raid.shots.length = 0;
        if (raid.wave < VOLCANIC_RIDERS.ranks.length) {
          raid.nextWaveD = T.crossing.d + VOLCANIC_RIDERS.advanceBetweenWaves / DZ;
          raid.limit = Math.max(raid.limit, raid.nextWaveD);
          raid.at = T.t;
        }
      } else {
        const queued = raid.shots.length;
        raid.shots = raid.shots.filter(shot => shot.pair !== pair || shot.start);
        if (queued && !raid.shots.length) raid.at = T.t + VOLCANIC_RIDERS.recovery;
      }
      if (raid.defeated === VOLCANIC_RIDERS.ranks.length * VOLCANIC_RIDERS.lanes.length) {
        raid.clearedAt = T.t;
        volcanicCheckpoint(T, T.crossing.d);
      }
      events.push({ volcanicRiderKilled: pair.slot, wave: raid.wave, defeated: raid.defeated, t: T.t });
    }
  } else if (hit.surface === 'orc') {
    const orc = hit.target;
    orc.hp -= 5; orc.flash = 0.13;
    if (orc.hp <= 0) killEnt(orc, false);
    else playCombat('armour', 0.27);
  } else if (hit.surface === 'seaBanner' || hit.surface === 'guardian' || hit.surface === 'octopus') {
    damageSeaTarget(T, hit, arrow);
  } else if (hit.surface === 'mageCrystal') {
    if (!V.mage.crystals.includes(hit.target) || !volcanicCrystalLit(hit.target, T.t)) return;
    hit.target.hitAt = T.t;
    burst(x, y, 14, '#ffcf70', 170, 0.44, 2.6, 'shard');
    V.impacts.push({ kind: 'blue', lx: hit.lx, d: hit.d, h: hit.h, at: T.t, size: 0.94 });
    sfx('rubyCrack');
    events.push({ volcanicCrystalBroken: V.mage.crystals.filter(gem => gem.hitAt !== null).length, t: T.t });
    if (V.mage.crystals.every(gem => gem.hitAt !== null)) bindVolcanicMage(T);
  } else if (hit.surface === 'mage') {
    const mage = V.mage;
    if (mage.deadAt !== null) return;
    if (!mage.binding || T.t >= mage.binding.until) {
      mage.shieldHitAt = T.t;
      V.impacts.push({ kind: 'blue', lx: hit.lx, d: hit.d, h: hit.h, at: T.t, size: 0.84 });
      playCombat('armour', 0.25, 0, 'armour', 1.35);
      return;
    }
    mage.flashAt = T.t;
    V.impacts.push({ kind: 'blue', lx: hit.lx, d: hit.d, h: hit.h, at: T.t, size: 0.71 });
    playCombat('armour', 0.37);
    if (--mage.hp <= 0) {
      mage.deadAt = T.t;
      mage.cast = mage.binding = null;
      V.hazards.length = 0;
      T.kills++; awardScore(1700);
      V.impacts.push({ kind: 'blue', lx: mage.lx, d: mage.d, h: 1.4, at: T.t, size: 3.7 });
      const rescued = T.allies.filter(ally => ally.type === 'hyena');
      if (rescued.length === T.sea.packRunOffsets.length) T.sea.packRunOffsets = rescued.map(ally => ally.runOffset);
      T.allies.length = 0;
      T.ents.length = 0;
      events.push({ volcanicMage: 'defeated', t: T.t });
    }
  }
}
function advanceVolcanicArrows(T, dt) {
  const C = T.crossing;
  for (const arrow of T.arrows) {
    if (arrow.hitAt !== null) {
      arrow.dead = T.t - arrow.hitAt > 0.29;
      continue;
    }
    const travel = arrow.target ? Math.min(dt, arrow.remaining) : dt;
    advanceArrow(arrow, travel);
    volcanicShotRay.origin.set(WX(arrow.previousLx), arrow.previousHeight, WZ(arrow.pd));
    volcanicShotDelta.set(WX(arrow.lx - arrow.previousLx), arrow.h - arrow.previousHeight, WZ(arrow.d - arrow.pd));
    const distance = volcanicShotDelta.length();
    if (distance <= 1e-7) { arrow.dead = true; continue; }
    volcanicShotRay.direction.copy(volcanicShotDelta).multiplyScalar(1 / distance);
    const hit = traceVolcanicShot(T, volcanicShotRay, distance);
    if (hit.surface !== 'air') {
      const selected = arrow.target?.target;
      const matches = hit.surface === 'diamond' ? selected?.gem === hit.target.gem
        : hit.surface === 'mageCrystal' || hit.surface === 'seaBanner' ? selected === hit.target : true;
      if (arrow.target && matches) damageVolcanicTarget(T, hit, arrow);
      C.aimImpact = { ...hit, at: T.t };
      if (['eagle', 'mage', 'mageCrystal', 'orc', 'rider', 'seaBanner', 'guardian', 'octopus'].includes(hit.surface)) arrow.dead = true;
      else Object.assign(arrow, { lx: hit.lx, d: hit.d, h: hit.h, hitAt: T.t });
    } else if (arrow.target) {
      arrow.remaining -= travel;
      if (arrow.remaining <= 1e-6) arrow.dead = true;
    } else {
      const limit = seaOnDeck(T) ? T.sea.octopus.d + 18 : T.volcanic.mage.deadAt !== null ? seaBoardDepth()
        : Math.max(VOLCANIC_BRIDGE.finish + 7, T.volcanic.mage.d + 5);
      if (T.t > arrow.expiresAt || arrow.d > limit || Math.abs(arrow.lx) > 1.8) arrow.dead = true;
    }
  }
  T.arrows = T.arrows.filter(arrow => !arrow.dead);
}

const volcanicBridgeEye = new THREE.Vector3(), volcanicBridgeTarget = new THREE.Vector3();
function aimVolcanicCamera(T, sx, sy) {
  const { lerp, smoothstep } = THREE.MathUtils;
  const C = T.crossing, V = T.volcanic, z = WZ(C.d), x = WX(T.px);
  const harbour = V.mage.deadAt === null ? 0 : smoothstep(T.t - V.mage.deadAt, 0.12, 1.90);
  if (harbour === 1) return aimSeaCamera(T, sx, sy);
  const impactZone = V.eruptedAt === null ? 0 : 1 - smoothstep(C.d,
    VOLCANIC_BRIDGE.meteorCheckpoint - 7, VOLCANIC_BRIDGE.meteorCheckpoint + 11);
  const nextGate = V.gates.find(gate => gate.openedAt === null);
  const gateView = nextGate ? smoothstep(C.d, nextGate.d - 38, nextGate.d - 19) : 0;
  const wide = Math.max(0.64 * impactZone, gateView, V.mage.startedAt !== null ? 0.72 : 0.32);
  const lookY = impactZone ? 1.98 : 1.66;
  const duel = V.mage.startedAt !== null;
  const separation = duel ? WX(V.mage.lx) - x : 0;
  const duelRoom = smoothstep(Math.abs(separation), 2.1, 9.3);
  camera.position.set(x * 0.94 + sx * 0.23 + separation * 0.13, 4.05 + 1.6 * wide + sy * 0.21, z + 7.1 + 2.3 * wide + duelRoom * 1.65);
  cameraTarget.set(x * (0.90 - gateView * 0.05) + separation * 0.32, lookY, z - 10.0);
  let fov = 46 + wide * 12 + 4.1 * duelRoom + (duel ? 3.4 : 0);
  if (V.riders.startedAt !== null) {
    const raidView = smoothstep(T.t - V.riders.startedAt, 0, 0.75) * (1 - smoothstep(T.t - (V.riders.clearedAt ?? Infinity), 0, 0.78));
    camera.position.x *= 1 - 0.16 * raidView;
    camera.position.y += 0.27 * raidView;
    camera.position.z += 1.1 * raidView;
    cameraTarget.x *= 1 - 0.28 * raidView;
    cameraTarget.y += 0.35 * raidView;
    fov += 3.7 * raidView;
  }
  camera.position.sub(cameraTarget).multiplyScalar(Math.pow(0.90, C.zoom)).add(cameraTarget);
  if (V.cinematicAt !== null) {
    const age = T.t - V.cinematicAt;
    const view = smoothstep(age, 0, 0.89) * (1 - smoothstep(age, VOLCANIC_BRIDGE.revealTime - 0.6, VOLCANIC_BRIDGE.revealTime));
    camera.position.lerp(cutawayEye.set(x * 0.84 + sx * 0.18, 7.7 + sy * 0.28, z + 18.6 - 0.8 * view), view);
    cameraTarget.lerp(cutawayTarget.set(x * 0.12, 5.0, z - 45), view);
    fov = lerp(fov, 57, view);
  }
  if (harbour > 0) {
    volcanicBridgeEye.copy(camera.position);
    volcanicBridgeTarget.copy(cameraTarget);
    const harbourFov = aimSeaCamera(T, sx, sy);
    camera.position.lerpVectors(volcanicBridgeEye, camera.position, harbour);
    cameraTarget.lerpVectors(volcanicBridgeTarget, cameraTarget, harbour);
    fov = lerp(fov, harbourFov, harbour);
  }
  return fov;
}
function drawVolcanicHUD(T) {
  const C = T.crossing, V = T.volcanic, M = V.mage;
  if (M.deadAt !== null) {
    drawSeaHUD(T);
    return;
  }
  let label = '', detail = '';
  const hudOffset = hudTopOffset();
  if (T.end) return;
  if (C.death) {
    if (T.lives) label = 'Volviendo al puente';
  } else if (V.cinematicAt !== null) {
    if (T.t - V.cinematicAt > 0.85) label = 'ERUPCIÓN';
  } else if (V.eaglesSpawned && V.eaglesLeft) {
    label = languageText(`Águilas negras · ${V.eaglesLeft} de 4`, `Black eagles · ${V.eaglesLeft} of 4`);
    detail = T.t < T.ents[0].born + 4 ? 'Derríbalas para seguir' : 'Sal de la marca cuando se lancen';
    for (const eagle of T.ents) if (eagle.kind === 'forestEagle' && !eagle.dead) {
      drawBlackEagleHealth(eagle.lx, eagle.d, eagle.h, eagle.hp, eagle.max);
    }
  } else if (V.riders.limit !== null && V.riders.defeated < VOLCANIC_RIDERS.ranks.length * VOLCANIC_RIDERS.lanes.length) {
    const { riders } = V;
    label = riders.wave ? languageText(`Jinetes de fuego · Oleada ${riders.wave}/3`, `Fire riders · Wave ${riders.wave}/3`) : 'Jinetes de fuego';
    detail = riders.nextWaveD !== null ? 'Avanza para encontrar a la siguiente oleada'
      : riders.shots.length ? '¡Esquiva la ráfaga de fuego!' : `${riders.defeated}/9 ${languageText('derribados', 'defeated')}`;
    for (const pair of riders.pairs) {
      if (pair.deadAt !== null) continue;
      const [x, y] = sp(pair.lx, pair.d - VOLCANIC_RIDERS.seatZ / DZ, volcanicRiderSeatHeight(pair) + 1.17);
      if (x < 18 || x > W - 18 || y < 151 || y > H - 150) continue;
      ctx.fillStyle = '#211710'; ctx.fillRect(x - 20, y, 40, 5);
      ctx.fillStyle = '#ffbd58'; ctx.fillRect(x - 19, y + 1, 38 * pair.hp / pair.max, 3);
    }
  } else if (M.startedAt !== null) {
    label = 'MAGO DE LA TORMENTA';
    const width = 156;
    const barY = 116 + hudOffset;
    ctx.fillStyle = '#0b0e20'; ctx.fillRect(CX - width / 2, barY, width, 8);
    ctx.fillStyle = '#65bcff'; ctx.fillRect(CX - width / 2, barY, width * M.hp / M.max, 8);
    ctx.strokeStyle = '#a3c3e7'; ctx.lineWidth = 1; ctx.strokeRect(CX - width / 2, barY, width, 8);
    const cycleLength = VOLCANIC_MAGE.shieldCycle.length;
    for (let left = cycleLength; left < M.max; left += cycleLength) {
      const x = CX - width / 2 + width * left / M.max;
      ctx.strokeStyle = '#121c38'; ctx.beginPath(); ctx.moveTo(x, barY); ctx.lineTo(x, barY + 8); ctx.stroke();
    }
    if (M.deadAt === null) {
      const mode = M.crystals[0].mode;
      const hint = gameText(mode === 'fixed' ? 'Diamantes fijos' : mode === 'moving' ? 'Diamantes móviles' : 'Dispara cuando aparezcan');
      detail = M.binding ? `${languageText('Encadenado · dispara', 'Bound · keep shooting')} · ${Math.ceil(M.binding.until - T.t)} s`
        : `${hint} · ${M.crystals.filter(gem => gem.hitAt !== null).length}/${M.crystals.length}`;
    }
  } else {
    const gate = V.gates.find(gate => gate.openedAt === null && C.d > gate.d - 40);
    if (gate) {
      label = gate.need === 5 ? `${languageText('Bomba', 'Bomb')} · ${gate.hits}/5`
        : `${gameText('Diamantes móviles')} · ${gate.hits}/${gate.need}`;
      detail = gate.need === 5 ? 'Dispara al diamante central' : 'Anticipa el movimiento del diamante';
    } else if (V.eruptedAt !== null && C.d < VOLCANIC_BRIDGE.gates[0] - 40) {
      label = 'Esquiva las rocas en llamas';
      if (T.t - V.eruptedAt < 11.5) detail = 'Salta sobre las grietas ardientes';
    } else if (T.t < 4 && !V.eaglesSpawned) {
      label = 'EL PUENTE DEL BOSQUE';
    if (levelFourVolcanicArt && T.t > 0.32) detail = 'Avanza · Mantén Disparar para apuntar';
    }
  }
  if (label) textO(label, CX, 101 + hudOffset, 22, '#ffe3a0');
  if (detail) textO(detail, CX, (M.startedAt !== null ? 141 : 128) + hudOffset, 17, '#fff0d2');
  if (M.startedAt !== null) drawVolcanicDuelHealth(T);
}
function drawVolcanicDuelHealth(T) {
  const { health, beforeHit, hitAt } = T.volcanic.duel, max = VOLCANIC_DUEL.maxHealth;
  const x = CX - 89, y = 174 + hudTopOffset(), width = 178, height = 9;
  const { lerp, smoothstep } = THREE.MathUtils;
  const age = T.t - hitAt;
  const trailing = lerp(beforeHit, health, smoothstep(age, 0.07, 0.48));
  textO(`${languageText('Arquera', 'Archer')} · ${health}/${max}`, CX, y - 10, 16, '#ffe8c2');
  ctx.fillStyle = '#171022'; ctx.fillRect(x, y, width, height);
  if (trailing > health) {
    ctx.fillStyle = '#f0bf81'; ctx.fillRect(x, y, width * trailing / max, height);
  }
  ctx.fillStyle = health <= 30 ? '#d84056' : '#ed7485';
  ctx.fillRect(x, y, width * health / max, height);
  ctx.strokeStyle = '#d9b87a'; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, width, height);
}

let volcanicArt = null;
const volcanicArtPoint = new THREE.Vector3(), volcanicArtTail = new THREE.Vector3(), volcanicArtDir = new THREE.Vector3();
const volcanicUp = new THREE.Vector3(0, 1, 0);
const volcanicInstance = new THREE.Object3D();
const volcanicColor = new THREE.Color();
function volcanicMesh(group, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
  group.add(mesh);
  return mesh;
}
function volcanicSprite(group, map, color, opacity, additive = true) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, color, opacity, depthWrite: false, transparent: true, toneMapped: false, fog: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  group.add(sprite);
  return sprite;
}
function volcanicInstanceAt(mesh, index, point, sx, sy, sz, color, direction = null) {
  volcanicInstance.position.copy(point);
  volcanicInstance.scale.set(sx, sy, sz);
  if (direction) volcanicInstance.quaternion.setFromUnitVectors(volcanicUp, direction);
  else volcanicInstance.quaternion.identity();
  volcanicInstance.updateMatrix();
  mesh.setMatrixAt(index, volcanicInstance.matrix);
  mesh.setColorAt(index, volcanicColor.set(color));
}
function volcanicInstances(group, geometry, capacity, additive = false) {
  const material = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false,
    transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.count = 0; mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
}
function finishVolcanicInstances(mesh, count) {
  mesh.count = count;
  if (count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
}
function volcanicTerrainPoint(peak, angle, ring, point, lift = 0) {
  const { width, height } = peak;
  const radius = width * (0.16 + 0.84 * ring ** 0.85);
  const ridge = 1 + 0.16 * Math.sin(angle * 5 + ring * 3.1) + 0.09 * Math.cos(angle * 9 - ring * 2.6);
  const rise = height * (1 - ring ** 0.60) + (0.64 + ring * 2.1) * Math.sin(angle * 6 + ring * 3.8);
  return point.set(Math.cos(angle) * radius * ridge + ring * ring * 3.0, rise - 10.5 + lift,
    Math.sin(angle) * radius * ridge - ring * 1.8);
}
function makeVolcanicPeak(parent, peak) {
  const group = new THREE.Group();
  group.position.set(peak.x, 0, WZ(peak.d));
  parent.add(group);
  const sides = 48, rings = 13, positions = [], colors = [], indices = [], point = new THREE.Vector3();
  const stone = new THREE.Color();
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * 2 * Math.PI;
      volcanicTerrainPoint(peak, a, r, point);
      positions.push(point.x, point.y, point.z);
      const ridge = 0.5 + 0.26 * Math.sin(a * 5 + r * 3.1) + 0.15 * Math.cos(a * 9 - r * 2.6);
      const facet = (Math.sin(i * 12.7 + j * 8.19) + 1) * 0.012;
      const light = 0.105 + ridge * 0.054 + facet + 0.05 * r;
      stone.setRGB(light * light * 1.40, light * light * 1.42, light * light * 1.92);
      colors.push(stone.r, stone.g, stone.b);
      if (i === sides || j === rings) continue;
      const next = j * (sides + 1) + i;
      indices.push(next, next + sides + 1, next + 1, next + 1, next + sides + 1, next + sides + 2);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.setIndex(indices);
  if (levelFourVolcanicArt) {
    const craterRock = volcanicOrnament((MOBILE ? 'volcanoMobile' : 'volcano') + VOLCANIC_BRIDGE.peaks.indexOf(peak), [
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, color: 0xe9c4b9 }),
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, color: 0xffa371 }),
    ]);
    group.add(craterRock);
  } else volcanicMesh(group, mesh, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }), 0, 0, 0);

  const lava = new THREE.BufferGeometry(), strands = [], uv = [], faces = [];
  for (let tributary = 0; tributary < 5; tributary++) {
    const base = strands.length / 3;
    for (let j = 0; j <= 19; j++) {
      const travel = j / 19, r = travel * (0.47 + 0.08 * tributary);
      const angle = 0.37 + tributary * 0.69 + 0.15 * Math.sin(travel * 5 + tributary) + travel * 0.27;
      const width = (0.049 + 0.031 * Math.cos(travel * 8 + tributary)) * (1 - travel ** 3);
      for (const edge of [-1, 1]) {
        volcanicTerrainPoint(peak, angle + edge * width, r, point, 0.89);
        strands.push(point.x, point.y, point.z);
        uv.push((edge + 1) / 2, travel);
      }
      if (j < 19) {
        const k = base + j * 2;
        faces.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  }
  lava.setAttribute('position', new THREE.Float32BufferAttribute(strands, 3));
  lava.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  lava.setIndex(faces);
  const lavaMaterial = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, flow: { value: 0 } },
    side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vLava; void main(){ vLava = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      uniform float clock, flow;
      varying vec2 vLava;
      void main(){
        float core = pow(sin(3.1416 * vLava.x), 1.9);
        float rolling = 0.58 + 0.33 * sin(vLava.y * 38. - clock * 3. - 1.8 * sin(vLava.y * 19.));
        float lengthMask = 1. - smoothstep(flow - .14, flow + .09, vLava.y);
        vec3 tint = mix(vec3(.51,.025,.004),vec3(1.,.48,.027),core * rolling);
        gl_FragColor = vec4(tint, lengthMask * (.51 + .48 * core));
        #include <colorspace_fragment>
      }
    `,
  });
  volcanicMesh(group, lava, lavaMaterial, 0, 0, 0);
  const crater = volcanicSprite(group, glowTex, 0xff6922, 0.75);
  const core = volcanicSprite(group, glowTex, 0xffc15b, 0.75);
  crater.position.y = core.position.y = peak.height - 10.1;
  const ashTexture = canvasTex(64, 64, (paint) => {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = 14 + 6 * Math.sin(i * 9.1);
      const x = 32 + Math.sin(a) * r, y = 32 + Math.cos(a) * r;
      const puff = paint.createRadialGradient(x, y, 0, x, y, 20);
      puff.addColorStop(0, 'rgba(255,255,255,0.29)'); puff.addColorStop(1, 'rgba(255,255,255,0)');
      paint.fillStyle = puff; paint.fillRect(0, 0, 64, 64);
    }
  });
  const smoke = Array.from({ length: 8 }, (_, i) => volcanicSprite(group, ashTexture,
    i < 2 ? 0x72483a : 0x363844, 0.6, false));
  const lavaBits = volcanicInstances(group, new THREE.IcosahedronGeometry(1, 0), 24, true);
  return { peak, group, lavaMaterial, crater, core, smoke, lavaBits };
}
function makeVolcanicGate(parent, depth, bombGate) {
  const root = new THREE.Group(), parts = M(), rubble = M();
  parent.add(root);
  root.position.z = WZ(depth);
  const width = FOREST_BRIDGE_WIDTH;
  const basalt = '#3f434d', edge = '#59616b', iron = '#282733', trim = '#77605b';
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.48);
    add(parts, G.box, basalt, 0, x, 2.48, 0, 0.92, 4.96, 1.38);
    add(parts, G.box, edge, 0, x, 5.01, 0, 1.22, 0.37, 1.6);
    add(parts, G.box, edge, 0, x, 0.38, 0, 1.24, 0.76, 1.62);
    for (let h = 1.1; h <= 4.6; h += 0.76) add(parts, G.box, trim, 0, x, h, 0.71, 0.93, 0.052, 0.045);
  }
  for (let i = -11; i <= 11; i++) {
    const x = i * (width - 1.1) / 23;
    add(rubble, G.box, i % 3 ? iron : '#363644', 0, x, 2.51, 0.02, 0.23, 4.94, 0.39);
    for (const h of [0.89, 3.15]) add(rubble, G.box, trim, 0, x, h, 0.261, 0.33, 0.24, 0.08);
  }
  for (const [h, band] of [[0.72, 0.27], [2.35, 0.31], [3.6, 0.25], [4.94, 0.39]]) {
    add(rubble, G.box, basalt, 0, 0, h, 0.01, width - 1.02, band, 0.62);
    add(rubble, G.box, trim, 0, 0, h + band * 0.45, 0.34, width - 1.10, 0.062, 0.05);
  }
  const rebuilt = Boolean(levelFourVolcanicArt);
  const gateMaterial = (rebuilt ? volcanicSurface : MAT).map(material => material.clone());
  for (const material of gateMaterial) material.transparent = true;
  const frame = rebuilt ? new THREE.Group() : volcanicMesh(root, build(parts), MAT, 0, 0, 0);
  const ironwork = rebuilt ? new THREE.Group() : volcanicMesh(root, build(rubble), gateMaterial, 0, 0, 0);
  if (rebuilt) {
    root.add(frame, ironwork);
    for (const side of [-1, 1]) {
      const pillar = volcanicOrnament('tower');
      pillar.position.x = side * (width / 2 - 0.55);
      pillar.receiveShadow = true;
      frame.add(pillar);
    }
    const matrix = new THREE.Matrix4();
    const span = width - 1.4;
    const bars = new THREE.InstancedMesh(volcanicPropGeometry('bar'), gateMaterial, 23);
    for (let i = 0; i < bars.count; i++) {
      matrix.makeTranslation((i / (bars.count - 1) - 0.5) * span, 0, 0);
      bars.setMatrixAt(i, matrix);
    }
    const rails = new THREE.InstancedMesh(volcanicPropGeometry('rail'), gateMaterial, 4);
    for (const [i, y] of [0.73, 2.21, 3.58, 4.93].entries()) {
      matrix.makeScale(span / 2, 1, 1).setPosition(0, y, 0);
      rails.setMatrixAt(i, matrix);
    }
    bars.receiveShadow = rails.receiveShadow = true;
    ironwork.add(bars, rails);
  }
  frame.receiveShadow = ironwork.receiveShadow = true;
  for (const side of [-1, 1]) {
    const beacon = volcanicSprite(frame, glowTex, 0xffaa52, 0.83);
    beacon.material.fog = false;
    beacon.position.set(side * (width / 2 - 0.58), 4.7, 0.94);
    beacon.scale.setScalar(1.15);
  }
  const jewelMaterial = fortressRubies.material.clone();
  jewelMaterial.color.copy(fortressRubyRed);
  if (rebuilt) jewelMaterial.color.setHex(bombGate ? 0xffcd6b : 0xff5973);
  const jewelRim = fortressRubyRims.material.clone();
  jewelRim.color.copy(fortressRubyTrim);
  if (rebuilt) jewelRim.color.setHex(bombGate ? 0x9e6849 : 0xac746d);
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x865b50, metalness: 0.44, roughness: 0.54 });
  const gems = Array.from({ length: bombGate ? 1 : 4 }, () => {
    const mount = new THREE.Group();
    root.add(mount);
    volcanicMesh(mount, fortressRubyGeometry, jewelRim, 0, 0, -0.08, 1.24, 1.24, 1.24);
    volcanicMesh(mount, fortressRubyGeometry, jewelMaterial, 0, 0, 0);
    return mount;
  });
  const fragments = volcanicInstances(root, new THREE.DodecahedronGeometry(1, 0), 44);
  const sparks = volcanicInstances(root, new THREE.IcosahedronGeometry(1, 0), 25, true);
  let bomb = null, chains = null;
  if (bombGate && rebuilt) {
    bomb = new THREE.Group();
    root.add(bomb);
    bomb.add(volcanicOrnament('bomb'));
    const indicators = [];
    for (let i = 0; i < 5; i++) {
      const marker = volcanicMesh(bomb, new THREE.SphereGeometry(0.031, 8, 5),
        new THREE.MeshBasicMaterial({ color: 0x694034, toneMapped: false }),
        (i - 2) * 0.13, 0.339 + 0.041 * (2 - Math.abs(i - 2)), 0.501);
      indicators.push(marker);
    }
    bomb.userData.indicators = indicators;
    const fuse = volcanicSprite(bomb, glowTex, 0xff942c, 0.87);
    fuse.position.set(0.38, 0.775, 0.176);
    bomb.userData.fuse = fuse;
    chains = new THREE.Group();
    root.add(chains);
    for (const side of [-1, 1]) {
      const chain = volcanicOrnament('chain');
      chain.position.set(side * 0.70, 2.20, 0.41);
      chain.scale.x = side;
      chains.add(chain);
    }
  } else if (bombGate) {
    bomb = new THREE.Group();
    root.add(bomb);
    const steel = new THREE.MeshStandardMaterial({ color: 0x342934, roughness: 0.55, metalness: 0.70 });
    chains = new THREE.Group();
    root.add(chains);
    const chain = new THREE.TorusGeometry(0.31, 0.06, 6, 14);
    const body = new THREE.SphereGeometry(0.64, 22, 15);
    volcanicMesh(bomb, body, steel, 0, 0, 0);
    volcanicMesh(bomb, new THREE.TorusGeometry(0.64, 0.049, 8, 24), trimMaterial, 0, 0, 0).rotation.y = Math.PI * 0.38;
    volcanicMesh(bomb, new THREE.TorusGeometry(0.64, 0.069, 8, 24), trimMaterial, 0, 0, 0).rotation.x = Math.PI * 0.50;
    volcanicMesh(bomb, new THREE.CylinderGeometry(0.14, 0.20, 0.22, 10), trimMaterial, 0, 0.57, 0);
    const fuseCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.67, 0), new THREE.Vector3(0.12, 1.07, 0.08),
      new THREE.Vector3(0.39, 0.90, 0.14));
    volcanicMesh(bomb, new THREE.TubeGeometry(fuseCurve, 11, 0.038, 5, false), trimMaterial, 0, 0, 0);
    const fire = volcanicSprite(bomb, glowTex, 0xff8624, 0.92);
    fire.position.set(0.39, 0.90, 0.14); fire.scale.setScalar(0.48);
    bomb.userData.fuse = fire;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const ring = volcanicMesh(chains, chain, trimMaterial, side * (0.91 + 0.28 * i), 2.2 + i * 0.125, 0.39, 0.75, 0.40, 0.75);
        ring.rotation.set(i * 0.80, 0.25 * side, side * 0.5);
      }
    }
  }
  return { root, ironwork, gems, bomb, chains, fragments, sparks, gateMaterial };
}
function makeVolcanicMage(parent) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); parent.add(root);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x231f3e, roughness: 0.92 });
  const waist = new THREE.MeshStandardMaterial({ color: 0x13192f, roughness: 0.71 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x395282, roughness: 0.57, metalness: 0.35 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x897487, roughness: 0.86 });
  const crystal = new THREE.MeshBasicMaterial({ color: 0x75d9ff, toneMapped: false });
  const stone = new THREE.MeshStandardMaterial({ color: 0x3e3445, roughness: 0.69 });
  const dome = new THREE.SphereGeometry(1, 14, 11), box = new THREE.BoxGeometry();
  const mantleShape = new THREE.LatheGeometry([[0.81, 0.04], [0.79, 0.34], [0.59, 1.18], [0.39, 1.64],
    [0.42, 1.86], [0.59, 2.28], [0.39, 2.52], [0, 2.57]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  volcanicMesh(body, mantleShape, cloth, 0, 0, 0, 0.94, 1, 0.64);
  volcanicMesh(body, new THREE.CylinderGeometry(0.44, 0.48, 0.18, 14), waist, 0, 1.62, 0, 1, 1, 0.80);
  volcanicMesh(body, box, rim, 0, 1.62, 0.41, 0.28, 0.15, 0.09);
  const hood = volcanicMesh(body, dome, waist, 0, 2.72, 0.03, 0.40, 0.48, 0.32);
  hood.rotation.x = -0.12;
  volcanicMesh(body, dome, skin, 0, 2.64, 0.268, 0.20, 0.278, 0.11);
  const hoodLip = volcanicMesh(body, new THREE.TorusGeometry(0.255, 0.043, 7, 19), rim, 0, 2.67, 0.30, 0.91, 1.22, 1);
  hoodLip.rotation.x = -0.10;
  const trimEdge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.13, 0.09, 0.52), new THREE.Vector3(-0.11, 0.81, 0.47),
    new THREE.Vector3(-0.09, 1.56, 0.40), new THREE.Vector3(-0.16, 2.12, 0.45),
    new THREE.Vector3(-0.34, 2.40, 0.26),
  ]), 10, 0.037, 6, false);
  for (const side of [-1, 1]) {
    volcanicMesh(body, dome, crystal, side * 0.08, 2.69, 0.36, 0.044, 0.016, 0.018);
    volcanicMesh(body, trimEdge, rim, 0, 0, 0, side, 1, 1);
    volcanicMesh(body, dome, waist, side * 0.22, 0.13, 0.35, 0.17, 0.12, 0.34);
  }
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.50, 2.22, 0);
    body.add(arm);
    volcanicMesh(arm, new THREE.CylinderGeometry(0.245, 0.192, 0.72, 12), cloth, 0, -0.35, 0);
    volcanicMesh(arm, new THREE.CylinderGeometry(0.175, 0.24, 0.14, 12), rim, 0, -0.73, 0);
    volcanicMesh(arm, dome, skin, 0, -0.84, 0.025, 0.12, 0.17, 0.10);
    return arm;
  });
  const staff = new THREE.Group();
  arms[1].add(staff); staff.position.set(0.05, -0.83, 0.15);
  if (levelFourVolcanicArt) {
    staff.add(volcanicOrnament('staff'));
    const prism = volcanicOrnament('crystal', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26,
      metalness: 0.16, emissive: 0x37a8c8, emissiveIntensity: 0.55 }));
    prism.position.y = 1.716;
    staff.add(prism);
  } else {
    volcanicMesh(staff, new THREE.CylinderGeometry(0.057, 0.081, 2.67, 8), stone, 0, 0.25, 0);
    volcanicMesh(staff, new THREE.TorusGeometry(0.19, 0.052, 7, 16), rim, 0, 1.67, 0);
    volcanicMesh(staff, new THREE.OctahedronGeometry(1, 0), crystal, 0, 1.73, 0, 0.13, 0.27, 0.13);
  }
  const aura = volcanicSprite(root, glowTex, 0x368bff, 0.44);
  const mage = { root, body, arms, staff, aura, cloth, rig: null };
  loadVolcanicMageRig(mage).catch(error => console.warn('model magician did not load', error));
  return mage;
}

const volcanicMagePalmPoint = new THREE.Vector3(), volcanicMageSolePoint = new THREE.Vector3();
const volcanicMageSoleBasis = new THREE.Matrix4(), volcanicMageSoleMatrix = new THREE.Matrix4();
function volcanicMagePalm(hand, index, point) {
  return hand.getWorldPosition(point).lerp(index.getWorldPosition(volcanicMagePalmPoint), 0.53);
}
function volcanicMageSoles(mesh) {
  const { geometry, skeleton } = mesh;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, { position, skinIndex, skinWeight } = geometry.attributes;
  const bottom = min.y + (max.y - min.y) * 0.034;
  const samples = new Map();
  for (let index = 0; index < position.count; index++) {
    if (position.getY(index) > bottom || skinWeight.getX(index) < 0.999) continue;
    const joint = skinIndex.getX(index);
    if (!samples.has(joint)) samples.set(joint, []);
    volcanicMageSolePoint.fromBufferAttribute(position, index).applyMatrix4(mesh.bindMatrix)
      .applyMatrix4(skeleton.boneInverses[joint]);
    samples.get(joint).push(volcanicMageSolePoint.x, volcanicMageSolePoint.y, volcanicMageSolePoint.z);
  }
  return Array.from(samples, ([joint, points]) => ({ bone: skeleton.bones[joint], points: new Float32Array(points) }));
}
function volcanicMageGroundOffset(mesh, soles) {
  let lowest = Infinity;
  volcanicMageSoleBasis.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
  for (const { bone, points } of soles) {
    const m = volcanicMageSoleMatrix.multiplyMatrices(volcanicMageSoleBasis, bone.matrixWorld).elements;
    for (let i = 0; i < points.length; i += 3) {
      lowest = Math.min(lowest, m[1] * points[i] + m[5] * points[i + 1] + m[9] * points[i + 2] + m[13]);
    }
  }
  return Number.isFinite(lowest) ? THREE.MathUtils.clamp(0.008 - lowest, -0.29, 0.35) : 0;
}
async function loadVolcanicMageRig(art) {
  if (!window.GLB?.magician || !THREE.GLTFLoader) return;
  const { scene: model, animations } = await new THREE.GLTFLoader().parseAsync(glbBuffer(window.GLB.magician), '');
  const joints = {};
  let mesh;
  model.traverse(object => {
    if (object.isSkinnedMesh) mesh = object;
    if (object.isBone) {
      for (const name of ['RightHand', 'RightHandIndex1', 'LeftHand', 'LeftHandIndex1', 'Spine1', 'Spine2', 'Neck',
        'Head', 'LeftArm', 'RightArm', 'RightForeArm']) {
        if (object.name.endsWith(name)) joints[name] = object;
      }
    }
  });
  const { RightHand: castHand, RightHandIndex1: castIndex, LeftHand: staffHand, LeftHandIndex1: staffIndex } = joints;
  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  if (!mesh || !castHand || !castIndex || !staffHand || !staffIndex ||
      ['idle','walk','retreat','strafeLeft','strafeRight','orb','sky','lightning','hit','death'].some(name => !actions[name])) {
    throw new Error('Missing Storm Mage rig or animation');
  }
  mesh.frustumCulled = false;
  if (levelFourVolcanicArt) {
    if (!model.userData.authoredTripo) mesh.material.map = volcanicTexture('magician');
    mesh.material.roughness = 0.87;
    mesh.material.color.setHex(0xe7edff);
  }
  mesh.material.emissiveMap = mesh.material.map;
  const frame = new THREE.Group();
  frame.add(model);
  const idle = actions.idle.play();
  idle.paused = true;
  mixer.update(0);
  frame.updateMatrixWorld(true);
  mesh.computeBoundingBox();
  const bounds = mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  const scale = VOLCANIC_MAGE.height / (bounds.max.y - bounds.min.y);
  const baseY = -bounds.min.y * scale, soles = volcanicMageSoles(mesh);
  frame.scale.setScalar(scale);
  frame.position.y = baseY;
  const gripRest = staffHand.getWorldQuaternion(new THREE.Quaternion()).invert();
  idle.stop();
  const orb = actions.orb.reset().play();
  orb.paused = true;
  const timing = VOLCANIC_MAGE.spells.orb;
  // Sample the casting palm in actor coordinates so fixed-step launches use
  // the same pose as the renderer, regardless of frame rate.
  const orbRelease = timing.releases.map(at => {
    orb.time = orb.getClip().duration * at / timing.time;
    mixer.update(0);
    frame.updateMatrixWorld(true);
    const palm = volcanicMagePalm(castHand, castIndex, new THREE.Vector3());
    palm.y += volcanicMageGroundOffset(mesh, soles);
    return palm;
  });
  orb.stop();
  art.root.add(frame);
  art.root.add(art.staff);
  art.staff.scale.setScalar(0.90);
  art.body.visible = false;
  const legMotion = {};
  for (const gait of ['walk', 'retreat', 'strafeLeft', 'strafeRight']) {
    const clip = actions[gait].getClip();
    const tracks = clip.tracks.filter(track => /(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase)\.quaternion$/.test(track.name));
    legMotion[gait] = { duration: clip.duration, tracks: tracks.map(track => ({
      joint: model.getObjectByName(track.name.split('.')[0]), sample: track.createInterpolant(),
    })).filter(track => track.joint) };
  }
  const shockJoints = [joints.Spine1, joints.Spine2, joints.Neck].filter(joint => joint && ['idle', 'hit'].every(
    name => actions[name].getClip().tracks.some(track => track.name === `${joint.name}.quaternion`)))
    .map(joint => ({ joint, sampled: new THREE.Quaternion() }));
  const windupBones = ['Spine2', 'Head', 'LeftArm', 'RightArm', 'RightForeArm'].flatMap(name =>
    joints[name] ? [{ name, joint: joints[name], rest: new THREE.Quaternion(), posed: false }] : []);
  art.rig = { model, mesh, frame, baseY, soles, groundOffset: 0, mixer, actions, legMotion, shockJoints, windupBones,
    castHand, castIndex, staffHand, staffIndex, gripRest, orbRelease };
  events.push({ model: 'magician', clips: Object.keys(actions) });
}
function updateVolcanicPeak(art, T, slot) {
  const age = T.volcanic.eruptedAt === null ? -30 : T.t - T.volcanic.eruptedAt - slot * 0.57;
  const { smoothstep } = THREE.MathUtils;
  const blast = smoothstep(age, 0.43, 1.24) * (1 - smoothstep(age, 2.39, 6.2));
  const live = smoothstep(age, 0.39, 1.9), flow = smoothstep(age, 0.57, 11.3);
  const craterY = art.peak.height - 10;
  art.lavaMaterial.uniforms.flow.value = -0.13 + 1.25 * flow;
  art.lavaMaterial.uniforms.clock.value = T.t;
  art.crater.material.opacity = 0.13 + 0.43 * live + 0.27 * blast;
  art.crater.scale.set(6.0 + 10.5 * blast, 3.1 + 12.7 * blast, 1);
  art.core.material.opacity = 0.12 + 0.70 * blast;
  art.core.position.y = craterY + 3.8 * blast;
  art.core.scale.set(3.0 + 5.2 * blast, 2.2 + 8.2 * blast, 1);
  for (const [i, puff] of art.smoke.entries()) {
    const phase = THREE.MathUtils.euclideanModulo((T.t - i * 0.58) * 0.21, 1);
    const gust = Math.sin(i * 2.35 + phase * 3 + slot);
    puff.position.set(phase * (slot === 0 ? 12 : 8) + gust * phase * 3.9,
      craterY + 1.5 + phase * (13 + blast * 12), -0.45 + gust * phase * 2.4);
    puff.scale.set(6 + phase * (18 + blast * 5), 4 + phase * (10 + blast * 3.4), 1);
    puff.material.opacity = (0.13 + live * 0.48 + blast * 0.30) * Math.sin(Math.PI * phase) ** 0.66;
    if (i < 2) puff.material.color.setHex(blast > 0.3 ? 0x653b38 : 0x3a303e);
  }
  const count = Math.floor((MOBILE ? 18 : 24) * blast);
  for (let i = 0; i < count; i++) {
    const p = THREE.MathUtils.euclideanModulo(age * (0.63 + 0.014 * (i % 5)) - i * 0.087, 1);
    const turn = i * 2.399963;
    const push = (7.1 + i % 8) * p;
    volcanicArtPoint.set(Math.cos(turn) * push, craterY + 4 * p * (1 - p) * (12 + i % 9) + 1,
      Math.sin(turn) * push);
    volcanicArtDir.set(Math.cos(turn) * 0.40, 0.75 - p, Math.sin(turn) * 0.40).normalize();
    const scale = (0.26 + 0.12 * (i % 4)) * (1 - p * 0.75);
    volcanicInstanceAt(art.lavaBits, i, volcanicArtPoint, scale, scale * (1.8 + i % 3), scale,
      i % 4 === 0 ? 0xffd572 : i % 4 === 2 ? 0xfe4814 : 0xff8229, volcanicArtDir);
  }
  finishVolcanicInstances(art.lavaBits, count);
}

function renderVolcanicGate(T, gate, art) {
  art.root.visible = T.crossing.d >= gate.d - 190;
  if (!art.root.visible) return;
  const bomb = gate.need === 5;
  const age = gate.openedAt === null ? 0 : T.t - gate.openedAt;
  const fading = gate.openedAt !== null, pulse = Math.max(0, 1 - (T.t - gate.hitAt) * 3.6);
  art.ironwork.visible = !fading || age < 0.64;
  if (levelFourVolcanicArt && !bomb) art.ironwork.position.y = 5.15 * THREE.MathUtils.smoothstep(age, 0, 0.62);
  for (const mat of art.gateMaterial) {
    mat.opacity = fading ? Math.max(0, 1 - age * 1.62) ** 1.65 : 1;
    mat.depthWrite = !fading;
  }
  for (const [i, gem] of gate.diamonds.entries()) {
    const jewel = art.gems[i];
    jewel.visible = !fading && gem.hitAt === null;
    jewel.position.set(WX(gem.lx), gem.h, WZ(gem.d - gate.d) + 0.06);
    jewel.scale.setScalar(gem.size);
    jewel.rotation.y = bomb ? pulse * Math.sin(T.t * 15) * 0.24 : Math.sin(T.t * 2.1 + i) * 0.16;
  }
  if (art.bomb) {
    art.bomb.visible = art.chains.visible = !fading;
    art.bomb.scale.setScalar(0.91 + gate.hits * 0.145 + pulse * 0.10);
    const target = gate.diamonds[0];
    const z = WZ(target.d - gate.d);
    if (levelFourVolcanicArt) {
      // Keep the entire front of the shell behind the ray-test plane even at maximum charge.
      art.bomb.position.set(0, target.h, z - art.bomb.scale.x * 0.65);
      art.chains.position.z = art.bomb.position.z - 0.13;
      for (const [index, marker] of art.bomb.userData.indicators.entries()) {
        marker.material.color.setHex(index < gate.hits ? 0xffab48 : 0x694034);
      }
    } else art.bomb.position.set(0, 2.30, z - 0.55);
    art.bomb.userData.fuse.scale.setScalar(0.36 + 0.13 * pulse + gate.hits * 0.046 + 0.08 * Math.sin(T.t * 15));
  }
  const rubbleCount = fading && age < 1.17 ? Math.floor(art.fragments.instanceMatrix.count * (1 - age / 1.19)) : 0;
  for (let i = 0; i < rubbleCount; i++) {
    const side = Math.sin(i * 2.399963);
    const x = (i / (art.fragments.instanceMatrix.count - 1) - 0.5) * (FOREST_BRIDGE_WIDTH - 2.4);
    const lift = Math.max(-0.22, 0.83 + (i % 9) * 0.41 + (2.1 + i % 5) * age - age * age * 6.9);
    volcanicArtPoint.set(x + side * age * 3.1, lift, age * (bomb ? 4.55 : 1.8) * Math.cos(i * 3.1));
    volcanicArtDir.set(side, 0.19 + Math.cos(age * 7 + i), Math.cos(i * 2.39)).normalize();
    const size = (0.075 + (i % 4) * 0.054) * (1 - age * 0.65);
    const tint = age < 0.45 && i % 4 === 0 ? 0xf28c49 : i % 3 ? 0x343541 : 0x62616a;
    volcanicInstanceAt(art.fragments, i, volcanicArtPoint, size, size * 2.4, size, tint, volcanicArtDir);
  }
  finishVolcanicInstances(art.fragments, rubbleCount);
  const sparks = fading && age < 0.76 ? Math.floor(art.sparks.instanceMatrix.count * (1 - age / 0.77)) : 0;
  for (let i = 0; i < sparks; i++) {
    const angle = i * 2.399963, spread = 1.2 + age * (6.5 + i % 6);
    volcanicArtPoint.set(Math.cos(angle) * spread, 2.4 + Math.sin(angle) * spread * 0.38 + age * 1.9,
      0.6 + age * (i % 7) * 0.82);
    const size = (0.07 + i % 3 * 0.023) * (1 - age);
    volcanicInstanceAt(art.sparks, i, volcanicArtPoint, size, size * 2.1, size, i % 2 ? 0xffb03b : 0xff652c);
  }
  finishVolcanicInstances(art.sparks, sparks);
}

const volcanicMageGrip = new THREE.Quaternion(), volcanicMageRootRotation = new THREE.Quaternion();
const volcanicMageLegPose = new THREE.Quaternion();
const mageWindupBasis = new THREE.Quaternion(), mageWindupDelta = new THREE.Quaternion(), mageWindupEuler = new THREE.Euler();
const mageIdleAngles = [0, 0, 0];
function poseMageWindup(art, kind, phase) {
  const frames = levelFourVolcanicArt?.motion[kind];
  if (!frames || phase <= 0 || phase >= 1) return;
  const next = frames.findIndex(([at]) => at >= phase);
  const [start, first] = frames[next - 1], [end, last] = frames[next];
  const weight = THREE.MathUtils.smoothstep(phase, start, end);
  const rad = Math.PI / 180;
  for (const bone of art.rig.windupBones) {
    const a = first[bone.name] ?? mageIdleAngles, b = last[bone.name] ?? mageIdleAngles;
    const x = (a[0] + (b[0] - a[0]) * weight) * rad;
    const y = (a[1] + (b[1] - a[1]) * weight) * rad;
    const z = (a[2] + (b[2] - a[2]) * weight) * rad;
    if (!x && !y && !z) continue;
    bone.rest.copy(bone.joint.quaternion);
    bone.posed = true;
    bone.joint.getWorldQuaternion(mageWindupBasis);
    mageWindupBasis.premultiply(volcanicMageRootRotation).normalize();
    mageWindupDelta.setFromEuler(mageWindupEuler.set(x, y, z, 'YXZ')).multiply(mageWindupBasis);
    bone.joint.quaternion.multiply(mageWindupBasis.invert().multiply(mageWindupDelta)).normalize();
  }
}
function renderVolcanicMageRig(T, art) {
  const M = T.volcanic.mage, rig = art.rig;
  const elapsed = T.t - Math.max(M.flashAt, M.binding?.at ?? -Infinity);
  const dead = M.deadAt !== null;
  const shock = volcanicShockPulse(T);
  const timing = M.cast && VOLCANIC_MAGE.spells[M.cast.kind];
  const clip = dead ? 'death' : timing?.clip ?? (elapsed < VOLCANIC_MAGE.hitTime ? 'hit' : M.gait ?? 'idle');
  const phase = dead ? Math.min(1, (T.t - M.deadAt) / VOLCANIC_MAGE.deathTime)
    : timing ? Math.min(1, (T.t - M.cast.at) / timing.time)
    : clip === 'hit' ? elapsed / VOLCANIC_MAGE.hitTime
    : M.gait ? M.stride % 1 : T.t % rig.actions.idle.getClip().duration / rig.actions.idle.getClip().duration;
  if (rig.shockApplied) {
    for (const { joint, sampled } of rig.shockJoints) joint.quaternion.copy(sampled);
  }
  for (const bone of rig.windupBones) if (bone.posed) {
    bone.joint.quaternion.copy(bone.rest);
    bone.posed = false;
  }
  sampleBlendedActor(rig, M, clip, phase, T.t);
  rig.shockApplied = shock > 0;
  if (rig.shockApplied) {
    for (const [i, { joint, sampled }] of rig.shockJoints.entries()) {
      sampled.copy(joint.quaternion);
      joint.rotateX(shock * (-0.11 + 0.045 * Math.sin(T.t * 49 + i)));
      joint.rotateZ(shock * 0.073 * Math.sin(T.t * 40 - i * 1.1));
    }
  }
  const legs = timing && rig.legMotion[M.gait];
  if (legs) {
    const step = (M.stride % 1) * legs.duration;
    for (const { joint, sample } of legs.tracks) {
      joint.quaternion.slerp(volcanicMageLegPose.fromArray(sample.evaluate(step)), 0.78);
    }
  }
  art.root.position.set(WX(M.lx), 0, WZ(M.d));
  const recoil = M.cast && elapsed < 0.21 ? 0.055 * Math.sin(Math.PI * elapsed / 0.21) : 0;
  art.root.rotation.set(-recoil, M.yaw, 0);
  if (timing && !dead && !rig.shockApplied) {
    art.root.getWorldQuaternion(volcanicMageRootRotation).invert();
    poseMageWindup(art, M.cast.kind, phase);
  }
  if (!dead) {
    // The lowest sole supports the pose while the other foot can still lift.
    rig.frame.position.y = rig.baseY;
    art.root.updateWorldMatrix(true, false);
    art.root.updateMatrixWorld(true);
    rig.groundOffset = volcanicMageGroundOffset(rig.mesh, rig.soles);
  }
  const support = dead ? 1 - THREE.MathUtils.smoothstep(T.t - M.deadAt, 0, 0.26) : 1;
  rig.frame.position.y = rig.baseY + rig.groundOffset * support;
  rig.mesh.material.emissive.setHex(shock > 0 ? 0xb6e8ff : elapsed < 0.16 ? 0x54bfff : 0xbbccf1);
  rig.mesh.material.emissiveIntensity = Math.max(elapsed < 0.16 ? 0.47 : 0.25, shock * 0.74);

  volcanicMagePalm(rig.staffHand, rig.staffIndex, volcanicArtPoint);
  art.staff.position.copy(art.root.worldToLocal(volcanicArtPoint));
  art.root.getWorldQuaternion(volcanicMageRootRotation).invert();
  rig.staffHand.getWorldQuaternion(volcanicMageGrip);
  volcanicMageGrip.premultiply(volcanicMageRootRotation).multiply(rig.gripRest);
  art.staff.quaternion.identity().slerp(volcanicMageGrip, dead ? 1 : 0.48);

  art.aura.visible = Boolean(M.cast);
  if (!M.cast) return;
  volcanicMagePalm(rig.castHand, rig.castIndex, volcanicArtPoint);
  art.aura.position.copy(art.root.worldToLocal(volcanicArtPoint));
  const age = T.t - M.cast.at;
  const flare = Math.max(...timing.releases.map(release => Math.max(0, 1 - Math.abs(age - release) / 0.22)));
  const windup = THREE.MathUtils.smoothstep(age, 0.05, 0.39) * (1 - THREE.MathUtils.smoothstep(phase, 0.75, 1));
  art.aura.scale.setScalar(0.37 + 0.53 * windup + 0.55 * flare);
  art.aura.material.opacity = 0.16 + 0.29 * windup + 0.30 * flare;
}

function renderVolcanicMage(T, art) {
  const V = T.volcanic, M = V.mage, x = WX(M.lx), z = WZ(M.d);
  art.root.visible = V.gates[1].openedAt !== null;
  if (!art.root.visible) return;
  if (art.rig) {
    renderVolcanicMageRig(T, art);
    return;
  }
  const { smoothstep } = THREE.MathUtils;
  const shock = volcanicShockPulse(T);
  const fall = M.deadAt === null ? 0 : smoothstep(T.t - M.deadAt, 0.0, 0.89);
  art.root.visible = V.gates[1].openedAt !== null && fall < 1;
  if (!art.root.visible) return;
  art.root.position.set(x, -0.80 * fall, z);
  art.root.rotation.y = M.yaw;
  art.body.rotation.set(-1.38 * fall + 0.036 * Math.sin(T.t * 1.9) - 0.15 * shock, 0,
    0.37 * fall + shock * 0.08 * Math.sin(T.t * 40));
  art.body.position.y = 0.069 * Math.sin(T.t * 2.5) - fall * 0.43;
  const age = M.cast ? T.t - M.cast.at : 0;
  const raised = M.cast ? smoothstep(age, 0.02, 0.62) * (1 - smoothstep(age, 0.96, 1.34)) : 0;
  const orb = M.cast?.kind === 'orb' || M.cast?.kind === 'wave';
  const thrust = orb ? raised * (0.72 + 0.28 * Math.cos((age - 0.46) * 15)) : 0;
  art.arms[0].rotation.set(-0.08 - 1.44 * thrust, 0, 0.17 + (!orb ? 2.81 * raised : 0.22 * thrust));
  art.arms[1].rotation.set(-0.09 - 0.51 * thrust, 0, -0.20 - 0.25 * raised);
  art.staff.rotation.z = -art.arms[1].rotation.z * 0.67;
  art.cloth.emissive.setHex(shock > 0 ? 0x8dd6ff : T.t - M.flashAt < 0.17 ? 0x3696ea : 0x000000);
  art.cloth.emissiveIntensity = shock > 0 ? shock * 0.87 : 0.65;
  const hand = orb ? art.staff : art.arms[0];
  volcanicArtPoint.set(0.0, orb ? 1.73 : -0.81, orb ? 0 : 0.12);
  art.aura.position.copy(art.root.worldToLocal(hand.localToWorld(volcanicArtPoint)));
  art.aura.scale.setScalar(0.59 + raised * 1.22);
  art.aura.material.opacity = fall ? 0 : 0.24 + raised * 0.55;
}
function volatileSpark(group, size, capacity) {
  return volcanicInstances(group, new THREE.IcosahedronGeometry(size, 0), capacity, true);
}

function makeVolcanicShield(root) {
  const gemGeometry = new THREE.OctahedronGeometry(VOLCANIC_MAGE.crystalRadius * 0.89);
  gemGeometry.scale(1, 1.33, 1);
  const gemMaterial = new THREE.MeshStandardMaterial({
    color: 0xffcc70, emissive: 0xbb4d16, emissiveIntensity: 0.85, roughness: 0.32, flatShading: true,
  });
  const gemEdges = new THREE.EdgesGeometry(gemGeometry);
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0xffe4ab, toneMapped: false });
  const gemRing = new THREE.TorusGeometry(0.63, 0.033, 6, 28);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffbd4f, toneMapped: false });
  const crystals = VOLCANIC_MAGE.crystalLayouts[0].map(() => {
    const group = new THREE.Group();
    root.add(group);
    const gem = volcanicMesh(group, gemGeometry, gemMaterial, 0, 0, 0);
    const edges = new THREE.LineSegments(gemEdges, edgeMaterial);
    gem.add(edges);
    const ring = volcanicMesh(group, gemRing, ringMaterial, 0, 0, 0);
    const glow = volcanicSprite(group, glowTex, 0xff8837, 0.48);
    glow.scale.setScalar(2.30);
    return { group, gem, ring };
  });
  const barrier = volcanicMesh(root, new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x74bcff, transparent: true, opacity: 0.09, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false }), 0, 0, 0);
  const links = volcanicInstances(root, new THREE.TorusGeometry(1, 0.22, 5, 12), 48, true);
  const anchorGeometry = new THREE.CylinderGeometry(0.18, 0.45, 0.35, 6);
  const anchorMaterial = new THREE.MeshStandardMaterial({ color: 0x252746, metalness: 0.5, roughness: 0.42 });
  const anchors = [-1, 1].map(() => {
    const anchor = volcanicMesh(root, anchorGeometry, anchorMaterial, 0, 0, 0);
    const rune = volcanicMesh(anchor, gemRing, new THREE.MeshBasicMaterial({ color: 0x83d4ff, toneMapped: false }),
      0, 0.16, 0, 0.65, 0.65, 0.65);
    rune.rotation.x = -Math.PI / 2;
    return anchor;
  });
  const arcs = Array.from({ length: 4 }, () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3).setUsage(THREE.DynamicDrawUsage));
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({
      color: 0xc2edff, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    }));
    line.frustumCulled = false;
    root.add(line);
    return line;
  });
  const sparks = volatileSpark(root, 1, 10);
  return { crystals, barrier, links, anchors, arcs, sparks };
}

const mageChainTwist = new THREE.Quaternion().setFromAxisAngle(volcanicUp, Math.PI / 2);
const mageArcStart = new THREE.Vector3(), mageArcEnd = new THREE.Vector3();
function drawMageShockArc(arc, from, to, sag, age, strength) {
  const { lerp } = THREE.MathUtils, positions = arc.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const p = i / (positions.count - 1), flutter = Math.sin(p * Math.PI);
    const noise = i * 8.62 + Math.floor(age * 24) * 4.3;
    positions.setXYZ(i, lerp(from.x, to.x, p) + flutter * 0.17 * Math.sin(noise),
      lerp(from.y, to.y, p) + flutter * (0.19 * Math.cos(noise * 1.37) - sag),
      lerp(from.z, to.z, p) + flutter * 0.16 * Math.sin(noise * 1.75));
  }
  positions.needsUpdate = true;
  arc.material.opacity = 0.19 + strength * 0.78;
  arc.visible = true;
}

function renderVolcanicShield(T, art) {
  const M = T.volcanic.mage, { lerp, smoothstep } = THREE.MathUtils;
  const alive = M.startedAt !== null && M.deadAt === null;
  for (const [index, crystal] of art.crystals.entries()) {
    const gem = M.crystals[index];
    crystal.group.visible = alive && gem != null && volcanicCrystalLit(gem, T.t);
    if (!crystal.group.visible) continue;
    const age = T.t - gem.born;
    const visibleAge = gem.mode === 'blink' ? volcanicCrystalAge(gem, T.t) % VOLCANIC_MAGE.crystalCycle : age;
    crystal.group.position.set(WX(gem.lx), gem.h, WZ(gem.d));
    crystal.group.scale.setScalar(0.73 + smoothstep(visibleAge, 0, 0.19) * 0.27);
    const rotationAge = gem.mode === 'fixed' ? 0 : age;
    crystal.gem.rotation.y = rotationAge * 2.1 + index;
    crystal.ring.rotation.set(Math.PI / 2 + Math.sin(rotationAge * 2.8) * 0.27, 0.24 * Math.cos(rotationAge * 2.1), 0);
  }
  const x = WX(M.lx), z = WZ(M.d);
  const bound = alive && M.binding !== null;
  const shock = volcanicShockPulse(T);
  art.barrier.visible = alive && !bound;
  if (art.barrier.visible) {
    const flash = 1 - smoothstep(T.t - M.shieldHitAt, 0, 0.24);
    art.barrier.position.set(x, 1.57, z);
    art.barrier.scale.set(1.17 + flash * 0.10, 1.70, 1.10 + flash * 0.10);
    art.barrier.material.opacity = 0.077 + 0.032 * Math.sin(T.t * 4.3) + flash * 0.29;
  }
  for (const arc of art.arcs) arc.visible = false;
  let count = 0;
  for (const [i, anchor] of art.anchors.entries()) {
    anchor.visible = bound;
    if (!bound) continue;
    const side = i * 2 - 1;
    const endX = x + side * 0.52, endZ = z + 0.10;
    const baseX = x + side * 2.80, baseZ = z + (i ? 1.15 : -1.18);
    anchor.position.set(baseX, 0.18, baseZ);
    if (shock > 0) {
      drawMageShockArc(art.arcs[i], mageArcStart.set(baseX, 0.38, baseZ), mageArcEnd.set(endX, 1.52, endZ),
        0.18, T.t + i, shock);
      drawMageShockArc(art.arcs[i + 2], mageArcStart.set(endX, 1.52, endZ + 0.37),
        mageArcEnd.set(x - side * 0.30, 2.52 - i * 0.43, z + 0.51), 0.02, T.t + 3 + i, shock);
    }
    for (let j = 0; j < 17; j++) {
      const p = (j + 0.5) / 17, taut = Math.sin(p * Math.PI);
      const pulse = Math.sin(T.t * 29 - j * 0.72 + i * 2);
      volcanicArtPoint.set(lerp(baseX, endX, p), lerp(0.37, 1.52, p) - taut * (0.21 + pulse * 0.06), lerp(baseZ, endZ, p));
      volcanicArtDir.set(endX - baseX, 1.15 - 0.21 * Math.PI * Math.cos(p * Math.PI), endZ - baseZ).normalize();
      volcanicInstance.position.copy(volcanicArtPoint);
      volcanicInstance.quaternion.setFromUnitVectors(volcanicUp, volcanicArtDir);
      if (j % 2) volcanicInstance.quaternion.multiply(mageChainTwist);
      volcanicInstance.scale.set(0.104, 0.135, 0.112);
      volcanicInstance.updateMatrix();
      art.links.setMatrixAt(count, volcanicInstance.matrix);
      art.links.setColorAt(count++, volcanicColor.setHex(pulse > 0.25 ? 0xc2f3ff : 0x507dff));
    }
  }
  finishVolcanicInstances(art.links, count);
  const sparkCount = bound && shock > 0 ? art.sparks.instanceMatrix.count : 0;
  for (let i = 0; i < sparkCount; i++) {
    const angle = i * 2.39996 + Math.floor(T.t * 18) * 0.67;
    const span = 0.53 + i % 3 * (0.09 + (1 - shock) * 0.21);
    volcanicArtPoint.set(x + Math.cos(angle) * span, 1.28 + i * 0.127, z + Math.sin(angle) * span);
    const size = (0.035 + i % 3 * 0.013) * shock;
    volcanicInstanceAt(art.sparks, i, volcanicArtPoint, size, size * 1.9, size, i % 3 ? 0x91d9ff : 0xf0fbff);
  }
  finishVolcanicInstances(art.sparks, sparkCount);
}

function groundWarningMaterial(color) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 });
}

function showGroundWarningRing(mesh, x, y, z, radius, progress) {
  const size = radius * (1.18 - progress * 0.18);
  mesh.visible = true;
  mesh.position.set(x, y, z);
  mesh.scale.set(size, 1, size);
  mesh.material.opacity = 0.20 + progress * 0.45;
}

function makeVolcanicWarnings(root) {
  const white = 0xe7f6ff;
  const ring = new THREE.RingGeometry(0.968, 1, 36).rotateX(-Math.PI / 2);
  const circles = Array.from({ length: 13 }, () => volcanicMesh(root, ring, groundWarningMaterial(white), 0, 0, 0));
  const paths = Array.from({ length: 5 }, () => {
    const geometry = new THREE.BufferGeometry();
    const edges = new THREE.BufferAttribute(new Float32Array(24), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', edges);
    geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const material = groundWarningMaterial(white);
    material.side = THREE.DoubleSide;
    const mesh = volcanicMesh(root, geometry, material, 0, 0, 0);
    mesh.frustumCulled = false;
    return { mesh, edges };
  });
  return { circles, paths };
}

function renderVolcanicWarnings(T, art) {
  for (const circle of art.circles) circle.visible = false;
  for (const path of art.paths) path.mesh.visible = false;
  if (T.crossing.death || T.end) return;
  const { clamp } = THREE.MathUtils;
  let circles = 0, paths = 0;
  for (const hazard of T.volcanic.hazards) {
    const age = T.t - hazard.at;
    if (hazard.kind === 'lightning' || hazard.kind === 'sky') {
      const lead = hazard.kind === 'lightning' ? 1.10 : 0.94, left = hazard.time - age;
      if (left <= 0 || left > lead) continue;
      const circle = art.circles[circles++];
      if (circle) showGroundWarningRing(circle, WX(hazard.lx), 0.09, WZ(hazard.d), hazard.radius, 1 - left / lead);
      continue;
    }
    if (age < -0.73 || age >= 0.13) continue;
    const path = art.paths[paths++];
    if (!path) continue;
    const x = WX(hazard.fromLx), z = WZ(hazard.fromD), endX = WX(hazard.lx), endZ = WZ(hazard.d);
    const length = Math.max(0.1, Math.hypot(endX - x, endZ - z)), wave = hazard.kind === 'wave';
    const nx = wave ? 1 : (z - endZ) / length, nz = wave ? 0 : (endX - x) / length;
    const startWidth = wave ? volcanicWaveHalfWidth(0) : hazard.radius;
    const endWidth = wave ? volcanicWaveHalfWidth(1) : hazard.radius;
    const thickness = 0.052;
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1, offset = i * 4;
      const a = side * startWidth, b = side * endWidth;
      path.edges.setXYZ(offset, x + nx * a, 0.085, z + nz * a);
      path.edges.setXYZ(offset + 1, x + nx * (a - side * thickness), 0.085, z + nz * (a - side * thickness));
      path.edges.setXYZ(offset + 2, endX + nx * (b - side * thickness), 0.085, endZ + nz * (b - side * thickness));
      path.edges.setXYZ(offset + 3, endX + nx * b, 0.085, endZ + nz * b);
    }
    path.edges.needsUpdate = true;
    const progress = clamp(1 + age / 0.73, 0, 1), fade = 1 - clamp(age / 0.13, 0, 1);
    path.mesh.material.opacity = (0.28 + progress * 0.42) * fade;
    path.mesh.visible = true;
  }
}

function buildVolcanicArt() {
  const root = new THREE.Group();
  world.add(root);
  const peaks = VOLCANIC_BRIDGE.peaks.map(peak => makeVolcanicPeak(root, peak));
  const gates = VOLCANIC_BRIDGE.gates.map((d, i) => makeVolcanicGate(root, d, i === 1));
  const mage = makeVolcanicMage(root);
  const shield = makeVolcanicShield(root);
  const spellBodies = volatileSpark(root, 1, 32);
  const spellTails = volatileSpark(root, 1, 172);
  const wavePieces = volatileSpark(root, 1, 48);
  const orbRing = new THREE.TorusGeometry(1, 0.035, 6, 32);
  const orbRings = [
    new THREE.MeshBasicMaterial({ color: 0x75deff, transparent: true, opacity: 0.88, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0x7467ff, transparent: true, opacity: 0.73, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false }),
  ];
  const spellOrbs = Array.from({ length: 4 }, () => {
    const group = new THREE.Group();
    root.add(group);
    const halo = volcanicSprite(group, glowTex, 0x3978ff, 0.71);
    halo.scale.set(2.12, 1.39, 1);
    const core = volcanicSprite(group, glowTex, 0xa9f0ff, 0.97);
    core.scale.setScalar(0.83);
    const rings = orbRings.map(mat => volcanicMesh(group, orbRing, mat, 0, 0, 0));
    return { group, halo, core, rings };
  });
  const impactLights = Array.from({ length: 12 }, () => volcanicSprite(root, glowTex, 0x63baff, 0));
  const impactRings = Array.from({ length: 12 }, () => volcanicMesh(root,
    new THREE.RingGeometry(0.80, 1, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0, 0, 0));
  const bolts = Array.from({ length: 2 }, () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const bolt = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: 0xa9e5ff, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending,
    }));
    bolt.frustumCulled = false;
    root.add(bolt);
    return bolt;
  });
  const warnings = makeVolcanicWarnings(root);
  const raid = makeVolcanicRaid(root);
  const warningPlane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const meteorShadows = makeVolcanicFootprints(root, warningPlane, meteorBodies.length, 0xffa33e);
  const eagleWarnings = makeVolcanicFootprints(root, warningPlane, VOLCANIC_BRIDGE.eagleCount, 0xffd279);
  const fissureWarnings = makeVolcanicFootprints(root, warningPlane, 5, 0xff641f);
  const floorWarnings = [...meteorShadows, ...eagleWarnings, ...fissureWarnings];
  return { root, peaks, gates, mage, shield, spellBodies, spellTails, wavePieces, spellOrbs, impactLights,
    impactRings, bolts, warnings, raid, meteorShadows, eagleWarnings, fissureWarnings, floorWarnings };
}
function makeVolcanicFootprints(root, geometry, count, color) {
  return Array.from({ length: count }, () => volcanicMesh(root, geometry, new THREE.ShaderMaterial({
    uniforms: { progress: { value: 0 }, opacity: { value: 0 }, warningColor: { value: new THREE.Color(color) } },
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1,
    vertexShader: `
      varying vec2 warningUV;
      void main() {
        warningUV = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 warningUV;
      uniform float progress, opacity;
      uniform vec3 warningColor;
      void main() {
        float r = length(warningUV);
        float border = smoothstep(.75, .82, r) * (1. - smoothstep(.98, 1., r));
        float outline = smoothstep(.82, .86, r) * (1. - smoothstep(.92, .96, r));
        float remaining = .76 - .53 * progress;
        float moving = 1. - smoothstep(.021, .050, abs(r - remaining));
        float tick = 1. - smoothstep(.033, .081, min(abs(warningUV.x), abs(warningUV.y)));
        float notches = tick * smoothstep(.68, .74, r) * (1. - smoothstep(.83, .88, r));
        float ink = clamp(outline + notches * .83 + moving * .61, 0., 1.);
        float fill = (1. - smoothstep(.91, .98, r)) * (.13 + .16 * progress);
        vec3 edgeColor = mix(warningColor, vec3(1., .94, .84), .22 + .13 * progress);
        gl_FragColor = vec4(mix(warningColor * .11, edgeColor, ink),
          opacity * clamp(max(fill, border * .72) + ink * .57, 0., 1.));
        #include <colorspace_fragment>
      }`,
  }), 0, 0, 0));
}
function setVolcanicFootprint(mesh, lx, d, radius, progress, opacity) {
  mesh.visible = true;
  // Keep the marker readable through translucent water, fire and lava on the floor.
  mesh.renderOrder = 3;
  mesh.position.set(WX(lx), 0.049, WZ(d));
  mesh.scale.set(radius, 1, radius);
  mesh.material.uniforms.progress.value = progress;
  mesh.material.uniforms.opacity.value = opacity;
}

function cloneVolcanicMount(rig, group) {
  const actor = rig.root.clone(true), originals = [], copies = [];
  rig.root.traverse(object => originals.push(object));
  actor.traverse(object => copies.push(object));
  const clones = new Map(originals.map((object, index) => [object, copies[index]]));
  const materials = [];
  for (const { sm, ims } of rig.parts) {
    if (!sm) continue;
    const skin = clones.get(sm);
    skin.bind(new THREE.Skeleton(sm.skeleton.bones.map(bone => clones.get(bone)), sm.skeleton.boneInverses), sm.bindMatrix);
    skin.material = ims[0][0].material.clone();
    materials.push({ material: skin.material, emissive: skin.material.emissive.clone() });
    skin.castShadow = true;
    skin.frustumCulled = false;
  }
  const normalized = new THREE.Group();
  normalized.matrixAutoUpdate = false;
  normalized.matrix.copy(rig.norm);
  normalized.add(actor);
  group.add(normalized);
  const bones = Object.fromEntries(Object.entries(rig.bones).map(([name, bone]) => [name, clones.get(bone)]));
  return { actor, bones, materials };
}

function makeVolcanicRaid(root) {
  const leather = new THREE.MeshStandardMaterial({ color: 0x452416, roughness: 0.92 });
  const blanket = new THREE.MeshStandardMaterial({ color: 0x722e23, roughness: 0.94 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x98663e, roughness: 0.64, metalness: 0.31 });
  const bowGeometry = mBow();
  const fallenBow = bowGeometry.clone();
  bowGeometry.groups = bowGeometry.groups.filter(group => group.materialIndex !== 2);
  const bowMaterials = archerGearMaterials();
  const cord = new THREE.MeshStandardMaterial({ color: 0xf0d39c, roughness: 0.86 });
  const dim = new THREE.MeshBasicMaterial({ map: glowTex, color: 0x2a1917, depthWrite: false, transparent: true, opacity: 0.53 });
  const shadowGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const pairs = VOLCANIC_RIDERS.lanes.map(() => {
    const group = new THREE.Group(), seat = new THREE.Group(), mountGroup = new THREE.Group();
    const saddleFrame = new THREE.Group(), saddle = new THREE.Group();
    root.add(group, saddleFrame); group.add(seat, mountGroup); saddleFrame.add(saddle);
    mountGroup.scale.setScalar(VOLCANIC_RIDERS.mountScale);
    saddleFrame.scale.setScalar(VOLCANIC_RIDERS.mountScale);
    const shadow = volcanicMesh(root, shadowGeometry, dim, 0, 0.043, 0, 1.68, 1, 3);
    saddle.scale.setScalar(1 / VOLCANIC_RIDERS.mountScale);
    volcanicMesh(saddle, G.sph, leather, 0, -0.24, -0.04, 0.62, 0.32, 0.76);
    volcanicMesh(saddle, G.sph, bronze, 0, -0.10, -0.42, 0.50, 0.12, 0.12);
    for (const side of [-1, 1]) {
      const flap = volcanicMesh(saddle, G.box, blanket, side * 0.51, -0.48, -0.04, 0.085, 0.67, 0.78);
      flap.rotation.z = side * 0.48;
      const border = volcanicMesh(saddle, G.box, bronze, side * 0.65, -0.77, -0.04, 0.095, 0.045, 0.78);
      border.rotation.z = flap.rotation.z;
    }
    const bow = volcanicMesh(seat, bowGeometry, bowMaterials, 0, 0, 0, 0.67, 0.67, 0.67);
    const strings = [-1, 1].map(() => volcanicMesh(seat, G.cyl, cord, 0, 0, 0));
    const spark = volcanicSprite(seat, glowTex, 0xff8a2b, 0);
    return { group, seat, mountGroup, saddleFrame, saddle, shadow, bow, strings, spark };
  });
  const wood = new THREE.MeshBasicMaterial({ color: 0x996546 });
  const hot = new THREE.MeshBasicMaterial({ color: 0xffdf89, toneMapped: false });
  const warnings = makeVolcanicFootprints(root, shadowGeometry, pairs.length, 0xff791d);
  const flights = warnings.map(warning => {
    const arrow = new THREE.Group();
    root.add(arrow);
    volcanicMesh(arrow, G.cyl, wood, 0, -0.47, 0, 0.045, 1.00, 0.045);
    volcanicMesh(arrow, G.cone, hot, 0, 0, 0, 0.125, 0.24, 0.125);
    volcanicMesh(arrow, G.box, bronze, 0, -0.87, 0, 0.19, 0.22, 0.035);
    volcanicMesh(arrow, G.box, bronze, 0, -0.87, 0, 0.035, 0.22, 0.19);
    volcanicSprite(arrow, glowTex, 0xffa136, 0.91).scale.setScalar(1.18);
    const tail = Array.from({ length: 6 }, (_, i) => volcanicSprite(root, glowTex, i < 2 ? 0xffa32f : 0xf9591c, 0));
    return { warning, arrow, tail };
  });
  return { pairs, flights, ready: false, root, fallen: [], fallenBow, bowMaterials };
}

function prepareVolcanicRaid(art) {
  const elephant = RIGS.find(rig => rig.spec.crowd === 'elephant');
  const orc = RIGS.find(rig => rig.spec.unifiedOrc && rig.spec.animatedSaddle);
  if (!elephant || !orc) return;
  art.orc = orc;
  for (const model of art.pairs) {
    model.mount = cloneVolcanicMount(elephant, model.mountGroup);
    const { actor } = model.mount;
    model.mixer = new THREE.AnimationMixer(actor);
    model.walk = model.mixer.clipAction(elephant.act.Walk.getClip()).play();
    model.walk.paused = true;
    model.rider = cloneVolcanicMount(orc, model.seat);
    const { bones } = model.rider;
    for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
      aimBone(bones[side + 'UpLeg'], bones[side + 'Leg'], sign * 0.86, -0.45, 0.46);
      aimBone(bones[side + 'Leg'], bones[side + 'Foot'], sign * 0.52, -0.83, 0.05);
    }
    const fingers = {};
    for (const [name, bone] of Object.entries(bones)) {
      if (name.startsWith('LeftHand')) fingers[name.replace('Left', 'Right')] = bone;
    }
    weaponFingerPose(fingers, AXE_FINGERS);
    model.armRest = Object.entries(bones).filter(([name]) => /^(Left|Right)(Arm|ForeArm|Hand)$/.test(name))
      .map(([, bone]) => [bone, bone.quaternion.clone()]);
  }
  art.ready = true;
}

const riderShoulder = new THREE.Vector3(), riderReach = new THREE.Vector3(), riderBend = new THREE.Vector3();
const riderElbow = new THREE.Vector3(), riderWrist = new THREE.Vector3(), riderNock = new THREE.Vector3();
const riderDirection = new THREE.Vector3(), riderBand = new THREE.Vector3();
function aimVolcanicRiderArm(bones, side, sign, target) {
  const arm = bones[side + 'Arm'], elbow = bones[side + 'ForeArm'], hand = bones[side + 'Hand'];
  arm.getWorldPosition(riderShoulder);
  elbow.getWorldPosition(riderElbow);
  hand.getWorldPosition(riderWrist);
  const a = riderShoulder.distanceTo(riderElbow), b = riderElbow.distanceTo(riderWrist);
  riderReach.subVectors(target, riderShoulder);
  const distance = THREE.MathUtils.clamp(riderReach.length(), Math.abs(a - b) + 0.0001, a + b - 0.0001);
  riderReach.normalize();
  riderBend.set(sign * 0.76, -0.65, -0.23).addScaledVector(riderReach, -riderBend.dot(riderReach)).normalize();
  const along = (distance ** 2 + a ** 2 - b ** 2) / (2 * distance);
  riderElbow.copy(riderReach).multiplyScalar(along).addScaledVector(riderBend, Math.sqrt(Math.max(0, a ** 2 - along ** 2)));
  aimBone(arm, elbow, riderElbow.x, riderElbow.y, riderElbow.z);
  riderWrist.copy(riderReach).multiplyScalar(distance).sub(riderElbow);
  aimBone(elbow, hand, riderWrist.x, riderWrist.y, riderWrist.z);
}

function renderVolcanicRider(T, pair, model, shot) {
  const { clamp, smoothstep } = THREE.MathUtils;
  const { group, seat, mountGroup, bow, strings, spark } = model;
  group.position.set(WX(pair.lx), 0, WZ(pair.d));
  group.rotation.y = pair.yaw;
  mountGroup.visible = true;
  model.walk.setEffectiveWeight(pair.motion);
  model.walk.time = (pair.walk * 1.4 + pair.rank * 0.24) % model.walk.getClip().duration;
  model.mixer.update(0);
  seat.position.set(0, volcanicRiderSeatHeight(pair), VOLCANIC_RIDERS.seatZ);
  const glow = (1 - smoothstep(T.t - pair.hitAt, 0.012, 0.17)) * 0.53;
  for (const { material, emissive } of [...model.mount.materials, ...model.rider.materials]) {
    material.emissive.copy(emissive);
    material.emissive.r += glow;
    material.emissive.g += glow * 0.38;
  }
  const aiming = Boolean(shot);
  const draw = aiming ? smoothstep(T.t - shot.at, 0, 0.47) * (1 - smoothstep(T.t - shot.release, 0.03, 0.24)) : 0;
  volcanicRiderBowOffset(draw, bow.position);
  const pitch = aiming ? Math.atan2(shot.end.x - WX(pair.lx), Math.max(1, shot.end.z - WZ(pair.d))) - pair.yaw : 0;
  bow.rotation.set(-0.10, 1.24 + draw * 0.26 + clamp(pitch, -0.64, 0.64) * draw, 0.18 * (1 - draw));
  group.updateMatrixWorld(true);
  for (const [bone, rest] of model.armRest) bone.quaternion.copy(rest);
  const { bones } = model.rider;
  riderNock.copy(bow.position).add(riderBand.set(-0.014, -0.045, -0.043));
  aimVolcanicRiderArm(bones, 'Left', 1, seat.localToWorld(riderNock));
  if (aiming) {
    riderNock.set(0.13 + draw * 0.24, -0.027, 0).applyMatrix4(bow.matrix);
    aimVolcanicRiderArm(bones, 'Right', -1, seat.localToWorld(riderNock));
  }
  riderNock.set(BOW_TIP.x + draw * 0.40, 0, 0).applyMatrix4(bow.matrix);
  if (aiming && draw > 0.05) {
    bones.RightHand.getWorldPosition(riderWrist);
    riderNock.lerp(seat.worldToLocal(riderWrist), draw * 0.71);
  }
  for (const [i, string] of strings.entries()) {
    riderBand.set(BOW_TIP.x, (i ? 1 : -1) * BOW_TIP.y, 0).applyMatrix4(bow.matrix);
    string.position.copy(riderNock).lerp(riderBand, 0.5);
    riderDirection.subVectors(riderBand, riderNock);
    string.scale.set(0.014, riderDirection.length(), 0.014);
    string.quaternion.setFromUnitVectors(volcanicUp, riderDirection.normalize());
  }
  spark.visible = aiming && !shot.start && draw > 0.12;
  if (spark.visible) {
    spark.position.copy(bow.position);
    spark.scale.setScalar(0.57 + 0.34 * draw);
    spark.material.opacity = 0.82 * draw;
  }
}

function renderVolcanicRiderFalls(T, raid, art) {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const { offSaddle, hold, sink } = VOLCANIC_RIDER_FALL;
  for (const corpse of art.fallen) corpse.group.visible = false;
  if (!art.ready) return;
  const active = raid.fallen.filter(pair => T.t - pair.deadAt < volcanicRiderFallEnd());
  for (const pair of active) {
    let corpse = art.fallen.find(actor => actor.subject === pair);
    if (!corpse) {
      corpse = art.fallen.find(actor => !active.includes(actor.subject));
      if (!corpse) {
        const group = new THREE.Group();
        group.name = 'Orco arquero caído';
        art.root.add(group);
        const rider = cloneVolcanicMount(art.orc, group);
        const mixer = new THREE.AnimationMixer(rider.actor);
        const death = mixer.clipAction(orcArcherClip(rider.bones, 'death'));
        const bow = volcanicMesh(group, art.fallenBow, art.bowMaterials, 0, 0, 0, 0.67, 0.67, 0.67);
        corpse = { group, rider, mixer, death, bow };
        art.fallen.push(corpse);
      }
      corpse.death.stop();
      const mounted = art.pairs[pair.slot].rider.bones;
      for (const [name, bone] of Object.entries(corpse.rider.bones)) {
        bone.position.copy(mounted[name].position);
        bone.quaternion.copy(mounted[name].quaternion);
      }
      corpse.death.reset().play();
      corpse.death.paused = true;
      corpse.subject = pair;
    }
    const { group, death, rider, bow } = corpse;
    const duration = death.getClip().duration;
    const age = T.t - pair.deadAt;
    const slide = smoothstep(age, 0.02, offSaddle);
    const drop = clamp(age / offSaddle, 0, 1);
    const groundAge = age - offSaddle;
    const settle = smoothstep(groundAge, duration + hold, duration + hold + sink);
    // The mounted rig is centered on the hips. Restore its standing floor as the rider lands.
    const floor = -art.orc.norm.elements[13];
    const side = -pair.fall.side;
    riderBand.set(side * slide * 2.62, lerp(volcanicRiderSeatHeight(pair), floor, drop ** 2) - 0.94 * settle,
      lerp(VOLCANIC_RIDERS.seatZ, 1.88, slide)).applyAxisAngle(volcanicRiderUp, pair.yaw);
    group.position.set(WX(pair.lx) + riderBand.x, riderBand.y, WZ(pair.d) + riderBand.z);
    group.rotation.set(-0.23 * Math.sin(Math.PI * drop), pair.yaw + side * slide * 0.17,
      -side * 0.72 * Math.sin(Math.PI * drop), 'YXZ');
    group.visible = true;
    death.time = clamp(groundAge, 0, duration - 1e-5);
    death.setEffectiveWeight(smoothstep(age, 0.02, offSaddle));
    corpse.mixer.update(0);
    group.worldToLocal(rider.bones.LeftHand.getWorldPosition(riderWrist));
    bow.position.copy(riderWrist);
    bow.rotation.set(-0.2, Math.PI * 0.5, lerp(0.14, 1.46, smoothstep(groundAge, 0.3, duration)));
  }
}

function renderVolcanicRiderSaddle(pair, model) {
  const { saddle, saddleFrame, shadow } = model;
  const fall = pair.fall, scale = VOLCANIC_RIDERS.mountScale;
  saddle.position.set(0, volcanicRiderSeatHeight(pair) / scale, VOLCANIC_RIDERS.seatZ / scale);
  if (fall) {
    const poses = enemyFallPoses.elephant;
    const progress = Math.min(1, fall.age / fall.motion);
    const pose = poses[Math.round(progress * (poses.length - 1))];
    const settled = THREE.MathUtils.smoothstep(progress, 0, 1);
    fallenAnimalPosition(fall, pose, scale, settled, saddleFrame.position);
    saddleFrame.rotation.set(pose.pitch, fall.yaw, fall.side * pose.roll, 'YXZ');
  } else {
    saddleFrame.position.set(WX(pair.lx), 0, WZ(pair.d));
    saddleFrame.rotation.set(0, pair.yaw, 0);
  }
  shadow.position.set(saddleFrame.position.x, 0.043, saddleFrame.position.z);
}

function renderVolcanicRiderShot(T, shot, art) {
  const { warning, arrow, tail } = art;
  warning.visible = Boolean(shot);
  arrow.visible = Boolean(shot?.start);
  for (const sprite of tail) sprite.visible = false;
  if (!shot) return;
  const until = shot.release + (shot.flight ?? 0.59);
  const progress = THREE.MathUtils.clamp((T.t - shot.at) / (until - shot.at), 0, 1);
  setVolcanicFootprint(warning, shot.lx, shot.d, VOLCANIC_RIDERS.impactRadius * 1.04, progress, 0.92);
  if (!shot.start) return;
  volcanicRiderArrow(shot, T.t, arrow.position);
  volcanicRiderArrow(shot, T.t - 0.015, riderBand);
  if (arrow.position.distanceToSquared(riderBand) > 1e-6) {
    arrow.quaternion.setFromUnitVectors(volcanicUp, riderDirection.subVectors(arrow.position, riderBand).normalize());
  } else arrow.quaternion.setFromUnitVectors(volcanicUp, riderDirection.subVectors(shot.end, shot.start).normalize());
  for (const [i, sprite] of tail.entries()) {
    const time = T.t - (i + 1) * 0.019;
    if (time < shot.release) break;
    sprite.visible = true;
    volcanicRiderArrow(shot, time, sprite.position);
    sprite.position.y += i * 0.031;
    const life = 1 - i / tail.length;
    sprite.scale.setScalar((0.49 + i * 0.057) * (0.93 + 0.10 * Math.sin(i * 4 + T.t * 40)));
    sprite.material.opacity = life * 0.82;
  }
}

function renderVolcanicRaid(T, art) {
  const raid = T.volcanic.riders;
  if (raid.pairs.length && !art.ready) prepareVolcanicRaid(art);
  for (const [slot, model] of art.pairs.entries()) {
    const pair = raid.pairs[slot], fall = pair?.fall;
    const shot = !T.crossing.death && !T.end ? raid.shots.find(arrow => arrow.pair === pair) : null;
    const ready = art.ready && Boolean(pair);
    model.group.visible = ready && !fall;
    model.mountGroup.visible = model.group.visible;
    model.saddleFrame.visible = model.shadow.visible = ready && (!fall || fall.age < fall.fadeAt);
    if (model.group.visible) renderVolcanicRider(T, pair, model, shot);
    if (model.saddleFrame.visible) renderVolcanicRiderSaddle(pair, model);
    renderVolcanicRiderShot(T, shot, art.flights[slot]);
  }
  renderVolcanicRiderFalls(T, raid, art);
}
function renderVolcanicDanger(T, art) {
  const V = T.volcanic, C = T.crossing;
  for (const mesh of art.floorWarnings) mesh.visible = false;
  if (T.end || C.death || V.cinematicAt !== null || V.mage.deadAt !== null) return;
  const meteorZone = V.gates[0].openedAt === null;
  if (meteorZone) for (const [i, meteor] of T.meteors.entries()) {
    const marker = art.meteorShadows[i];
    const progress = meteor.age / meteor.flight;
    if (!marker || meteor.scenic || progress < 0.16 || progress >= 1) continue;
    const warning = THREE.MathUtils.smoothstep(progress, 0.16, 0.94);
    const visible = THREE.MathUtils.smoothstep(progress, .16, .24);
    setVolcanicFootprint(marker, meteor.lx, meteor.d, VOLCANIC_METEORS.impactRadius, warning, visible * (0.73 + 0.25 * warning));
  }
  for (const eagle of T.ents) {
    if (!eagle.dive || eagle.dead || eagle.kind !== 'forestEagle') continue;
    const age = T.t - eagle.dive.at, marker = art.eagleWarnings[eagle.index];
    if (!marker || age < 0.06 || age >= VOLCANIC_EAGLE_DIVE.strikeAt) continue;
    const p = THREE.MathUtils.clamp(age / VOLCANIC_EAGLE_DIVE.strikeAt, 0, 1);
    setVolcanicFootprint(marker, eagle.dive.targetLx, eagle.dive.targetD, 1.27, p, 0.40 + 0.44 * p);
  }
  let used = 0;
  if (meteorZone) for (const crack of V.fissures) {
    if (used >= art.fissureWarnings.length) break;
    const age = T.t - crack.at;
    if (age < VOLCANIC_METEORS.heatDelay || age >= VOLCANIC_METEORS.heatTime || Math.abs(crack.d - C.d) > 52) continue;
    const energy = 1 - THREE.MathUtils.smoothstep(age, VOLCANIC_METEORS.heatTime - 0.48, VOLCANIC_METEORS.heatTime);
    setVolcanicFootprint(art.fissureWarnings[used++], crack.lx, crack.d, VOLCANIC_METEORS.fissureRadius, 1, energy * 0.46);
  }
}
const volcanicSpellSide = new THREE.Vector3(), volcanicSpellNormal = new THREE.Vector3();
function renderVolcanicSpells(T, art) {
  const V = T.volcanic;
  let bodies = 0, tails = 0, waves = 0, orbs = 0;
  for (const orb of art.spellOrbs) orb.group.visible = false;
  for (const item of V.hazards) {
    const age = T.t - item.at;
    if (age < 0) continue;
    const p = Math.min(1, age / item.time);
    if (item.kind === 'lightning') continue;
    if (item.kind === 'wave') {
      const q = volcanicSpellPoint(item, p, volcanicArtTail), width = volcanicWaveHalfWidth(p);
      const segments = 15;
      for (let j = 0; j < segments && waves < art.wavePieces.instanceMatrix.count; j++) {
        const arc = j / (segments - 1) * 2 - 1, glow = 0.48 + 0.26 * Math.sin(T.t * 19 + j * 0.48);
        volcanicArtPoint.set(q.x + width * arc, 0.22 + (1 - arc ** 2) * 0.27, q.z + arc ** 2 * 0.90);
        volcanicArtDir.set(1, 0, arc * 1.80 / width).normalize();
        const taper = 0.56 + (1 - arc ** 2) * 0.44;
        volcanicInstanceAt(art.wavePieces, waves++, volcanicArtPoint, 0.16 * glow, width * 0.11 * taper, 0.19,
          j % 3 ? 0x3279ff : 0xb7ebff, volcanicArtDir);
      }
      continue;
    }
    if (bodies >= art.spellBodies.instanceMatrix.count) continue;
    const orb = item.kind === 'orb', blade = item.kind === 'blade';
    const radius = orb ? 0.24 : blade ? 0.20 : 0.084;
    const q = volcanicSpellPoint(item, p, volcanicArtPoint);
    volcanicSpellPoint(item, p - 0.02, volcanicArtTail);
    volcanicArtDir.subVectors(q, volcanicArtTail).normalize();
    volcanicInstanceAt(art.spellBodies, bodies++, q, radius, orb ? radius * 1.20 : blade ? 1.10 : 0.57,
      blade ? 0.44 : radius, orb ? 0x65b9f1 : blade ? 0x826cff : 0xc7f5ff, volcanicArtDir);
    if (orb && orbs < art.spellOrbs.length) {
      const visual = art.spellOrbs[orbs++], spin = age * 11;
      visual.group.visible = true;
      visual.group.position.copy(q);
      visual.group.scale.setScalar(0.75 + 0.13 * Math.sin(age * 25) + p * 0.23);
      visual.halo.material.rotation = spin * 0.35;
      visual.halo.material.opacity = 0.44;
      visual.core.material.color.setHex(0x7bd1fc);
      visual.core.material.opacity = 0.63 + 0.10 * Math.sin(age * 31);
      visual.rings[0].rotation.set(spin * 1.06, spin * 0.63, 0);
      visual.rings[1].rotation.set(1.18 + spin * 0.61, -spin, spin * 0.42);
      visual.rings[0].scale.setScalar(0.57);
      visual.rings[1].scale.setScalar(0.70);
    }
    volcanicSpellSide.crossVectors(volcanicArtDir, volcanicUp).normalize();
    volcanicSpellNormal.crossVectors(volcanicSpellSide, volcanicArtDir).normalize();
    const steps = orb ? (MOBILE ? 12 : 16) : blade ? 12 : 8;
    for (let i = 0; i < steps && tails < art.spellTails.instanceMatrix.count; i++) {
      const phase = i / steps, behind = p - phase * (orb ? 0.56 : 0.26);
      if (behind < 0) continue;
      const pos = volcanicSpellPoint(item, behind, volcanicArtPoint);
      const turn = i * (orb ? 1.29 : 2.399963) + T.t * 19;
      const spread = (orb ? 0.48 : blade ? 0.46 : 0.14) * (0.62 + 0.38 * phase);
      pos.addScaledVector(volcanicSpellSide, Math.cos(turn) * spread);
      pos.addScaledVector(volcanicSpellNormal, Math.sin(turn) * spread);
      const width = radius * (orb ? 0.73 : 1) * (1 - phase * 0.85);
      volcanicInstanceAt(art.spellTails, tails++, pos, width, width * (orb ? 2.6 : 4.1), width,
        orb ? i % 4 === 0 ? 0xc6f9ff : i % 2 ? 0x5544ed : 0x1a63ff : blade ? 0x7a63fa : 0x318eff, volcanicArtDir);
    }
  }
  finishVolcanicInstances(art.spellBodies, bodies);
  finishVolcanicInstances(art.spellTails, tails);
  finishVolcanicInstances(art.wavePieces, waves);
  renderVolcanicDanger(T, art);

  let boltCount = 0;
  for (const bolt of art.bolts) bolt.visible = false;
  for (const [i, halo] of art.impactLights.entries()) {
    const hit = V.impacts.at(-i - 1), ring = art.impactRings[i];
    const age = hit ? T.t - hit.at : Infinity;
    halo.visible = age < 0.90;
    ring.visible = age < 0.64 && hit.size >= 1.1;
    if (!halo.visible) continue;
    const x = WX(hit.lx), y = hit.h, z = WZ(hit.d), fire = hit.kind === 'fire';
    halo.position.set(x, y + age * 0.42, z);
    halo.scale.setScalar(hit.size * (2.6 + age * 5));
    halo.material.color.setHex(fire ? 0xff962c : 0x52a5ff);
    halo.material.opacity = (1 - age / 0.90) ** 3 * 0.89;
    if (ring.visible) {
      ring.position.set(x, Math.max(0.06, y * 0.52), z);
      ring.scale.setScalar(hit.size * (0.32 + age * 2.05));
      ring.material.color.setHex(fire ? 0xff7c32 : 0x73bbff);
      ring.material.opacity = (1 - age / 0.64) ** 2 * 0.52;
    }
    if (hit.kind === 'bolt' && age < 0.33 && boltCount < art.bolts.length) {
      const bolt = art.bolts[boltCount++];
      bolt.visible = true;
      const data = bolt.geometry.attributes.position;
      let prevX = x, prevY = 0.15, prevZ = z;
      for (let j = 0; j < 12; j++) {
        const step = (j + 1) / 12, drift = Math.sin(j * 2.4 + Math.floor(age * 21)) * (0.42 + step * 1.8);
        data.setXYZ(j * 2, prevX, prevY, prevZ);
        prevX = x + drift; prevY = step * 31.0; prevZ = z - step * 9.5 + Math.cos(j * 3.9) * step;
        data.setXYZ(j * 2 + 1, prevX, prevY, prevZ);
        if (j % 2 === 0) {
          const k = 24 + j;
          data.setXYZ(k, prevX, prevY, prevZ);
          data.setXYZ(k + 1, prevX + Math.sin(j * 2.4) * (0.8 + step * 3), prevY - 2.3, prevZ + 0.55);
        }
      }
      data.needsUpdate = true;
      bolt.material.opacity = Math.max(0.18, 1 - age * 2.8);
    }
  }
}

function renderVolcanicBridge(T) {
  if (!T.volcanic) {
    if (volcanicArt) volcanicArt.root.visible = false;
    return;
  }
  const art = volcanicArt ??= buildVolcanicArt();
  art.root.visible = true;
  for (const [i, peak] of art.peaks.entries()) {
    peak.group.visible = T.crossing.d < FOREST_BRIDGE_END - 66;
    if (peak.group.visible) updateVolcanicPeak(peak, T, i);
  }
  for (const [i, gate] of art.gates.entries()) renderVolcanicGate(T, T.volcanic.gates[i], gate);
  renderVolcanicMage(T, art.mage);
  renderVolcanicShield(T, art.shield);
  renderVolcanicWarnings(T, art.warnings);
  renderVolcanicRaid(T, art.raid);
  renderVolcanicSpells(T, art);
}
