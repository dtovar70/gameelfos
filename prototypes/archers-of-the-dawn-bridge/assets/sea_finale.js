const SEA_BOARD = { deck: 4.20, shipScale: 52, beamScale: 1.62, rampHalf: 1.68, rampLanding: 19, deckHalf: 9.42, railingInset: 0.77,
  stern: 44, bow: 46, reveal: 7.35, emergence: 4.45 };
const SEA_BANNERS = ['divine', 'fire', 'blast', 'superBlast', 'skyArrows'];
const SEA_LABEL = { divine: 'RAYO', fire: 'FLECHAS DE FUEGO', blast: 'EXPLOSIVAS', superBlast: 'SÚPER EXPLOSIVAS', skyArrows: 'FLECHAS DEL CIELO' };
const SEA_GUARDIANS = [
  { x: 4.8, d: 28, health: 25, tint: 0x9bc9d9, bar: '#60bed2' },
  { x: -6.2, d: 28, health: 24, tint: 0xafd998, bar: '#91c57a' },
  { x: 6.4, d: 35, health: 27, tint: 0xbda7e7, bar: '#b99ce1' },
  { x: -5.2, d: 38, health: 29, tint: 0xe7ab8b, bar: '#dca681' },
  { x: 6.8, d: 17, health: 27, tint: 0x82dfd3, bar: '#69ceb7' },
  { x: -6.7, d: 12, health: 30, tint: 0xdc9aab, bar: '#d681a5' },
];
const SEA_GUARDIAN_ENTRY_TIME = 2.63;
const SEA_SQUID_WAVE = { warning: 1.15, travel: 1.53, finish: 3.05, halfDepth: 1.94, halfWidth: 1.29 };
const SEA_SQUID_SLAM = { length: 2.76, impacts: [1.36, 2.05], radius: 1.73 };
const SEA_GUARDIAN_MOVES = {
  leap: { length: 2.04, impact: 1.28, radius: 1.91, range: 7.8, color: 0xffb582, cue: 'Salto pesado · sal del círculo' },
  water: { length: 2.25, launch: 0.62, impact: 1.55, radius: 1.50, range: 17.5, color: 0x94daf4, cue: 'Chorro de agua · sal del círculo' },
  spines: { length: 1.82, impact: 0.94, radius: 3.28, range: 3.76, color: 0xa8e8ce, cue: 'Espinas · aléjate del monstruo' },
  spikeRain: { length: 2.42, launch: 0.63, impact: 1.78, radius: 1.37, range: 12.9, color: 0xfac2ff, cue: 'Lluvia de espinas · sal de las marcas' },
};
const SEA_GUARDIAN_ORDER = Object.keys(SEA_GUARDIAN_MOVES);
const SEA_GUARDIAN_ATTACK_LIMIT = 3;
const SEA_GUARDIAN_ATTACK_GAP = 0.78;
const SEA_GUARDIAN_WATER_GAP = 6.8;
const SEA_OCTOPUS_MOVES = ['tentacle', 'deluge', 'double', 'surf', 'sweep', 'cross'];
const SEA_OCTOPUS_FINALE = ['cross', 'deluge', 'double', 'sweep', 'surf', 'tentacle'];
const SEA_OCTOPUS_TIMES = { tentacle: 1.72, deluge: 3.65, double: 2.42, surf: 3.13, sweep: 2.65, cross: 2.48 };
const SEA_WATER_IMPACT = 0.88;
const SEA_WAVE_TIME = 2.10;
const SEA_VICTORY_TIME = 7.8;
const SEA_VICTORY_TEXT = 'Has salvado la tierra élfica';
const SEA_VICTORY_PACK = [
  { x: -4.85, depth: 19, delay: 0.00 }, { x: -1.65, depth: 23, delay: 0.18 },
  { x: 1.60, depth: 19, delay: 0.36 }, { x: 4.48, depth: 16, delay: 0.57 },
];
let seaMusic = null, seaAudioDecode = null;
function preloadSeaAudio() {
  if (!audio || seaAudioDecode || !window.SEA_RECORDINGS) return;
  seaAudioDecode = Promise.all(Object.entries(window.SEA_RECORDINGS).map(async ([name, encoded]) => {
    try { audio.clips[name] = await audio.ac.decodeAudioData(glbBuffer(encoded)); }
    catch (error) { console.warn(`Sea audio ${name} did not load`, error); }
  }));
}
function stopSeaMusic() {
  if (!seaMusic) return;
  const { source, gain, victory, started, offset } = seaMusic;
  seaMusic = null;
  const now = audio.ac.currentTime;
  if (victory) victory.victoryMusicOffset = offset + now - started;
  gain.gain.setTargetAtTime(0, now, 0.075);
  source.stop(now + 0.32);
}
function updateSeaMusic(T) {
  const S = T.sea;
  const inBattle = scene === 'crossing' && S?.boardedAt != null && !T.end;
  const reunion = T.refuge?.journey;
  const finish = scene === 'crossing' || scene === 'results';
  const victory = finish ? S?.wonAt != null ? S : reunion?.phase === 'reunion' ? reunion : null : null;
  const name = victory ? 'seaVictory' : inBattle ? 'seaBattle' : null;
  if (!name || document.hidden || muted) { stopSeaMusic(); return; }
  if (seaMusic?.name === name && seaMusic.victory === victory) return;
  stopSeaMusic();
  const clip = audio?.clips[name];
  if (!clip || !audio.out || audio.ac.state !== 'running' || (victory && victory.victoryMusicOffset >= clip.duration)) return;
  const { ac } = audio, source = ac.createBufferSource(), gain = ac.createGain(), now = ac.currentTime;
  const offset = victory ? victory.victoryMusicOffset : (T.t - S.boardedAt) % clip.duration;
  source.buffer = clip; source.loop = !victory;
  source.connect(gain).connect(audio.out);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(victory ? 0.88 : 0.48, now + (reunion === victory ? .78 : victory ? .16 : .60));
  source.onended = () => {
    if (seaMusic?.source === source) {
      seaMusic = null;
      if (victory) victory.victoryMusicOffset = clip.duration;
    }
    source.disconnect(); gain.disconnect();
  };
  source.start(now, offset);
  seaMusic = { name, source, gain, victory, started: now, offset };
}
function seaSound(name, volume, rate = 1) {
  const clip = audio?.clips[name];
  if (clip && audio.out && !muted && !document.hidden) playSample(clip, volume, 0, rate);
}
function seaCenter() { return FOREST_BRIDGE_END + 105; }
function seaBoardDepth() { return seaCenter() - SEA_BOARD.stern; }
function seaFrontDepth() { return seaCenter() + SEA_BOARD.bow; }
function seaRailReach() { return (SEA_BOARD.deckHalf - SEA_BOARD.railingInset) / BWW; }
function seaRampProgress(d) {
  return THREE.MathUtils.smoothstep(d, FOREST_BRIDGE_END, seaBoardDepth() - SEA_BOARD.rampLanding);
}

function initializeSeaFinale(T) {
  const center = seaCenter();
  T.sea = {
    boardedAt: null, cinematic: null, battle: null,
    guardians: SEA_GUARDIANS.map(({ x, d, health }, index) => ({ type: 'guardian', index, lx: x / BWW, d: center + d,
      hp: health, max: health, arrivedAt: null, next: Infinity, retreatUntil: 0, flash: -Infinity, dead: null,
      move: null, walking: false, travel: 0, yaw: 0.25, nextMove: index % SEA_GUARDIAN_ORDER.length, lastAttack: null })),
    guardianStrikeAt: 0, guardianTurn: 0, guardianLastAttack: null, guardianWaterAt: 0,
    squid: { d: center - 28, move: null, next: Infinity, sequence: 0, retreatAt: null },
    octopus: { type: 'octopus', lx: 0, d: center + 92, hp: 50, max: 50, at: null, next: Infinity,
      flash: -Infinity, dead: null, move: null, sequence: 0, enragedAt: null },
    banners: SEA_BANNERS.map((runeReward, i) => ({ type: 'seaBanner', runeReward, divine: runeReward === 'divine',
      lx: (i % 2 ? -1 : 1) * (6.35 + (i === 4 ? 0.55 : 0)) / BWW, d: center + [-16, -16, 15, 15, 37][i],
      hw: 0.16, flash: 0, hitAt: null })),
    ammo: { fire: 0, blast: 0, superBlast: 0 }, splashes: [], specials: [], graceUntil: 0, strainAt: -Infinity,
    wonAt: null, victoryMusicOffset: 0, victorySpot: null,
    packRunOffsets: SEA_VICTORY_PACK.map((_, index) => index * 0.19),
  };
}
function seaForwardLimit(T) {
  if (seaOnDeck(T)) return seaFrontDepth() - 2.5;
  return Math.abs(WX(T.px)) <= SEA_BOARD.rampHalf ? seaBoardDepth() + 0.4 : FOREST_BRIDGE_END - 0.55;
}
function seaMovementReach(T) {
  if (seaOnDeck(T)) return seaRailReach();
  if (T.crossing.d > FOREST_BRIDGE_END - 0.47) return SEA_BOARD.rampHalf / BWW;
  return FOREST_BRIDGE_LANE - 0.12;
}
function seaMotion(T) {
  const S = T.sea, t = T.t, age = S.boardedAt === null ? -1 : t - S.boardedAt;
  const calm = S.wonAt === null ? 1 : 1 - THREE.MathUtils.smoothstep(t, S.wonAt + 1.2, S.wonAt + 5.6);
  const tug = age >= 0 ? (1 - THREE.MathUtils.smoothstep(age, 6.5, 9.5)) * (0.48 + 0.52 * Math.sin(age * 3.62)) : 0;
  const impulse = t < S.strainAt ? 0 : Math.max(0, 1 - (t - S.strainAt) / 1.15);
  return { lift: 0.09 * Math.sin(t * 1.55) * calm, roll: (0.012 * Math.sin(t * 1.68) + 0.051 * tug + 0.025 * impulse) * calm,
    pitch: (0.007 * Math.sin(t * 1.22 + 0.6) - 0.020 * tug) * calm };
}
function seaDeckFloor(T, d, lx = T.px) {
  if (d <= FOREST_BRIDGE_END) return 0;
  const { lift, roll, pitch } = seaMotion(T);
  const deck = SEA_BOARD.deck + lift + WX(lx) * Math.sin(roll) - (WZ(d) - WZ(seaCenter())) * Math.sin(pitch);
  return deck * seaRampProgress(d);
}
function seaOnDeck(T) { return T.sea?.boardedAt != null; }

function seaSequence(T, kind) {
  const S = T.sea, C = T.crossing;
  S.cinematic = { kind, at: T.t };
  cancelCrossingInput(); down.clear();
  T.arrows.length = 0;
  if (kind === 'boarding') {
    S.boardedAt = T.t;
    C.d = C.safeD = seaBoardDepth() + 2.8; C.safeLx = T.px;
    S.strainAt = T.t + 1.33;
    sfx('bridgeDock');
  } else if (kind === 'octopus') {
    S.octopus.at = T.t;
    S.strainAt = T.t + 0.72;
    sfx('waterSplash');
  } else {
    const { clamp } = THREE.MathUtils;
    S.wonAt = T.t;
    S.victorySpot = { fromD: C.d, fromLx: T.px, fromYaw: C.yaw,
      d: clamp(C.d, seaBoardDepth() + 12, seaFrontDepth() - 28), lx: clamp(T.px, -2.4 / BWW, 2.4 / BWW) };
    S.strainAt = T.t;
    seaSound('seaOctopusAgony', 1.05);
  }
  events.push({ seaArrival: kind, t: T.t });
}
function canSkipSeaArrival() {
  const cut = state.sea?.cinematic;
  return scene === 'crossing' && !graphicsLost && Boolean(cut && watchedCinematic(`sea-${cut.kind}`));
}
function finishSeaArrival(T) {
  const S = T.sea;
  if (!S.cinematic) return;
  const cut = S.cinematic;
  rememberCinematic(`sea-${cut.kind}`);
  S.cinematic = null;
  if (cut.kind === 'victory') {
    T.t = Math.max(T.t, S.wonAt + SEA_VICTORY_TIME);
    placeSeaVictoryArcher(T);
    win();
    return;
  }
  const guardian = cut.kind === 'boarding';
  const boss = guardian ? S.guardians[0] : S.octopus;
  if (guardian) {
    boss.arrivedAt = T.t - SEA_GUARDIAN_ENTRY_TIME;
    S.squid.next = T.t + 3.6;
    events.push({ seaGuardian: 1, t: T.t });
  }
  boss.next = T.t + (guardian ? 1.12 : 1.32);
  S.battle = boss.type;
  S.graceUntil = T.t + 0.80;
  down.clear();
  if (!cut.roar) seaSound(guardian ? 'seaRoar' : 'seaAbyssRoar', guardian ? 1.13 : 0.99);
  events.push({ seaBattle: boss.type, t: T.t });
}
function resetSeaThreats(T) {
  const S = T.sea;
  if (!seaOnDeck(T)) return;
  S.graceUntil = T.t + 1.35;
  for (const boss of [...S.guardians, S.octopus]) {
    boss.move = null;
    boss.next = Math.max(boss.type === 'guardian' ? (boss.arrivedAt ?? T.t) + SEA_GUARDIAN_ENTRY_TIME : T.t,
      T.t + 1.4 + (boss.index ?? 0) * 0.22);
  }
  S.squid.move = null;
  S.squid.next = T.t + 3.6;
  S.guardianStrikeAt = T.t + 1.40;
  for (const guardian of S.guardians) guardian.retreatUntil = 0;
}
function seaSplash(T, lx, d, size = 1, kind = 'water', y = seaDeckFloor(T, d, lx)) {
  const S = T.sea;
  S.splashes.push({ lx, d, y, size, kind, at: T.t });
  if (S.splashes.length > 10) S.splashes.shift();
  const [x, h] = sp(lx, d, y);
  burst(x, h, kind === 'water' ? 12 : 16, kind === 'water' ? '#c1e5ff' : '#ffc274', 155 + size * 27, 0.54, 2.60);
}
function seaHitArcher(T, range, lx, d, reason, jump = Infinity) {
  const C = T.crossing, S = T.sea;
  if (T.t < S.graceUntil || C.lift >= jump || !volcanicNearPlayer(T, lx, d, range)) return;
  loseCrossingLife(T, reason);
}
function seaGuardianReady(T, guardian) {
  return guardian.arrivedAt !== null && T.t - guardian.arrivedAt >= SEA_GUARDIAN_ENTRY_TIME - 1e-6;
}
function advanceSeaFinale(T, dt) {
  const S = T.sea, C = T.crossing;
  S.splashes = S.splashes.filter(hit => T.t - hit.at < 1.20);
  if (T.end || C.death) return;
  if (S.boardedAt === null) {
    if (C.d >= seaBoardDepth() - 0.05) seaSequence(T, 'boarding');
    return;
  }
  if (S.cinematic) {
    const cut = S.cinematic, age = T.t - cut.at;
    if (cut.kind === 'boarding') {
      if (!cut.foam && age >= 1.34) {
        cut.foam = true;
        seaSplash(T, -14.8 / BWW, S.squid.d, 3.5, 'water', -2.6);
        sfx('waterSplash'); shake(5.4, 0.31);
      }
      if (!cut.roar && age >= 5.62) { cut.roar = true; seaSound('seaRoar', 1.23); shake(5.8, 0.52); }
    } else if (cut.kind === 'victory') {
      placeSeaVictoryArcher(T);
      if (!cut.foam && age >= 1.27) {
        cut.foam = true;
        for (const x of [-5.0, 0, 5.0]) seaSplash(T, x / BWW, S.octopus.d - Math.abs(x), 3.4, 'water', -2.5);
        seaSound('seaBreakingWater', 1.05, 0.74); shake(6.5, 0.60);
      }
      if (age >= SEA_VICTORY_TIME) finishSeaArrival(T);
      return;
    } else if (!cut.foam && age >= 1.10) {
      cut.foam = true;
      seaSplash(T, 0, S.octopus.d, 4.4, 'water', -3.1);
      cut.roar = true; seaSound('seaAbyssRoar', 1.04); shake(6, 0.6);
    }
    if (age >= (cut.kind === 'boarding' ? SEA_BOARD.reveal : SEA_BOARD.emergence)) finishSeaArrival(T);
    return;
  }
  advanceSeaSpecials(T);
  if (T.end) return;
  if (S.battle === 'guardian') {
    if (S.guardians.every(G => G.dead !== null)) {
      S.squid.retreatAt ??= T.t;
      S.squid.move = null;
      if (T.t - S.squid.retreatAt >= 2.05) {
        for (const banner of S.banners) banner.hitAt = null;
        seaSequence(T, 'octopus');
      }
    } else {
      advanceSeaSquid(T);
      const turn = S.guardianTurn;
      for (let i = 0; i < S.guardians.length; i++) {
        if (C.death) break;
        const G = S.guardians[(turn + i) % S.guardians.length];
        if (G.dead === null && seaGuardianReady(T, G)) advanceSeaGuardian(T, G, dt);
      }
    }
  } else if (S.battle === 'octopus' && S.octopus.dead === null) advanceSeaOctopus(T);
}

function seaSquidProgress(T, move) {
  return (T.t - move.at - SEA_SQUID_WAVE.warning) / SEA_SQUID_WAVE.travel;
}
function seaSquidWaveX(progress) {
  return THREE.MathUtils.lerp(-SEA_BOARD.deckHalf - 2.8, SEA_BOARD.deckHalf + 1.5, progress);
}
function advanceSeaSquid(T) {
  const S = T.sea, Q = S.squid, C = T.crossing;
  if (!Q.move) {
    if (T.t < Q.next || S.guardians.some(G => G.move)) return;
    if (Q.sequence++ % 2 === 0) {
      Q.move = { kind: 'squidWave', at: T.t, d: C.d, launched: false, hit: false };
      seaSplash(T, -SEA_BOARD.deckHalf / BWW, C.d, 1.45, 'water', SEA_BOARD.deck - 0.65);
    } else {
      const { clamp } = THREE.MathUtils, edge = seaRailReach() - 0.32 / BWW;
      const side = T.px > 0 ? -1 : 1, depth = C.d > seaCenter() ? -1 : 1;
      const strikes = SEA_SQUID_SLAM.impacts.map((at, i) => ({
        at, lx: clamp(T.px + i * side * 3.15 / BWW, -edge, edge),
        d: clamp(C.d + i * depth * 2.15 / DZ, seaBoardDepth() + 2.4, seaFrontDepth() - 2.5), fired: false,
      }));
      Q.move = { kind: 'squidSlam', at: T.t, strikes };
      S.strainAt = T.t;
    }
    seaSound('seaBreakingWater', 0.67, 0.79);
    events.push({ seaAttack: Q.move.kind, t: T.t });
  }
  const move = Q.move, age = T.t - move.at;
  if (move.kind === 'squidSlam') {
    for (const strike of move.strikes) {
      if (strike.fired || age < strike.at) continue;
      strike.fired = true;
      S.strainAt = T.t;
      const lives = T.lives;
      seaSplash(T, strike.lx, strike.d, 2.75);
      seaHitArcher(T, SEA_SQUID_SLAM.radius, strike.lx, strike.d, 'Un tentáculo del calamar alcanzó a la arquera');
      seaSound('seaBreakingWater', 0.98, 0.73); shake(5.4, 0.37);
      events.push({ squidTentacleImpact: true, hit: T.lives < lives, t: T.t });
      if (C.death) break;
    }
    if (age >= SEA_SQUID_SLAM.length) { Q.move = null; Q.next = T.t + 5.15; }
    return;
  }
  const p = seaSquidProgress(T, move);
  if (p >= 0 && !move.launched) {
    move.launched = true; S.strainAt = T.t;
    seaSplash(T, -SEA_BOARD.deckHalf / BWW, move.d, 3.3);
    seaSound('seaBreakingWater', 1.02, 0.72); shake(4.6, 0.34);
  }
  if (p >= 0 && p <= 1 && !move.hit && Math.abs((move.d - C.d) * DZ) < SEA_SQUID_WAVE.halfDepth &&
      Math.abs(WX(T.px) - seaSquidWaveX(p)) < SEA_SQUID_WAVE.halfWidth && C.lift < 0.66 && T.t >= S.graceUntil) {
    move.hit = true;
    loseCrossingLife(T, 'La ola lateral del calamar alcanzó a la arquera');
  }
  if (age >= SEA_SQUID_WAVE.finish) { Q.move = null; Q.next = T.t + 5.15; }
}

function seaSpineTargets(T, guardian, kind) {
  if (kind === 'spines') return [{ lx: guardian.lx, d: guardian.d }];
  const { clamp } = THREE.MathUtils;
  const rail = seaRailReach() - 0.35 / BWW;
  const side = T.px > 0 ? -1 : 1;
  const depth = T.crossing.d < seaCenter() ? 1 : -1;
  return [[0, 0], [side * 2.8, depth * 2.7], [side * 1.52, -depth * 2.85]].map(([x, z]) => ({
    lx: clamp(T.px + x / BWW, -rail, rail),
    d: clamp(T.crossing.d + z / DZ, seaBoardDepth() + 1.6, seaFrontDepth() - 1.6),
  }));
}

function startSeaGuardianAttack(T, G, distance) {
  const S = T.sea;
  if (T.t < Math.max(G.next, S.guardianStrikeAt) || S.squid.move || T.t >= S.squid.next) return false;
  const occupied = new Set(S.guardians.filter(guard => guard.dead === null && guard.move).map(guard => guard.move.kind));
  if (occupied.size >= SEA_GUARDIAN_ATTACK_LIMIT) return false;
  for (let offset = 0; offset < SEA_GUARDIAN_ORDER.length; offset++) {
    const next = (G.nextMove + offset) % SEA_GUARDIAN_ORDER.length;
    const kind = SEA_GUARDIAN_ORDER[next];
    if (occupied.has(kind) || kind === G.lastAttack || kind === S.guardianLastAttack ||
        distance > SEA_GUARDIAN_MOVES[kind].range || kind === 'water' && T.t < S.guardianWaterAt) continue;
    G.move = { kind, at: T.t, targetX: T.px, targetD: T.crossing.d, fromX: G.lx, fromD: G.d, impact: false };
    if (kind === 'spines' || kind === 'spikeRain') G.move.markers = seaSpineTargets(T, G, kind);
    G.nextMove = (next + 1) % SEA_GUARDIAN_ORDER.length;
    G.lastAttack = S.guardianLastAttack = kind;
    S.guardianTurn = (G.index + 1) % S.guardians.length;
    S.guardianStrikeAt = T.t + SEA_GUARDIAN_ATTACK_GAP;
    if (kind === 'water') {
      S.guardianWaterAt = T.t + SEA_GUARDIAN_WATER_GAP;
      seaSound('seaRoar', 0.57, 1.22);
    } else if (kind === 'leap') seaSound('seaRoar', 0.66, 1.18);
    else sfx('siegeWindup');
    events.push({ seaAttack: kind, guardian: G.index + 1, t: T.t });
    return true;
  }
  return false;
}

function advanceSeaGuardian(T, G, dt) {
  const S = T.sea, C = T.crossing;
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const dir = Math.atan2(WX(T.px - G.lx), (G.d - C.d) * DZ);
  const heading = G.move ? Math.atan2(WX(G.move.targetX - G.lx), (G.d - G.move.targetD) * DZ) : dir;
  if (!G.move?.markers) G.yaw += Math.atan2(Math.sin(heading - G.yaw), Math.cos(heading - G.yaw)) * Math.min(1, dt * 6.4);
  G.walking = false;
  if (!G.move) {
    const dx = WX(T.px - G.lx), dd = (C.d - G.d) * DZ, distance = Math.hypot(dx, dd);
    if (T.t < G.retreatUntil) {
      if (distance > 0.1) {
        const travel = 2.35 * dt;
        G.lx = clamp(G.lx - dx * travel / distance / BWW, -seaRailReach(), seaRailReach());
        G.d = clamp(G.d - dd * travel / distance / DZ, seaBoardDepth() + 3, seaFrontDepth() - 3);
        G.walking = true; G.travel -= travel;
      }
    } else if (!startSeaGuardianAttack(T, G, distance) && distance > 2.75 && T.t - G.flash >= 0.27) {
      const travel = Math.min(distance - 2.70, 2.65 * dt);
      const side = G.index % 2 ? -1 : 1;
      const blocked = S.guardians.some(other => other !== G && other.dead === null && seaGuardianReady(T, other) &&
        Math.hypot(WX(G.lx - other.lx), (G.d - other.d) * DZ) < 1.95);
      G.lx = clamp(G.lx + (dx / distance + (blocked ? 0.50 * side : 0)) * travel / BWW, -seaRailReach(), seaRailReach());
      G.d += dd * travel / distance / DZ;
      G.walking = true; G.travel += travel;
    }
    return;
  }
  const move = G.move, age = T.t - move.at, rules = SEA_GUARDIAN_MOVES[move.kind];
  if (rules.launch !== undefined && !move.launched && age >= rules.launch) {
    move.launched = true;
    seaSound('seaBreakingWater', 0.58, 1.14);
    events.push({ [move.kind === 'water' ? 'seaWaterLaunched' : 'seaSpikesLaunched']: G.index + 1, t: T.t });
  }
  const fromBehind = move.fromD < move.targetD ? -1 : 1;
  if (move.kind === 'leap') {
    const p = smoothstep(age, 0.60, rules.impact);
    G.lx = lerp(move.fromX, move.targetX, p);
    G.d = lerp(move.fromD, clamp(move.targetD + fromBehind * 0.82 / DZ, seaBoardDepth() + 3, seaFrontDepth() - 3), p);
  }
  if (!move.impact && age >= rules.impact) {
    move.impact = true;
    S.strainAt = T.t;
    if (move.kind === 'water') {
      const lives = T.lives;
      seaSplash(T, move.targetX, move.targetD, 2.25);
      seaHitArcher(T, rules.radius, move.targetX, move.targetD, 'El chorro de agua alcanzó a la arquera', 0.70);
      seaSound('seaBreakingWater', 0.78, 0.98);
      events.push({ seaWaterImpact: G.index + 1, hit: T.lives < lives, t: T.t });
    } else if (move.markers) {
      const rain = move.kind === 'spikeRain', lives = T.lives;
      for (const { lx, d } of move.markers) {
        seaSplash(T, lx, d, rain ? 1.08 : 1.49, 'magic');
        seaHitArcher(T, rules.radius, lx, d, rain ? 'Una espina cayó sobre la arquera' : 'Las espinas del monstruo alcanzaron a la arquera');
      }
      if (soundAllowed('seaSpinesImpact', 0.18)) playCombat('stoneCrash', 0.54, 0, 'ogreFall', rain ? 1.17 : 0.94);
      shake(rain ? 4.0 : 3.2, 0.31);
      events.push({ seaSpikesImpact: move.kind, guardian: G.index + 1, hit: T.lives < lives, t: T.t });
    } else {
      const lives = T.lives;
      seaSplash(T, move.targetX, move.targetD, 2.1);
      sfx('bridgeDock'); shake(4.8, 0.34);
      seaHitArcher(T, rules.radius, move.targetX, move.targetD, 'El salto del monstruo marino alcanzó a la arquera', 0.69);
      events.push({ seaLeapImpact: G.index + 1, hit: T.lives < lives, t: T.t });
    }
  }
  if (age >= rules.length) {
    G.retreatUntil = T.t + 0.92; G.next = T.t + 1.42; G.move = null;
  }
}
function seaWaveDepth(progress) {
  return THREE.MathUtils.lerp(seaFrontDepth(), seaBoardDepth() - 3, progress);
}
function startSeaOctopusMove(T, kind, sign) {
  const { crossing: C, sea: S } = T, rail = seaRailReach();
  const { clamp } = THREE.MathUtils;
  const originX = T.px, originD = C.d, firstArm = sign > 0 ? 1 : 0, secondArm = 1 - firstArm;
  const strikes = [];
  const add = (arm, at, lx, d, radius, water = false) => strikes.push({
    arm, at, lx: clamp(lx, -rail + 0.04, rail - 0.04),
    d: clamp(d, seaBoardDepth() + 2.5, seaFrontDepth() - 2.5), radius, water, fired: false,
  });
  if (kind === 'tentacle' || kind === 'double') {
    add(firstArm, 1.00, originX, originD, 2.12);
    if (kind === 'double') add(secondArm, 1.80, originX - sign * 0.30, originD + 3.4, 1.88);
  } else if (kind === 'cross') {
    add(0, 1.24, -0.58 * rail, originD, 2.60);
    add(1, 1.24, 0.58 * rail, originD, 2.60);
    add(2 + firstArm, 1.95, 0, originD - 5, 1.85);
  } else if (kind === 'deluge') {
    add(firstArm, 1.79, originX, originD, 2.22, true);
    add(2 + secondArm, 2.42, originX + sign * 0.42, originD + 6.3, 1.98, true);
    add(secondArm, 2.95, originX - sign * 0.45, originD - 6.3, 2.06, true);
  }
  S.octopus.move = { kind, sign, at: T.t, d: originD, strikes, warned: false, hit: false };
  seaSound('seaBreakingWater', kind === 'deluge' ? 0.55 : 0.42, kind === 'sweep' ? 1.14 : 0.76);
  events.push({ seaAttack: kind, t: T.t });
}
function seaSweepPosition(move, age) {
  const progress = THREE.MathUtils.clamp((age - 0.90) / 1.17, 0, 1);
  return move.sign * THREE.MathUtils.lerp(seaRailReach() * 1.15, -seaRailReach() * 1.15, progress);
}
function advanceSeaOctopus(T) {
  const S = T.sea, O = S.octopus, C = T.crossing;
  if (!O.move && T.t >= O.next) {
    const order = O.enragedAt === null ? SEA_OCTOPUS_MOVES : SEA_OCTOPUS_FINALE;
    const sequence = O.sequence++;
    startSeaOctopusMove(T, order[sequence % order.length], sequence % 2 ? -1 : 1);
  }
  const move = O.move;
  if (!move) return;
  const age = T.t - move.at;
  if (move.kind === 'surf') {
    const p = (age - 0.85) / SEA_WAVE_TIME;
    if (p >= 0 && p <= 1) {
      if (!move.warned) { move.warned = true; seaSound('seaBreakingWater', 0.96, 0.69); }
      if (!move.hit && Math.abs(C.d - seaWaveDepth(p)) * DZ < 0.63 && C.lift < 0.45 && T.t >= S.graceUntil) {
        move.hit = true;
        loseCrossingLife(T, 'La ola del pulpo alcanzó a la arquera');
      }
    }
  } else if (move.kind === 'sweep') {
    if (age >= 0.90 && age <= 2.07) {
      if (!move.warned) { move.warned = true; seaSound('seaBreakingWater', 0.76, 1.17); }
      const lx = seaSweepPosition(move, age);
      if (!move.hit && Math.abs(WX(T.px - lx)) < 1.38 && Math.abs(C.d - move.d) * DZ < 1.10 && C.lift < 0.52 && T.t >= S.graceUntil) {
        move.hit = true;
        loseCrossingLife(T, 'El barrido del pulpo alcanzó a la arquera');
      }
    }
  } else {
    let impact = false;
    for (const strike of move.strikes) {
      if (strike.fired || age < strike.at) continue;
      strike.fired = true; impact = true;
      seaSplash(T, strike.lx, strike.d, strike.water ? 2.85 : 2.30);
      seaHitArcher(T, strike.radius, strike.lx, strike.d, strike.water ? 'Una descarga de agua alcanzó a la arquera'
        : 'Un tentáculo alcanzó a la arquera');
    }
    if (impact) {
      S.strainAt = T.t;
      seaSound('seaBreakingWater', move.kind === 'deluge' ? 0.94 : 0.75, move.kind === 'deluge' ? 1.06 : 0.78);
      shake(5.8, 0.34);
    }
  }
  if (age >= SEA_OCTOPUS_TIMES[move.kind]) {
    O.move = null; O.next = T.t + (O.enragedAt === null ? 0.78 : 0.43);
  }
}

function seaEnemyTarget(T) {
  if (!seaOnDeck(T) || T.sea.cinematic || !T.sea.battle) return null;
  if (T.sea.battle === 'octopus') return T.sea.octopus.dead === null ? T.sea.octopus : null;
  let closest = null, distance = Infinity;
  for (const G of T.sea.guardians) {
    if (G.dead !== null || !seaGuardianReady(T, G)) continue;
    const gap = Math.hypot(WX(T.px - G.lx), (T.crossing.d - G.d) * DZ);
    if (gap < distance) { closest = G; distance = gap; }
  }
  return closest;
}
function seaShotTargets(T) {
  const S = T.sea;
  if (!seaOnDeck(T) || S.cinematic) return [];
  const targets = S.banners.filter(e => e.hitAt === null);
  if (S.battle === 'guardian') targets.push(...S.guardians.filter(G => G.dead === null && seaGuardianReady(T, G)));
  else if (S.battle === 'octopus' && S.octopus.dead === null) targets.push(S.octopus);
  return targets;
}
function seaShotBounds(T, e, bounds) {
  const x = WX(e.lx), z = WZ(e.d);
  if (e.type === 'octopus') {
    bounds.min.set(x - 3.4, -0.10, z - 2.5); bounds.max.set(x + 3.4, 7.0, z + 3.85);
  } else {
    const banner = e.type === 'seaBanner', floor = seaDeckFloor(T, e.d, e.lx);
    if (banner) {
      bounds.min.set(x - 0.98, floor + 1.22, z - 0.28); bounds.max.set(x + 0.98, floor + 3.38, z + 0.32);
    } else {
      const leap = seaGuardianLift(T, e);
      bounds.min.set(x - 0.95, floor + leap, z - 0.75); bounds.max.set(x + 0.95, floor + leap + 3.65, z + 0.84);
    }
  }
}
function seaBowCharge(T, arrow) {
  if (!seaOnDeck(T) || arrow.target?.surface === 'seaBanner') return;
  const ammo = T.sea.ammo;
  if (ammo.superBlast) { ammo.superBlast--; arrow.explosive = 'super'; arrow.seaDamage = 5; }
  else if (ammo.blast) { ammo.blast--; arrow.explosive = true; arrow.seaDamage = 3; }
  else if (ammo.fire) { ammo.fire--; arrow.fire = true; arrow.seaDamage = 2; }
}
function damageSeaTarget(T, hit, arrow) {
  const S = T.sea, e = hit.target;
  if (e.type === 'seaBanner') {
    if (e.hitAt !== null) return;
    e.hitAt = T.t;
    const power = e.runeReward;
    if (Object.hasOwn(S.ammo, power)) S.ammo[power] += { fire: 5, blast: 3, superBlast: 1 }[power];
    else S.specials.push({ power, at: null, hit: false, target: null });
    seaSplash(T, e.lx, e.d, 1.28, 'magic', hit.h);
    const [x,y] = sp(e.lx, e.d, hit.h);
    pop(x, y - 12, SEA_LABEL[power], RUNE_STYLE[power].value, 22, 1.1);
    sfx(power === 'divine' ? 'divineRune' : 'rubyCrack');
    awardScore(75);
    events.push({ seaReward: power, t: T.t });
    return;
  }
  if (arrow.explosive || arrow.fire) {
    seaSplash(T, hit.lx, hit.d, arrow.explosive === 'super' ? 2.75 : 1.45, 'magic', hit.h);
    if (arrow.explosive) sfx('shieldBurst');
  } else {
    const [x,y] = sp(hit.lx,hit.d,hit.h);
    burst(x,y,5,'#c7e9fa',124,0.30,2.0);
  }
  hurtSeaBoss(T, e, arrow.seaDamage ?? 1);
}
function hurtSeaBoss(T, boss, damage) {
  if (!boss || boss.dead !== null || (boss.type === 'guardian' && !seaGuardianReady(T, boss))) return;
  boss.flash = T.t;
  boss.hp = Math.max(0, boss.hp - damage);
  if (soundAllowed('seaArrowHit', 0.09)) seaSound('seaArrowHit', boss.type === 'guardian' ? 0.76 : 0.66,
    0.94 + (boss.hp % 4) * 0.05);
  if (boss.type === 'guardian' && boss.hp <= boss.max * 0.50) {
    const reinforcement = T.sea.guardians[boss.index + 1];
    if (reinforcement && reinforcement.arrivedAt === null) {
      reinforcement.arrivedAt = T.t;
      reinforcement.next = T.t + SEA_GUARDIAN_ENTRY_TIME + 0.54;
      const side = Math.sign(reinforcement.lx);
      seaSplash(T, side * 12.6 / BWW, reinforcement.d + 3, 2.57, 'water', -2.6);
      seaSound('seaRoar', 0.90, 1.08 - reinforcement.index * 0.06);
      events.push({ seaGuardian: reinforcement.index + 1, afterHP: boss.hp, t: T.t });
    }
  }
  if (boss.hp) {
    if (boss.type === 'octopus' && boss.enragedAt === null && boss.hp <= boss.max * 0.48) {
      boss.enragedAt = T.t;
      boss.sequence = 0;
      boss.next = Math.max(boss.next, T.t + 1.1);
      seaSound('seaAbyssRoar', 0.99, 1.05);
      seaSplash(T, boss.lx, boss.d - 3, 4.1, 'water', -2.7);
      shake(4.8, 0.42);
      events.push({ seaOctopus: 'enraged', t: T.t });
    }
    return;
  }
  boss.dead = T.t; boss.move = null;
  T.kills++;
  awardScore(boss.type === 'guardian' ? 1800 : 4500);
  seaSplash(T, boss.lx, boss.d, 3.9, 'water', boss.type === 'guardian' ? seaDeckFloor(T, boss.d, boss.lx) : -1.8);
  shake(6.8, 0.62);
  events.push({ seaDefeated: boss.type, guardian: boss.type === 'guardian' ? boss.index + 1 : null, t: T.t });
  if (boss.type === 'octopus') seaSequence(T, 'victory');
  else seaSound('seaRoar', 0.64, 0.83);
}
function advanceSeaSpecials(T) {
  const S = T.sea;
  for (const effect of S.specials) {
    if (effect.hit) continue;
    if (!effect.target || effect.target.dead !== null) {
      effect.target = seaEnemyTarget(T);
      effect.at = effect.target ? T.t : null;
    }
    const age = T.t - effect.at, lightning = effect.power === 'divine';
    if (!effect.target || age < (lightning ? 0.21 : 0.80)) continue;
    effect.hit = true;
    const enemy = effect.target;
    seaSplash(T, enemy.lx, enemy.d, 2.35, lightning ? 'lightning' : 'magic', enemy.type === 'guardian'
      ? seaDeckFloor(T, enemy.d, enemy.lx) + 1.4 : 4.20);
    if (lightning) sfx('divineThunder');
    hurtSeaBoss(T, enemy, lightning ? 5 : 7);
  }
  S.specials = S.specials.filter(s => !s.hit || T.t - s.at < 1.26);
}
function seaGuardianLift(T, g) {
  if (g.move?.kind !== 'leap') return 0;
  const p = THREE.MathUtils.clamp((T.t - g.move.at - 0.60) / (SEA_GUARDIAN_MOVES.leap.impact - 0.60), 0, 1);
  return Math.sin(Math.PI * p) * 2.18;
}

function aimSeaCamera(T, sx, sy) {
  const S = T.sea, C = T.crossing, d = C.d, z = WZ(d), x = WX(T.px);
  const { lerp, smoothstep } = THREE.MathUtils;
  const board = S.boardedAt !== null, floor = seaDeckFloor(T, d);
  const boss = seaEnemyTarget(T);
  const nearBoat = smoothstep(d, FOREST_BRIDGE_END + 4, seaBoardDepth() + 0.4);
  const focusX = boss?.dead === null ? WX(boss.lx) : 0;
  const framing = board ? 1 : 0;
  const focusD = boss?.dead === null ? THREE.MathUtils.clamp(boss.d - d, -17, 30) : 0;
  const guardianInPlay = boss?.type === 'guardian';
  const spread = guardianInPlay ? smoothstep(Math.abs(x - focusX), 3.5, 15) : 0;
  const behind = guardianInPlay ? smoothstep(-focusD, 2, 16) : 0;
  const centerX = (x + focusX) * 0.5;
  const anchorZ = z - focusD * DZ * 0.27 * framing;
  const eyeX = lerp(x * 0.90, x * 0.58 + focusX * 0.21, framing);
  camera.position.set(lerp(eyeX, centerX, spread) + sx * 0.27,
    floor + 4.5 + nearBoat * 1.20 + framing * 4.0 + spread * 3.6 + behind * 1.4 + sy * 0.17,
    anchorZ + 8.85 + nearBoat * 2.60 + framing * 2.5 + spread * 9.0 + behind * 3.5);
  cameraTarget.set(lerp(lerp(x * 0.81, focusX, 0.33 * framing), centerX, spread), floor + 1.23,
    anchorZ - lerp(8.8, 4.2, framing) + behind * 2.8);
  let fov = 49 + nearBoat * 5 + framing * 5 + spread * 10;
  const squidMove = S.squid.move;
  let deckFraming = 0;
  if (squidMove && !S.cinematic && !T.end) {
    const age = T.t - squidMove.at, end = squidMove.kind === 'squidWave' ? SEA_SQUID_WAVE.finish : SEA_SQUID_SLAM.length;
    const recovery = C.death ? 1 - smoothstep(T.t - C.death.at, 0, 0.24) : 1;
    const pull = smoothstep(age, 0, 0.68) * (1 - smoothstep(age, end - 0.66, end)) * recovery;
    if (squidMove.kind === 'squidSlam') {
      deckFraming = pull;
      const [first, second] = squidMove.strikes;
      const strikeX = WX((first.lx + second.lx) * .5);
      const strikeZ = WZ((first.d + second.d) * .5);
      camera.position.lerp(cutawayEye.set(x + 2.8 + sx * .19, floor + 14.5, z + 12.4), pull);
      cameraTarget.lerp(cutawayTarget.set(lerp(x, strikeX, .43), floor + .52, lerp(z, strikeZ, .54) - 2.3), pull);
      fov = lerp(fov, 58, pull);
    } else {
      camera.position.x -= 1.25 * pull;
      camera.position.z += 3.3 * pull;
      camera.position.y += 0.60 * pull;
      cameraTarget.x -= 2.5 * pull;
      fov += 3.5 * pull;
    }
  }
  const zoom = guardianInPlay ? Math.min(C.zoom, lerp(3, 0.45, Math.max(spread, behind))) : C.zoom;
  camera.position.sub(cameraTarget).multiplyScalar(Math.pow(0.90, lerp(zoom, Math.min(zoom, .85), deckFraming))).add(cameraTarget);
  if (S.wonAt !== null) {
    const age = T.t - S.wonAt, pull = smoothstep(age, 0.15, 1.58), hero = smoothstep(age, 2.85, 6.25);
    const bossZ = WZ(S.octopus.d);
    camera.position.lerp(cutawayEye.set(lerp(2.6, x - 3.6, hero), lerp(11.9, floor + 3.05, hero), lerp(bossZ + 28, z + 8.8, hero)), pull);
    cameraTarget.lerp(cutawayTarget.set(lerp(1.9, x + 0.55, hero), lerp(4.15, floor + 1.42, hero), lerp(bossZ + 2.8, z - 2.05, hero)), pull);
    return lerp(fov, lerp(59, 53, hero), pull);
  }
  if (S.cinematic) {
    const age = T.t - S.cinematic.at, guardian = S.cinematic.kind === 'boarding';
    const ease = smoothstep(age, 0, 0.72) * (1 - smoothstep(age, guardian ? 6.85 : 4.05, guardian ? 7.35 : 4.45));
    const turn = guardian ? smoothstep(age, 2.85, 5.1) : 0;
    const fromZ = WZ(seaCenter()) + (guardian ? lerp(36.0, 8.5, turn) : 4.0);
    camera.position.lerp(cutawayEye.set(guardian ? lerp(-27.2, 7.5, turn) : 2.1,
      (guardian ? lerp(14.0, 10.2, turn) : 11.7) + sy * 0.14, fromZ), ease);
    cameraTarget.lerp(cutawayTarget.set(guardian ? lerp(-13.2, 3.6, turn) : 0,
      guardian ? lerp(3.8, 5.9, turn) : 5.1, WZ(seaCenter() + (guardian ? lerp(-28, 28, turn) : 80))), ease);
    fov = lerp(fov, guardian ? lerp(67, 60, turn) : 57, ease);
  }
  return fov;
}
function seaGuardianWindups(S) {
  if (S.battle !== 'guardian' || S.cinematic) return [];
  return S.guardians.flatMap(guard => guard.dead === null && guard.move && !guard.move.impact ? [guard.move] : []);
}
function drawSeaHUD(T) {
  const S = T.sea, C = T.crossing;
  if (T.end) return;
  const offset = hudTopOffset();
  if (C.death && T.lives) { textO('Volviendo a la cubierta', CX, 105 + offset, 22, '#ffe3a0'); return; }
  if (S.cinematic) {
    if (S.cinematic.kind === 'victory') {
      const light = seaVictoryLight(T);
      if (light > 0) {
        ctx.save(); ctx.globalAlpha = light;
        textO(gameText(SEA_VICTORY_TEXT).toUpperCase(), CX, 149 + offset, 26, '#ffe8a7');
        ctx.restore();
      }
    } else textO(S.cinematic.kind === 'boarding' ? 'ASALTO EN ALTA MAR' : 'EL PULPO ABISAL', CX, 106 + offset, 23, '#ffe3a0');
    return;
  }
  if (!seaOnDeck(T)) {
    textO(T.crossing.d >= FOREST_BRIDGE_END - 15 ? 'Sube por la pasarela' : 'Sigue los faroles al embarcadero',
      CX, 106 + offset, 21, '#ffe3a0');
    return;
  }
  const boss = seaEnemyTarget(T);
  if (S.battle === 'guardian') {
    textO('MONSTRUOS MARINOS', CX, 101 + offset, 22, '#ffe3a0');
    const width = 40, space = 6;
    const start = CX - (S.guardians.length * width + (S.guardians.length - 1) * space) / 2;
    for (const G of S.guardians) {
      const x = start + G.index * (width + space);
      ctx.fillStyle = '#101222'; ctx.fillRect(x, 116 + offset, width, 8);
      if (G.arrivedAt !== null && G.hp > 0) {
        ctx.fillStyle = SEA_GUARDIANS[G.index].bar;
        ctx.fillRect(x, 116 + offset, width * G.hp / G.max, 8);
      }
      ctx.strokeStyle = G.arrivedAt === null ? '#685f69' : '#dac4a5';
      ctx.lineWidth = 1; ctx.strokeRect(x, 116 + offset, width, 8);
    }
  } else if (boss) {
    const w = 156;
    textO('PULPO ABISAL', CX, 101 + offset, 22, '#ffe3a0');
    ctx.fillStyle = '#101222'; ctx.fillRect(CX - w / 2, 116 + offset, w, 8);
    ctx.fillStyle = boss.enragedAt === null ? '#d87981' : '#f29b61';
    ctx.fillRect(CX - w / 2, 116 + offset, w * boss.hp / boss.max, 8);
    ctx.strokeStyle = '#dac4a5'; ctx.lineWidth = 1; ctx.strokeRect(CX - w / 2, 116 + offset, w, 8);
    if (boss.enragedAt != null && T.t - boss.enragedAt < 2.25) textO('FURIA ABISAL', CX, 146 + offset, 18, '#ffd594');
  }
  const squid = S.squid.move;
  const impactAt = attack => attack.at + SEA_GUARDIAN_MOVES[attack.kind].impact;
  const attack = seaGuardianWindups(S).sort((a, b) => impactAt(a) - impactAt(b))[0];
  let cue = '';
  if (squid?.kind === 'squidWave' && seaSquidProgress(T, squid) < 0.79) cue = 'Ola del calamar · salta o sal del carril';
  else if (squid?.kind === 'squidSlam' && squid.strikes.some(strike => !strike.fired)) cue = 'Tentáculos del calamar · sal de las marcas';
  else if (attack) cue = SEA_GUARDIAN_MOVES[attack.kind].cue;
  else if (boss?.type === 'octopus' && boss.move) {
    const age = T.t - boss.move.at;
    if (age < 1.39 && ['sweep', 'surf'].includes(boss.move.kind)) cue = 'Salta sobre el barrido';
    else if (boss.move.strikes.some(strike => !strike.fired && age > strike.at - (strike.water ? 1.24 : 0.69))) {
      cue = 'Sal de las zonas marcadas';
    }
  }
  if (cue) textO(cue, CX, boss?.enragedAt != null && T.t - boss.enragedAt < 2.25 ? 169 + offset : 147 + offset, 16, '#c4eafa');
  let ammoX = 28;
  for (const kind of ['fire', 'blast', 'superBlast']) {
    if (!S.ammo[kind]) continue;
    drawRewardIcon(ammoX, 88 + offset, 0.76, kind, T.t);
    textO(String(S.ammo[kind]), ammoX + 14, 95 + offset, 14, '#fff0cb');
    ammoX += 42;
  }
  for (const banner of S.banners) {
    if (banner.hitAt !== null) continue;
    const [x,y] = sp(banner.lx, banner.d, seaDeckFloor(T, banner.d, banner.lx) + 3.58);
    if (banner.d > C.d - 6 && x > 0 && x < W && y > 185 + offset && y < H - 170) {
      const short = { fire: 'LLAMA', skyArrows: 'LLUVIA DE FLECHAS' };
      const label = gameText(short[banner.runeReward] ?? SEA_LABEL[banner.runeReward]);
      ctx.save();
      ctx.font = `bold 13px ${FONT}`;
      const margin = ctx.measureText(label).width * 0.5 + 14;
      const center = THREE.MathUtils.clamp(x, margin, W - margin);
      ctx.fillStyle = 'rgba(15,19,26,.82)';
      ctx.fillRect(center - margin + 5, y - 10, 2 * (margin - 5), 20);
      textO(label, center, y, 13, RUNE_STYLE[banner.runeReward].value);
      ctx.restore();
    }
  }
}

function placeSeaVictoryArcher(T) {
  const { crossing: C, sea: S } = T, spot = S.victorySpot, age = T.t - S.wonAt;
  const { lerp, smoothstep } = THREE.MathUtils;
  const progress = smoothstep(age, 1.20, 3.65);
  const d = lerp(spot.fromD, spot.d, progress), lx = lerp(spot.fromLx, spot.lx, progress);
  const travel = Math.hypot(WX(T.px - lx), (C.d - d) * DZ);
  const route = FORTRESS_CROSSING;
  C.walkBlend = lerp(C.walkBlend, smoothstep(travel / STEP, 0.02, 1.0), 0.22);
  C.runBlend = lerp(C.runBlend, smoothstep(travel / STEP, 1.7, 3.5), 0.20);
  C.stride += travel / lerp(route.walkStride, route.runStride, C.runBlend);
  const gaitYaw = travel > 0.001 ? Math.atan2(WX(T.px - lx), (d - C.d) * DZ) : C.yaw;
  const turn = gaitYaw - C.yaw;
  C.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.22;
  const saluteTurn = 2.23 - C.yaw;
  C.yaw += Math.atan2(Math.sin(saluteTurn), Math.cos(saluteTurn)) * smoothstep(age, 3.65, 4.33) * 0.075;
  if (progress === 1 && age >= SEA_VICTORY_TIME) C.walkBlend = C.runBlend = 0;
  C.d = d; T.px = lx;
}
function renderSeaVictoryPack(T, t, counts) {
  const S = T.sea, spot = S.victorySpot, { lerp, smoothstep } = THREE.MathUtils;
  for (const [index, hound] of SEA_VICTORY_PACK.entries()) {
    const age = T.t - S.wonAt - 3.80 - hound.delay;
    if (age < 0) continue;
    const duration = 1.90 + index * 0.09;
    const advance = 1 - (1 - Math.min(1, age / duration)) ** 1.55;
    const fromX = -6.9 + index * 1.16, fromD = spot.d + 26 - index * 1.96;
    const toX = WX(spot.lx) + hound.x, toD = spot.d + hound.depth;
    const x = lerp(fromX, toX, advance), d = lerp(fromD, toD, advance), lx = x / BWW;
    const yaw = Math.atan2(toX - fromX, (fromD - toD) * DZ);
    const turn = lerp(yaw, Math.PI * (index < 2 ? 0.44 : 0.57), smoothstep(age, duration - 0.41, duration + 0.31));
    renderFriendlyHyena({ lx, d, yaw: turn, runMoving: age < duration,
      runDistance: Math.hypot(x - fromX, (d - fromD) * DZ), runOffset: S.packRunOffsets[index] },
      t, counts, seaDeckFloor(T, d, lx));
  }
}

function seaVictoryLight(T) {
  return T.sea?.wonAt == null ? 0 : THREE.MathUtils.smoothstep(T.t - T.sea.wonAt, 1.45, 5.9);
}
let seaVictorySky = null, seaSkyBlend = -1;
const seaFogNight = new THREE.Color(0x333e55), seaFogDawn = new THREE.Color(0xb1856d);
const seaSunNight = new THREE.Color(0xaabbf1), seaSunDawn = new THREE.Color(0xffca82);
const seaFillNight = new THREE.Color(0xc0c9e8), seaFillDawn = new THREE.Color(0xffdfb7);
function renderSeaSky(light) {
  if (light > 0) {
    seaVictorySky ??= canvasTex(256, 512, () => {});
    const blend = Math.round(light * 24) / 24;
    if (seaSkyBlend !== blend) {
      seaSkyBlend = blend;
      const sky = seaVictorySky.image, paint = sky.getContext('2d');
      paint.globalAlpha = 1; paint.drawImage(fortressSky.image, 0, 0);
      paint.globalAlpha = blend; paint.drawImage(dawnSky.image, 0, 0, sky.width, sky.height);
      seaVictorySky.needsUpdate = true;
    }
  }
  world.background = light > 0 ? seaVictorySky : fortressSky;
  world.fog.color.lerpColors(seaFogNight, seaFogDawn, light);
  SUN.color.lerpColors(seaSunNight, seaSunDawn, light);
  bridgeLight.color.lerpColors(seaFillNight, seaFillDawn, light);
  SUN.intensity += 1.45 * light;
  bridgeLight.intensity += 0.21 * light;
}

let seaFinaleArt = null;
const seaArtPoint = new THREE.Vector3(), seaArtTail = new THREE.Vector3(), seaArtNormal = new THREE.Vector3();
const seaArtSide = new THREE.Vector3(), seaArtRotation = new THREE.Quaternion();
const seaUp = new THREE.Vector3(0, 1, 0), seaUnit = new THREE.Vector3(1, 1, 1);
const seaMatrix = new THREE.Matrix4();

const seaFinishArt = window.LEVEL_FOUR_SEA_ART;
const seaFinishGeometries = new Map(), seaFinishTextures = new Map();
function seaFinishGeometry(name) {
  if (!seaFinishGeometries.has(name)) seaFinishGeometries.set(name, paintedPropGeometry(seaFinishArt.models[name]));
  return seaFinishGeometries.get(name);
}
function seaFinishTexture(name) {
  if (!seaFinishTextures.has(name)) {
    const texture = new THREE.TextureLoader().load(seaFinishArt.textures[name]);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = name === 'tentacle';
    if (name === 'tentacle') texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    seaFinishTextures.set(name, texture);
  }
  return seaFinishTextures.get(name);
}
function buildSeaOcean(root) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, dawn: { value: 0 }, shipZ: { value: WZ(seaCenter()) } }, toneMapped: false,
    vertexShader: `
      uniform float clock;
      uniform float dawn;
      varying vec3 water;
      void main() {
        vec3 pos = position;
        vec3 w = (modelMatrix * vec4(position,1.)).xyz;
        pos.y += (sin(w.z*.51 + clock*1.61 + w.x*.22)*.17 + cos(w.x*.72 - clock*1.27 + w.z*.20)*.12) * (1. - dawn*.72);
        water = (modelMatrix * vec4(pos,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(water,1.);
      }`,
    fragmentShader: `
      uniform float clock;
      uniform float dawn;
      uniform float shipZ;
      varying vec3 water;
      void main() {
        float a = sin(water.z*.51+clock*1.61+water.x*.22);
        float b = sin(water.x*.72-clock*1.27+water.z*.20);
        float texture = sin(3.32*water.x+2.21*water.z + sin(water.z*2.2) - clock*2.7);
        float whitecap = smoothstep(1.15,1.92,a+b+.24*texture);
        vec3 base = mix(vec3(.012,.026,.050),vec3(.043,.104,.146),.48+.20*a+.17*b);
        float gold = 1. - smoothstep(0.,46.,abs(water.x - 8. - a*2.4));
        base += mix(vec3(.034,.044,.052)*whitecap,vec3(.19,.088,.028)*gold*(.34+.66*whitecap),dawn);
        float hull = 1. - smoothstep(.15, 3.0, abs(abs(water.x) - 8.7 - a*.8));
        float along = 1. - smoothstep(10., 17., abs(water.z - shipZ));
        base += vec3(.06, .106, .123) * hull * along * smoothstep(-.25, .95, a + texture*.82);
        float mist = smoothstep(18., 138., distance(water,cameraPosition));
        gl_FragColor = vec4(mix(base,mix(vec3(.022,.039,.068),vec3(.42,.235,.134),dawn),mist),1.);
        #include <colorspace_fragment>
      }`,
  });
  return volcanicMesh(root, new THREE.PlaneGeometry(350, 290, MOBILE ? 48 : 64, MOBILE ? 36 : 56).rotateX(-Math.PI / 2),
    material, 0, -3.15, WZ(seaCenter()) - 71);
}
const squidTips = [new THREE.Vector3(-.0699, -.0135, -.4901), new THREE.Vector3(.0719, .0545, -.5004)];
function bindSquidTentacles(mesh) {
  const positions = mesh.geometry.attributes.position;
  const weights = new Float32Array(positions.count * 2);
  const { smoothstep } = THREE.MathUtils;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), forward = -positions.getZ(i);
    // The two long Tripo tentacles are outside the short arms until they curve inward at their tips.
    const outer = Math.max(smoothstep(Math.abs(x), .082, .156), smoothstep(forward, .267, .347));
    const side = x < 0 ? 0 : 1;
    weights[i * 2 + side] = outer * smoothstep(forward, .077, -squidTips[side].z);
  }
  mesh.geometry.setAttribute('squidTentacle', new THREE.BufferAttribute(weights, 2));
}
function seaCreatureMaterial(model, squid) {
  const uniforms = { seaTime: { value: 0 }, seaFlex: { value: 0 }, seaHit: { value: 0 } };
  if (squid) Object.assign(uniforms, {
    squidReachL: { value: new THREE.Vector3() },
    squidReachR: { value: new THREE.Vector3() },
    squidArc: { value: new THREE.Vector2() },
  });
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (squid) bindSquidTentacles(mesh);
    mesh.frustumCulled = false;
    const material = mesh.material.clone();
    if (seaFinishArt && !model.userData.authoredTripo) material.map = seaFinishTexture(squid ? 'squid' : 'octopus');
    material.roughness = 0.61; material.metalness = 0.04;
    material.emissiveMap = material.map; material.emissive.setHex(squid ? 0x9bb8ed : 0xddaba2);
    material.emissiveIntensity = squid ? 0.39 : 0.31;
    material.customProgramCacheKey = () => squid ? 'sea-squid-motion' : 'sea-octopus-motion';
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      const poseUniforms = squid
        ? 'attribute vec2 squidTentacle; uniform vec3 squidReachL, squidReachR; uniform vec2 squidArc;\n' : '';
      shader.vertexShader = 'uniform float seaTime, seaFlex, seaHit;\n' + poseUniforms + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float r = length(position.xz);
        float direction = atan(position.z, position.x);
        float arm = ${squid
          ? 'max(smoothstep(.03,.34,-position.z), smoothstep(.11,.31,abs(position.x))*.85)'
          : 'smoothstep(.15,.45,r) * (1.-smoothstep(-.040,.092, position.y))'};
        float curl = sin(seaTime*2.3 + direction*2.57 - r*9.4);
        float twist = sin(seaTime*1.84 + direction*3.28 - r*8.);
        ${squid ? 'arm *= 1. - max(squidTentacle.x, squidTentacle.y);' : ''}
        transformed.y += arm * (curl*.062 + .094*seaFlex + twist*.041*seaFlex);
        transformed.x += arm * (twist*.046 + .026*seaFlex*sin(direction+seaTime));
        transformed.z += arm * (curl*.034 + seaHit*.024);
        ${squid ? `
          transformed += squidReachL * squidTentacle.x + squidReachR * squidTentacle.y;
          transformed.y += dot(squidArc, sin(squidTentacle * 3.14159));
        ` : ''}
      `);
    };
    mesh.material = material;
  });
  return uniforms;
}
function makeSeaTentacles(root) {
  const skin = new THREE.MeshStandardMaterial({ color: 0xe9c5bb, map: seaFinishArt ? seaFinishTexture('tentacle') : null,
    emissive: 0x61362e, emissiveIntensity: 0.23, roughness: 0.64, metalness: 0.03, side: THREE.DoubleSide });
  const suction = new THREE.MeshStandardMaterial({ vertexColors: Boolean(seaFinishArt), color: 0xefc3b0,
    emissive: 0x52332c, emissiveIntensity: 0.19, roughness: 0.63 });
  const cupGeometry = seaFinishArt ? seaFinishGeometry(MOBILE ? 'cupMobile' : 'cup') : new THREE.TorusGeometry(1, 0.25, 6, 10).rotateX(-Math.PI / 2);
  const cups = new THREE.InstancedMesh(cupGeometry, suction, 48);
  cups.frustumCulled = false; cups.count = 0; root.add(cups);
  const arms = Array.from({ length: 4 }, () => {
    const geometry = new THREE.BufferGeometry(), indices = [];
    const segments = MOBILE ? 20 : 24, ring = MOBILE ? 10 : 12, stride = ring + 1;
    const positions = new THREE.BufferAttribute(new Float32Array((segments + 1) * stride * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new THREE.BufferAttribute(new Float32Array((segments + 1) * stride * 2), 2);
    geometry.setAttribute('position', positions);
    for (let j = 0; j <= segments; j++) for (let i = 0; i <= ring; i++) {
      const a = j * stride + i;
      uv.setXY(a, i / ring, 1.6 * j / segments);
      if (j < segments && i < ring) indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
    geometry.setAttribute('uv', uv);
    geometry.setIndex(indices);
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(positions.array.length), 3).setUsage(THREE.DynamicDrawUsage));
    const mesh = volcanicMesh(root, geometry, skin, 0, 0, 0);
    mesh.visible = false; mesh.frustumCulled = false;
    const points = Array.from({ length: 4 }, () => new THREE.Vector3());
    const curve = new THREE.CubicBezierCurve3(...points);
    return { mesh, curve, segments, ring };
  });
  return { arms, cups, skin };
}
function drawSeaTentacle(resource, arm, radius, cups) {
  const { mesh, curve, segments, ring } = arm, stride = ring + 1;
  const geometry = mesh.geometry, positions = geometry.attributes.position, normals = geometry.attributes.normal;
  mesh.visible = true;
  for (let j = 0; j <= segments; j++) {
    const p = j / segments;
    const width = radius * (1 - p * 0.91) ** 0.73;
    const center = curve.getPoint(p, seaArtPoint);
    curve.getTangent(p, seaArtTail);
    seaArtSide.crossVectors(seaArtTail, seaUp);
    if (seaArtSide.lengthSq() < 0.001) seaArtSide.set(1, 0, 0);
    else seaArtSide.normalize();
    seaArtNormal.crossVectors(seaArtTail, seaArtSide).normalize();
    for (let i = 0; i <= ring; i++) {
      const angle = i / ring * Math.PI * 2;
      volcanicArtDir.copy(seaArtSide).multiplyScalar(Math.cos(angle)).addScaledVector(seaArtNormal, Math.sin(angle));
      positions.setXYZ(j * stride + i, center.x + volcanicArtDir.x * width, center.y + volcanicArtDir.y * width,
        center.z + volcanicArtDir.z * width);
      normals.setXYZ(j * stride + i, volcanicArtDir.x, volcanicArtDir.y, volcanicArtDir.z);
    }
    if (j < 4 || j >= segments - 2 || j % 3 !== 1) continue;
    const scale = width * 0.37;
    for (let side = -1; side <= 1 && cups < resource.cups.instanceMatrix.count; side += 2) {
      volcanicArtDir.copy(seaArtNormal).multiplyScalar(0.91).addScaledVector(seaArtSide, side * 0.4146).normalize();
      seaArtRotation.setFromUnitVectors(seaUp, volcanicArtDir);
      volcanicArtPoint.copy(center).addScaledVector(volcanicArtDir, width * 0.96);
      seaUnit.set(scale, 0.72 * scale, scale);
      seaMatrix.compose(volcanicArtPoint, seaArtRotation, seaUnit);
      resource.cups.setMatrixAt(cups++, seaMatrix);
    }
  }
  positions.needsUpdate = normals.needsUpdate = true;
  return cups;
}
function seaSquidRise(T) {
  const S = T.sea, age = S.boardedAt === null ? -1 : T.t - S.boardedAt;
  const { smoothstep } = THREE.MathUtils;
  const retreat = S.squid.retreatAt == null ? 0 : smoothstep(T.t - S.squid.retreatAt, 0, 1.97);
  return smoothstep(age, 0.38, 2.12) * (1 - retreat);
}
const squidHold = new THREE.Vector3(), squidStrike = new THREE.Vector3();
function poseSquidTentacles(T, root, uniforms, rise) {
  const Q = T.sea.squid, { smoothstep } = THREE.MathUtils;
  const port = -SEA_BOARD.deckHalf + SEA_BOARD.railingInset;
  const grip = smoothstep(rise, .45, .94);
  for (let i = 0; i < squidTips.length; i++) {
    const offset = i === 0 ? -3.1 : 3.1;
    const x = port + .95 + i * .4, d = Q.d - offset / DZ;
    squidHold.set(x, seaDeckFloor(T, d, x / BWW) + .82 + .12 * Math.sin(T.t * 1.8 + i), WZ(d));
    const strike = Q.move?.kind === 'squidSlam' ? Q.move.strikes[i] : null;
    let reach = 0, windup = 0;
    if (strike) {
      const age = T.t - Q.move.at;
      reach = smoothstep(age, strike.at - .84, strike.at - .035) * (1 - smoothstep(age, strike.at + .07, strike.at + .65));
      windup = smoothstep(age, strike.at - 1.18, strike.at - .63) * (1 - smoothstep(age, strike.at - .35, strike.at));
      squidStrike.set(WX(strike.lx), seaDeckFloor(T, strike.d, strike.lx) + .22, WZ(strike.d));
      squidHold.lerp(squidStrike, reach);
    }
    squidHold.y += windup * 3.6;
    const displacement = (i === 0 ? uniforms.squidReachL : uniforms.squidReachR).value;
    displacement.copy(root.worldToLocal(squidHold)).sub(squidTips[i]).multiplyScalar(grip);
    uniforms.squidArc.value.setComponent(i, (.048 + windup * .09 + reach * .06) * grip);
  }
}
function renderSeaTentacles(T, art) {
  const O = T.sea.octopus;
  const tentacles = art.tentacles;
  const { smoothstep, lerp } = THREE.MathUtils;
  let cups = 0;
  for (const arm of tentacles.arms) arm.mesh.visible = false;
  if (O.at !== null && (O.dead === null || T.t - O.dead < 2.64)) {
    tentacles.skin.color.setHex(O.enragedAt === null ? 0xebc7c0 : 0xffb8a1);
    tentacles.skin.emissiveIntensity = O.enragedAt === null ? 0.18 : 0.35;
    const age = T.t - O.at, fall = O.dead === null ? 0 : smoothstep(T.t - O.dead, 0.36, 2.64);
    const rise = smoothstep(age, 0.21, 2.45) * (1 - fall), z = WZ(O.d);
    for (let i = 0; i < 4 && rise > 0.005; i++) {
      const { curve } = tentacles.arms[i];
      const left = i % 2 === 0, side = left ? -1 : 1, x = side * (i < 2 ? 6.5 : 10.8);
      const cast = O.move, since = cast ? T.t - cast.at : 0;
      const strike = cast?.strikes.find(hit => hit.arm === i);
      const sweep = cast?.kind === 'sweep' && i === (cast.sign > 0 ? 1 : 0);
      const surf = cast?.kind === 'surf' && i < 2;
      const cue = strike?.at ?? (surf ? 0.85 : 0.90);
      const lead = cue - (strike?.water ? 1.32 : 0.92);
      const reach = strike ? smoothstep(since, lead, cue - 0.02) * (1 - smoothstep(since, cue, cue + 0.49))
        : sweep ? smoothstep(since, 0.12, 0.90) * (1 - smoothstep(since, 2.07, 2.60))
          : surf ? smoothstep(since, 0.05, 0.70) * (1 - smoothstep(since, 0.85, 1.60)) : 0;
      const raised = strike ? smoothstep(since, lead, cue - 0.34) *
        (1 - smoothstep(since, cue - 0.27, cue + (strike.water ? 0.36 : 0.03)))
        : sweep || surf ? smoothstep(since, 0.07, 0.46) * (1 - smoothstep(since, 0.63, 0.92)) : 0;
      const attackX = strike ? strike.lx : sweep ? seaSweepPosition(cast, since) : side * 0.52 * seaRailReach();
      const attackD = strike?.d ?? (sweep ? cast.d : seaFrontDepth() - 2.3);
      const aimX = WX(attackX), aimZ = WZ(attackD);
      const aimY = seaDeckFloor(T, attackD, attackX);
      const lift = (strike?.water ? 8.8 : 6.6) * raised;
      const pour = strike?.water ? (1 - smoothstep(since, cue + 0.05, cue + 0.66)) * smoothstep(since, lead, cue - 0.44) : 0;
      const thrash = fall * (1 - fall) * 5 * Math.sin(T.t * 12 + i * 1.9);
      curve.v0.set(side * 2.1, -4.35 - 2.2 * fall, z + 2.2);
      curve.v1.set(x + side * 2.8, -2.65 + rise * 3.5 + lift * 0.30, z + 5.5);
      curve.v2.set(lerp(x + side, aimX, reach * 0.67), -1.2 + rise * 8.4 + lift + thrash, lerp(z + 9.8, aimZ - 0.65, 0.85 * reach));
      curve.v3.set(lerp(x, aimX, reach),
        lerp(-3.01 + rise * (5.3 + 1.17 * Math.sin(T.t * 1.72 + i)), aimY + 0.28 + lift + 5.4 * pour, reach) + thrash,
        lerp(z + 5.7 + i, aimZ, reach));
      cups = drawSeaTentacle(tentacles, tentacles.arms[i], i < 2 ? 0.97 : 0.75, cups);
    }
  }
  tentacles.cups.count = cups;
  if (cups) tentacles.cups.instanceMatrix.needsUpdate = true;
}
async function loadSeaFinaleModels(art) {
  const load = key => new THREE.GLTFLoader().parseAsync(glbBuffer(window.GLB[key]), '');
  const [ship, seaGuard, squid, octopus] = await Promise.all(['ship','marine_guardian','calamar','octupus'].map(load));
  const boat = ship.scene;
  boat.rotation.y = Math.PI;
  boat.scale.set(SEA_BOARD.shipScale * SEA_BOARD.beamScale, SEA_BOARD.shipScale * 0.54, SEA_BOARD.shipScale * 0.80);
  boat.position.y = -4.94;
  boat.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (seaFinishArt) mesh.material.map = seaFinishTexture('ship');
    mesh.material.roughness = 0.74;
    mesh.material.metalness = 0.08;
    mesh.material.emissiveMap = mesh.material.map;
    mesh.material.emissive.setHex(0xb6a695);
    mesh.material.emissiveIntensity = 0.33;
  });
  art.boat.add(boat);
  art.squid = { root: squid.scene, uniforms: seaCreatureMaterial(squid.scene, true) };
  art.octopus = { root: octopus.scene, uniforms: seaCreatureMaterial(octopus.scene, false) };
  art.root.add(squid.scene, octopus.scene);
  squid.scene.scale.setScalar(29.4);
  octopus.scene.scale.setScalar(19.7);
  const model = seaGuard.scene;
  let skin;
  model.traverse(object => { if (object.isSkinnedMesh) skin = object; });
  const names = ['climb','board','roar','idle','walk','leap','hit','death'];
  const clips = Object.fromEntries(names.map(name => [name, THREE.AnimationClip.findByName(seaGuard.animations, name)]));
  if (!skin || Object.values(clips).some(clip => !clip)) {
    throw new Error('Marine guardian rig or animation missing');
  }
  const sample = new THREE.AnimationMixer(model);
  const idle = sample.clipAction(clips.idle).play(); idle.paused = true;
  sample.update(0); model.updateMatrixWorld(true);
  skin.computeBoundingBox();
  const bounds = skin.boundingBox.clone().applyMatrix4(skin.matrixWorld);
  idle.stop(); model.updateMatrixWorld(true);
  const scale = 4.02 / (bounds.max.y - bounds.min.y);
  art.guardians = SEA_GUARDIANS.map(({ tint }, i) => {
    const actor = i === 0 ? model : model.clone(true), mesh = actor.getObjectByName(skin.name);
    if (i > 0) {
      const bones = skin.skeleton.bones.map(bone => actor.getObjectByName(bone.name));
      mesh.bind(new THREE.Skeleton(bones, skin.skeleton.boneInverses.map(inverse => inverse.clone())), skin.bindMatrix);
    }
    mesh.frustumCulled = false;
    mesh.material = mesh.material.clone();
    const sculpt = model.userData.authoredTripo ? null : seaFinishArt?.guardians[i];
    if (sculpt) {
      const positions = new Float32Array(glbBuffer(sculpt));
      if (positions.length === mesh.geometry.attributes.position.array.length) {
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.attributes.position.array.set(positions);
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingSphere();
      }
      mesh.material.map = seaFinishTexture('guardian' + i);
    } else if (i > 0) mesh.material.color.lerp(new THREE.Color(tint), 0.35);
    mesh.material.roughness = 0.66; mesh.material.metalness = 0.09;
    mesh.material.emissiveMap = mesh.material.map; mesh.material.emissive.setHex(tint);
    const joint = name => mesh.skeleton.bones.find(bone => bone.name.endsWith(name));
    const arms = ['Left', 'Right'].flatMap((side, i) => {
      const upper = joint(side + 'Arm'), lower = joint(side + 'ForeArm'), hand = joint(side + 'Hand');
      return upper && lower && hand ? [
        { bone: upper, end: lower, goal: new THREE.Vector3(i ? 0.42 : -0.42, -0.65, 1).normalize(), saved: new THREE.Quaternion() },
        { bone: lower, end: hand, goal: new THREE.Vector3(i ? 0.8 : -0.8, 0.47, 0.62).normalize(), saved: new THREE.Quaternion() },
      ] : [];
    });
    const windup = { saved: new THREE.Quaternion(), neck: joint('Head'), back: joint('Spine2'), arms, curled: false };
    const group = new THREE.Group(), frame = new THREE.Group();
    frame.scale.setScalar(scale); frame.position.y = -bounds.min.y * scale;
    frame.add(actor); group.add(frame); art.root.add(group);
    group.visible = false;
    const mixer = new THREE.AnimationMixer(actor);
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)]));
    return { group, mesh, mixer, actions, windup };
  });
  events.push({ seaModels: ['ship','guardian','squid','octopus'], guardianAnimations: Object.keys(clips) });
}
function buildSeaDeck(boat, root) {
  if (seaFinishArt) return buildModelledSeaDeck(boat, root);
  const { deck, deckHalf, rampHalf, stern, bow } = SEA_BOARD;
  const planks = canvasTex(256, 256, (g, w, h) => {
    const colors = ['#755341', '#685043', '#795c48', '#624635', '#755645', '#80624e', '#685044', '#71543f'];
    for (let i = 0; i < colors.length; i++) {
      const x = i * 32, seam = (i * 83 + 52) % h;
      g.fillStyle = colors[i]; g.fillRect(x, 0, 32, h);
      g.fillStyle = '#34271f'; g.fillRect(x, 0, 2, h); g.fillRect(x + 2, seam, 30, 2);
      g.fillStyle = '#9c775a'; g.fillRect(x + 2, 0, 1, h);
      for (let j = 0; j < 9; j++) {
        g.fillStyle = j % 2 ? '#3a2a1b39' : '#b58f6549';
        g.fillRect(x + 4 + j * 3, (i * 69 + j * 47) % 187, 1, 33 + (j * 17) % 61);
      }
      g.fillStyle = '#352d27';
      for (const offset of [7, 24]) for (const head of [-6, 7]) g.fillRect(x + offset, (seam + head + h) % h, 2, 2);
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(4, 5);
  const wood = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.79, emissive: 0x614b3a, emissiveIntensity: 0.35 });
  const deckLength = (stern + bow) * DZ, centerZ = (stern - bow) * DZ / 2;
  const surface = volcanicMesh(boat, new THREE.PlaneGeometry(2 * deckHalf, deckLength).rotateX(-Math.PI / 2), wood, 0, 0, centerZ);
  surface.receiveShadow = true;
  const railings = M(), gangway = M(), railHeight = 0.84;
  for (const side of [-1, 1]) {
    const x = side * (deckHalf - 0.12);
    for (let i = 0; i < 5; i++) {
      const boardY = -0.24 - i * 0.52;
      add(railings, G.box, i % 2 ? '#59392b' : '#644735', 0, x - side * i * 0.065,
        boardY, centerZ, 0.38, 0.49, deckLength - i * 0.44);
    }
    add(railings, G.box, '#463126', 0, x, -0.12, centerZ, 0.42, 0.36, deckLength);
    add(railings, G.box, '#8d684b', 0, x, railHeight, centerZ, 0.26, 0.16, deckLength);
    for (let z = -bow * DZ + 0.20; z < stern * DZ; z += 2.12) {
      add(railings, G.box, '#634839', 0, x, 0.39, z, 0.20, 1.00, 0.20);
    }
    for (const z of [-bow * DZ + 0.10, stern * DZ - 0.10]) {
      const span = z < 0 ? deckHalf : deckHalf - rampHalf;
      const railX = side * (deckHalf - span * 0.5);
      for (let i = 0; i < 4; i++) {
        add(railings, G.box, i % 2 ? '#59392b' : '#644735', 0, railX, -0.23 - i * 0.48, z, span, 0.46, 0.32);
      }
      add(railings, G.box, '#8d684b', 0, railX, railHeight, z, span, 0.15, 0.24);
      for (let offset = 0.15; offset < span; offset += 2.2) {
        add(railings, G.box, '#634839', 0, side * (deckHalf - offset), 0.40, z, 0.19, 0.99, 0.2);
      }
    }
  }
  const rampStart = FOREST_BRIDGE_END, rampEnd = seaBoardDepth();
  const planksAlong = Math.ceil((rampEnd - rampStart) * DZ / 0.46);
  const rampY = d => deck * seaRampProgress(d);
  for (let i = 0; i < planksAlong; i++) {
    const from = THREE.MathUtils.lerp(rampStart, rampEnd, i / planksAlong);
    const to = THREE.MathUtils.lerp(rampStart, rampEnd, (i + 1) / planksAlong);
    const run = (to - from) * DZ, rise = rampY(to) - rampY(from), y = (rampY(from) + rampY(to)) * 0.5;
    const z = WZ((from + to) * 0.5), pitch = Math.atan2(rise, run), length = Math.hypot(run, rise);
    add(gangway, G.box, i % 3 === 1 ? '#775640' : '#86644b', 0, 0, y - 0.08, z, 2 * rampHalf + 0.42, 0.20, length + 0.018, pitch);
    for (const side of [-1, 1]) {
      const x = side * (rampHalf + 0.19);
      add(gangway, G.box, '#73553e', 0, x, y + railHeight, z, 0.13, 0.13, length + 0.03, pitch);
      if (i % 4 === 0) add(gangway, G.box, '#61452f', 0, x, y + 0.42, z, 0.17, 1.05, 0.18);
    }
  }
  boat.add(new THREE.Mesh(build(railings), MAT));
  root.add(new THREE.Mesh(build(gangway), MAT));
}
function buildModelledSeaDeck(boat, root) {
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.81,
    emissive: 0x554239, emissiveIntensity: 0.27 });
  const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, metalness: 0.32,
    emissive: 0x664529, emissiveIntensity: 0.24 });
  const glass = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffd6a0, toneMapped: false });
  const materials = [glass, wood, iron];
  function piece(parent, name, x = 0, y = 0, z = 0) {
    const mesh = volcanicMesh(parent, seaFinishGeometry(name), materials, x, y, z);
    mesh.receiveShadow = name === 'deck' || name === 'ramp';
    return mesh;
  }
  function fittings(parent, name, positions, radius = 0, height = 0, guiding = false) {
    const mesh = new THREE.InstancedMesh(seaFinishGeometry(name), materials, positions.length);
    const placement = new THREE.Matrix4();
    for (const [i, [x, z]] of positions.entries()) {
      mesh.setMatrixAt(i, placement.makeTranslation(x, 0, z));
      if (!radius) continue;
      const light = volcanicSprite(parent, glowTex, guiding ? 0xffcb78 : 0xffad62, guiding ? 0.52 : 0.60);
      light.position.set(x, height, z);
      light.scale.set(radius, radius, 1);
      if (guiding) {
        const core = volcanicSprite(parent, glowTex, 0xffedb2, 0.80);
        core.position.copy(light.position);
        core.scale.set(0.70, 0.95, 1);
      }
    }
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
  piece(boat, 'deck');
  piece(boat, 'rails');
  piece(root, 'ramp', 0, 0, WZ(FOREST_BRIDGE_END));
  const landmarks = new THREE.Group(); root.add(landmarks);
  const positions = (x, depths) => depths.flatMap(z => [[-x, z], [x, z]]);
  const firstLight = VOLCANIC_BRIDGE.finish + 19;
  const lastLight = FOREST_BRIDGE_END - 3;
  const lightCount = 8;
  const guide = Array.from({ length: lightCount }, (_, i) => WZ(THREE.MathUtils.lerp(firstLight, lastLight, i / (lightCount - 1))));
  fittings(landmarks, 'dockLight', positions(2.75, guide), 3.3, 2.66, true);
  fittings(boat, 'mooring', positions(9.05, [-12.9, 12.47]));
  fittings(boat, 'deckLight', positions(9.26, [-10.72, -1.55, 7.85]), 1.81, 0.815);
  return landmarks;
}

function makeSeaLane(root) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return volcanicMesh(root, geometry, new THREE.ShaderMaterial({
    uniforms: { progress: { value: 0 }, strength: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec2 laneUV;
      void main() {
        laneUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 laneUV;
      uniform float progress, strength;
      void main() {
        float y = abs(laneUV.y - .5);
        float ends = smoothstep(0., .055, laneUV.x) * (1. - smoothstep(.945, 1., laneUV.x));
        float x = fract(laneUV.x*8. - progress*1.4);
        float arrow = (1. - smoothstep(.036,.13, abs(x - (.63 - y*1.15)))) *
            (1. - smoothstep(.29, .38, y));
        float edge = smoothstep(.429,.464,y) * (1. - smoothstep(.472,.50,y));
        float front = 1. - smoothstep(.04, .25, abs(laneUV.x - max(0.,progress)));
        gl_FragColor = vec4(mix(vec3(.20,.60,.71), vec3(.57,.88,.94), arrow), ends *
            strength * (.17 + edge*.42 + arrow*.33 + front*.22));
        #include <colorspace_fragment>
      }`,
  }), 0, 0, 0, SEA_BOARD.deckHalf * 1.96, 1, 2 * SEA_SQUID_WAVE.halfDepth);
}

function buildSeaSquidWave(root) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, strength: { value: 0 } }, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `
      uniform float clock, strength;
      varying vec2 surface;
      void main() {
        surface = uv;
        float width = pow(sin(uv.y * 3.14159), .62);
        float crest = sin(3.14159 * pow(uv.x, 2.2));
        float height = max(0., crest) * (.90 + .12*sin(uv.y*16. + clock*11.));
        float lip = .48 * smoothstep(.55, .84, uv.x) * sin(uv.y * 3.14159);
        vec3 wave = vec3(2.90*(uv.x-.56) - lip, (1.72*height+lip)*width*strength + .06, ${SEA_SQUID_WAVE.halfDepth * 2.43}*(uv.y-.5));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(wave, 1.);
      }`,
    fragmentShader: `
      uniform float clock, strength;
      varying vec2 surface;
      void main() {
        float edges = smoothstep(0., .14, surface.y) * (1.-smoothstep(.86,1.,surface.y));
        float breakWater = sin(surface.y*58. + surface.x*35. - clock*16.) * sin(surface.y*19. + clock*14.);
        float foam = smoothstep(.70,.88,surface.x + breakWater*.14);
        float sheet = smoothstep(.0,.28,surface.x) * (1.-smoothstep(.88,1.,surface.x));
        vec3 color = mix(vec3(.09,.37,.48), vec3(.77,.94,1.), foam);
        gl_FragColor = vec4(color, strength*edges*sheet*(.46+.38*foam));
        #include <colorspace_fragment>
      }`,
  });
  const wave = volcanicMesh(root, new THREE.PlaneGeometry(1, 1, 14, 13), material, 0, 0, 0);
  wave.frustumCulled = false;
  return wave;
}
function buildSeaFinaleArt() {
  const root = new THREE.Group(), boat = new THREE.Group();
  world.add(root);
  root.add(boat);
  const ocean = buildSeaOcean(root);
  const landmarks = buildSeaDeck(boat, root);
  const shore = FOREST_BRIDGE_END, parts = M();
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      add(parts, G.box, '#543d31', 0, side * (2.15 + j * 1.67), 0.18, WZ(shore) - 0.23, 1.73, 0.76, 0.83);
    }
    for (const x of [side * 1.53, side * 4.92]) {
      add(parts,G.box,'#634a37',0,x,0.62,WZ(shore) - 0.50,0.32,1.48,0.30);
    }
  }
  const pontoon = new THREE.Mesh(build(parts), MAT);
  root.add(pontoon);
  const tentacles = makeSeaTentacles(root);
  const foam = Array.from({ length: 10 }, () => volcanicSprite(root, glowTex, 0xaddefa, 0.67));
  const jets = volatileSpark(root, 1, 135);
  const streams = volcanicInstances(root, new THREE.CylinderGeometry(0.32, 0.48, 1, 5), 94, true);
  streams.material.opacity = 0.46;
  const waterMist = Array.from({ length: 3 }, () => volcanicSprite(root, glowTex, 0x91d8f4, 0.15));
  const trails = volatileSpark(root, 1, 27);
  const bolt = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',
    new THREE.BufferAttribute(new Float32Array(12 * 6), 3).setUsage(THREE.DynamicDrawUsage)),
    new THREE.LineBasicMaterial({ color: 0xe5f6ff, transparent: true, toneMapped: false,
      depthWrite: false, blending: THREE.AdditiveBlending }));
  bolt.frustumCulled = false; root.add(bolt);
  const wake = volcanicMesh(root, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0xa8d9fd, depthWrite: false, transparent: true,
      blending: THREE.AdditiveBlending }), 0, 0, 0);
  const squidWave = buildSeaSquidWave(root), squidLane = makeSeaLane(root);
  const squidFoam = volcanicMesh(root, wake.geometry, wake.material.clone(), 0, 0, 0,
    SEA_BOARD.deckHalf * 2.09, 1, SEA_SQUID_WAVE.halfDepth * 2.4);
  squidFoam.material.color.setHex(0x76cde1);
  const warningPlane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const warnings = makeVolcanicFootprints(root, warningPlane, 3, 0x94daf4);
  const squidWarnings = makeVolcanicFootprints(root, warningPlane, 2, 0xffb78a);
  const guardianWarnings = makeVolcanicFootprints(root, warningPlane, SEA_GUARDIAN_ATTACK_LIMIT + 2, 0xffb582);
  const spines = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0xf2ffff, emissive: 0x22536b, emissiveIntensity: 0.49, roughness: 0.49, flatShading: true }), SEA_SPINE_SITES.length * 2);
  spines.frustumCulled = false; spines.count = 0; root.add(spines);
  const sun = volcanicSprite(root, glowTex, 0xffb75f, 0.95);
  sun.position.set(8, 19.0, WZ(seaCenter()) - 95); sun.scale.set(60, 37, 1);
  const art = { root, boat, ocean, landmarks, foam, jets, streams, waterMist, trails, bolt, wake, squidWave,
    squidLane, squidFoam, warnings, squidWarnings, guardianWarnings, spines, sun, tentacles };
  loadSeaFinaleModels(art).catch(error => console.warn('Sea finale models did not load', error));
  return art;
}

const seaCurlFrom = new THREE.Vector3(), seaCurlTo = new THREE.Vector3();
const seaCurlWorld = new THREE.Quaternion(), seaCurlLocal = new THREE.Quaternion(), seaCurlHeading = new THREE.Quaternion();
function poseSeaSpineArms(actor, strength) {
  actor.group.getWorldQuaternion(seaCurlHeading);
  for (const { bone, end, goal, saved } of actor.windup.arms) {
    saved.copy(bone.quaternion);
    end.getWorldPosition(seaCurlFrom).sub(bone.getWorldPosition(seaCurlTo)).normalize();
    seaCurlTo.copy(goal).applyQuaternion(seaCurlHeading);
    seaCurlWorld.setFromUnitVectors(seaCurlFrom, seaCurlTo).multiply(bone.getWorldQuaternion(seaCurlLocal));
    bone.parent.getWorldQuaternion(seaCurlLocal).invert().multiply(seaCurlWorld);
    bone.quaternion.slerp(seaCurlLocal, strength * 0.83);
  }
  actor.windup.curled = true;
}

function renderSeaGuardian(T, G, art) {
  const S = T.sea, actor = art.guardians?.[G.index];
  if (!actor) return;
  const intro = G.index === 0 && S.cinematic?.kind === 'boarding' ? S.cinematic : null;
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const age = intro ? T.t - intro.at : 0, deadAge = G.dead === null ? 0 : T.t - G.dead;
  actor.group.visible = S.boardedAt !== null && (intro ? age >= 2.32 : G.arrivedAt !== null) && deadAge < 2.05;
  if (!actor.group.visible) return;
  let d = G.d, lx = G.lx, lift = seaGuardianLift(T, G), yaw = G.yaw;
  let clip = G.walking ? 'walk' : 'idle', phase = G.walking ? THREE.MathUtils.euclideanModulo(G.travel / 2.36, 1)
    : (T.t + G.index * 0.79) % 3.3 / 3.3;
  if (intro) {
    const rise = smoothstep(age, 2.32, 5.38);
    lx = lerp(12.4, WX(G.lx), rise) / BWW;
    d = seaCenter() + lerp(58, SEA_GUARDIANS[0].d, smoothstep(age, 2.95, 5.38));
    yaw = lerp(-0.10, -0.36, smoothstep(age, 4.6, 5.48));
    lift = -6.4 * (1 - rise);
    if (age < 3.98) { clip = 'climb'; phase = (age - 2.32) / 1.66; }
    else if (age < 5.41) { clip = 'board'; phase = (age - 3.98) / 1.43; }
    else { clip = 'roar'; phase = clamp((age - 5.40) / 2.2, 0, 1); }
  } else if (G.dead !== null) {
    clip = 'death'; phase = clamp(deadAge / 1.79, 0, 1);
  } else if (!seaGuardianReady(T, G)) {
    const elapsed = T.t - G.arrivedAt, side = Math.sign(G.lx);
    const rise = smoothstep(elapsed, 0, 1.82);
    const board = smoothstep(elapsed, 0.55, 1.90);
    lx = lerp(side * 12.8 / BWW, G.lx, board);
    d = G.d + 3.2 * (1 - board);
    yaw = lerp(-side * 1.32, G.yaw, board);
    lift = -5.8 * (1 - rise);
    if (elapsed < 1.05) { clip = 'climb'; phase = elapsed / 1.05; }
    else if (elapsed < 1.84) { clip = 'board'; phase = (elapsed - 1.05) / 0.79; }
    else { clip = 'roar'; phase = (elapsed - 1.84) / (SEA_GUARDIAN_ENTRY_TIME - 1.84); }
  } else if (G.move?.markers || G.move?.kind === 'water') {
    clip = 'idle'; phase = 0.17;
  } else if (G.move) {
    clip = G.move.kind; phase = clamp((T.t - G.move.at) / SEA_GUARDIAN_MOVES[clip].length, 0, 1);
  } else if (T.t - G.flash < 0.35) {
    clip = 'hit'; phase = (T.t - G.flash) / 0.35;
  }
  actor.group.position.set(WX(lx), seaDeckFloor(T, d, lx) + lift, WZ(d));
  actor.group.rotation.y = yaw;
  const { neck, back } = actor.windup;
  if (back && actor.windup.applied) back.quaternion.copy(actor.windup.saved);
  if (neck && actor.windup.applied) neck.quaternion.copy(actor.windup.neckSaved);
  if (actor.windup.curled) for (const { bone, saved } of actor.windup.arms) bone.quaternion.copy(saved);
  actor.windup.curled = false;
  actor.windup.applied = false;
  sampleBlendedActor(actor, G, clip, phase, T.t);
  let cue = 0;
  if (G.move && !G.move.impact && G.dead === null) {
    const { kind, at } = G.move, elapsed = T.t - at, impact = SEA_GUARDIAN_MOVES[kind].impact;
    const special = Boolean(G.move.markers), spit = kind === 'water';
    const release = SEA_GUARDIAN_MOVES[kind].launch ?? (special ? impact : impact * 0.77);
    cue = smoothstep(elapsed, 0.03, special ? release * 0.54 : impact * 0.57) *
      (1 - smoothstep(elapsed, special ? release - 0.11 : release, special ? release + 0.22 : impact - 0.015));
    const twist = special ? 0 : (G.index % 2 ? -1 : 1) * 0.12 * cue;
    if (back) {
      actor.windup.saved.copy(back.quaternion);
      back.rotateX((special ? 0.52 : spit ? 0.24 : 0.29) * cue);
      back.rotateZ(twist);
    }
    if (neck) {
      actor.windup.neckSaved ??= new THREE.Quaternion();
      actor.windup.neckSaved.copy(neck.quaternion);
      neck.rotateX((special ? 0.20 : spit ? -0.34 : -0.14) * cue);
      neck.rotateZ(-0.34 * twist);
    }
    actor.windup.applied = true;
    if (special && cue > 0.001) poseSeaSpineArms(actor, cue);
  }
  actor.mesh.material.emissiveIntensity = T.t - G.flash < 0.16 ? 0.69 : 0.32 + 0.22 * cue;
}

const SEA_SPINE_SITES = [
  [-0.88, -0.18, -0.17], [0.88, -0.18, -0.17],
  [-0.57, 0.02, -0.48], [0.57, 0.02, -0.48],
  [-0.32, -0.40, -0.52], [0.32, -0.40, -0.52], [0, 0.29, -0.48],
];
const seaSpineOrigin = new THREE.Vector3(), seaSpineBase = new THREE.Vector3();
const seaSpinePoint = new THREE.Vector3(), seaSpineTarget = new THREE.Vector3(), seaSpineDir = new THREE.Vector3();
const seaSpineYaw = new THREE.Quaternion();
function renderSeaSpines(T, art) {
  const { spines } = art;
  let count = 0;
  if (!T.crossing.death && !T.end) for (const guardian of T.sea.guardians) {
    const actor = art.guardians?.[guardian.index];
    if (guardian.dead === null && guardian.move?.markers && actor?.group.visible && actor.windup.back) {
      count = renderGuardianSpines(T, guardian.move, actor, spines, count);
    }
  }
  finishVolcanicInstances(spines, count);
}
function renderGuardianSpines(T, move, actor, spines, count) {
  const { at, kind, markers } = move, { length, impact, launch } = SEA_GUARDIAN_MOVES[kind];
  const { smoothstep, clamp } = THREE.MathUtils;
  const age = T.t - at, rain = kind === 'spikeRain';
  const color = rain ? 0xd3a9fa : 0xa2e1db;
  actor.windup.back.getWorldPosition(seaSpineOrigin);
  actor.group.getWorldQuaternion(seaSpineYaw);
  if (rain && age >= launch) {
    const travel = clamp((age - launch) / (impact - launch), 0, 1);
    for (const [i, { lx, d }] of markers.entries()) {
      seaSpineBase.set((i - 1) * 0.42, 0.24, -0.35).applyQuaternion(seaSpineYaw).add(seaSpineOrigin);
      seaSpineTarget.set(WX(lx), seaDeckFloor(T, d, lx) + 0.64, WZ(d));
      const arcHeight = 6.25 + i * 0.47;
      seaSpinePoint.copy(seaSpineBase).lerp(seaSpineTarget, travel);
      seaSpinePoint.y += Math.sin(Math.PI * travel) * arcHeight;
      seaSpineDir.copy(seaSpineTarget).sub(seaSpineBase);
      seaSpineDir.y += Math.PI * Math.cos(Math.PI * travel) * arcHeight;
      const span = 1.08 * (1 - smoothstep(age, impact + 0.10, length));
      volcanicInstanceAt(spines, count++, seaSpinePoint, 0.24 * span, span, 0.20 * span, color, seaSpineDir.normalize());
    }
  } else {
    const growth = rain ? smoothstep(age, 0.15, launch)
      : smoothstep(age, 0.43, impact) * (1 - smoothstep(age, impact + 0.16, length));
    if (growth > 0.001) for (const [i, [x, y, z]] of SEA_SPINE_SITES.entries()) {
      seaSpinePoint.set(x, y, z).applyQuaternion(seaSpineYaw).add(seaSpineOrigin);
      seaSpineDir.set(x * 0.9, 0.35 + i * 0.06, z * 0.85).normalize().applyQuaternion(seaSpineYaw);
      const span = (rain ? 0.83 : 1.38) * (0.88 + 0.16 * (i % 3)) * growth;
      volcanicInstanceAt(spines, count++, seaSpinePoint, span * 0.19, span, span * 0.16,
        i % 2 ? color : 0xecf5ff, seaSpineDir);
    }
  }
  return count;
}

function renderSeaCreatures(T, art) {
  const S = T.sea, O = S.octopus;
  const { smoothstep } = THREE.MathUtils;
  if (art.squid) {
    const { root, uniforms } = art.squid;
    const rise = seaSquidRise(T);
    root.visible = rise > 0.02 && O.at === null;
    if (root.visible) {
      const move = S.squid.move, age = move ? T.t - move.at : 0;
      const surge = move ? smoothstep(age, 0.04, 0.80) * (1 - smoothstep(age, 0.94, 1.60)) : 0;
      root.position.set(-16.0 - (1 - rise) * 3.8 + surge * 0.75,
        -11.3 + rise * 14.3 + Math.sin(T.t * 2.2) * 0.40 + surge * 0.85, WZ(S.squid.d));
      root.rotation.set(-0.43 * rise + 0.04 * Math.sin(T.t * 2) + surge * 0.16, -1.10, -0.25 * rise - surge * 0.21);
      uniforms.seaTime.value = T.t;
      uniforms.seaFlex.value = rise * (0.64 + surge * 0.65);
      poseSquidTentacles(T, root, uniforms, rise);
    }
  }
  if (art.octopus) {
    const { root, uniforms } = art.octopus, emerge = O.at === null ? -1 : T.t - O.at;
    const deadAge = O.dead === null ? -1 : T.t - O.dead;
    const fall = smoothstep(deadAge, 0.28, 2.67), convulsion = Math.sin(Math.PI * smoothstep(deadAge, 0, 1.22));
    root.visible = emerge >= 0 && fall < 1;
    if (root.visible) {
      const fury = O.enragedAt === null ? 0 : smoothstep(T.t - O.enragedAt, 0, 0.8);
      const height = -6.8 + smoothstep(emerge, 0.09, 3.03) * 10.7 + 0.32 * fury;
      root.position.set(WX(O.lx) + .18 * Math.sin(T.t * 1.3) + fall * 3.0, height - fall * 10.4 + .21 * Math.sin(T.t * 1.66) + convulsion * 1.25, WZ(O.d));
      root.rotation.set(-0.14 + 0.098 * Math.sin(T.t * 1.27) + fall * 0.83 - convulsion * 0.46,
        Math.PI + 0.13 * Math.sin(T.t * 1.3), 0.04 * Math.cos(T.t * 1.9) + convulsion * 0.08 * Math.sin(T.t * 17.0));
      uniforms.seaTime.value = T.t;
      uniforms.seaFlex.value = O.move ? 1 : 0.26 + convulsion * 0.75;
      uniforms.seaHit.value = 1 - smoothstep(T.t - O.flash, 0.02, 0.32);
      root.traverse(mesh => {
        if (mesh.isMesh) mesh.material.emissiveIntensity = T.t - O.flash < 0.17 ? 0.82 : 0.36 + 0.17 * fury;
      });
    }
  }
}
const seaJetSource = new THREE.Vector3(), seaJetTarget = new THREE.Vector3(), seaJetPath = new THREE.Vector3();
function renderSeaJet(art, count, head, tail, arc, width) {
  seaJetPath.subVectors(seaJetTarget, seaJetSource);
  const sideLength = Math.hypot(seaJetPath.x, seaJetPath.z) || 1;
  const sideX = seaJetPath.z / sideLength, sideZ = -seaJetPath.x / sideLength;
  const steps = MOBILE ? 24 : 33;
  for (let i = 0; i < steps && count < art.streams.instanceMatrix.count; i++) {
    const p = head - (head - tail) * i / steps;
    const spread = width * (0.35 + 0.85 * p);
    const offset = Math.sin(i * 2.39996) * spread;
    volcanicArtPoint.lerpVectors(seaJetSource, seaJetTarget, p);
    volcanicArtPoint.x += sideX * offset;
    volcanicArtPoint.y += 4 * arc * p * (1 - p) + Math.cos(i * 2.39996) * spread * 0.68;
    volcanicArtPoint.z += sideZ * offset;
    volcanicArtDir.copy(seaJetPath);
    volcanicArtDir.y += 4 * arc * (1 - 2 * p);
    volcanicArtDir.normalize();
    const radius = spread * (i % 3 === 0 ? 1.03 : 0.71);
    volcanicInstanceAt(art.streams, count++, volcanicArtPoint, radius, Math.max(0.29, sideLength * 0.134), radius,
      i % 3 ? 0x8ed8f6 : 0xe0f7ff, volcanicArtDir);
  }
  return count;
}
function renderSeaWaterEffects(T, art) {
  const S = T.sea, O = S.octopus;
  const { clamp, smoothstep } = THREE.MathUtils, death = T.crossing.death;
  const active = !death && !T.end;
  const splashFade = T.end ? 0 : death ? 1 - smoothstep(T.t - death.at, 0, 0.24) : 1;
  let droplets = 0, streams = 0, arrows = 0;
  art.bolt.visible = false;
  for (const [i, glow] of art.foam.entries()) {
    const hit = S.splashes.at(-i - 1), age = hit ? T.t - hit.at : Infinity;
    glow.visible = splashFade > 0 && age < 1.13;
    if (!glow.visible) continue;
    const x = WX(hit.lx), z = WZ(hit.d), s = hit.size, blue = hit.kind === 'water' || hit.kind === 'lightning';
    glow.position.set(x, hit.y + 0.15 + age * 0.75, z);
    glow.scale.set(s * (3.10 + age * 1.8), s * (0.96 + age * 1.25), 1);
    glow.material.color.setHex(blue ? 0x99dafa : 0xffb04e);
    glow.material.opacity = (1 - age / 1.13) ** 2 * 0.73 * splashFade;
    if (!active) continue;
    for (let j = 0; j < (MOBILE ? 22 : 30) && droplets < art.jets.instanceMatrix.count; j++) {
      const theta = j * 2.39996 + i * 0.61, v = 1.4 + j % 8 * 0.41;
      const height = s * (v * age - age * age * 3.85);
      if (height <= 0.04) continue;
      const spread = age * s * v * (0.75 + (j % 3) * 0.10);
      volcanicArtPoint.set(x + Math.cos(theta) * spread, hit.y + height, z + Math.sin(theta) * spread);
      volcanicArtDir.set(Math.cos(theta), 0.9 - age * 2.2, Math.sin(theta)).normalize();
      const radius = (0.045 + (j % 4) * 0.018) * s * (1.18 - age * 0.74);
      volcanicInstanceAt(art.jets, droplets++, volcanicArtPoint, radius, radius * (1.35 + j % 3), radius,
        blue ? j % 3 ? 0x93cbe7 : 0xe8f4ff : j % 2 ? 0xff6736 : 0xffd276, volcanicArtDir);
    }
    if (hit.kind === 'lightning' && age < 0.33 && !art.bolt.visible) {
      art.bolt.visible = true;
      const data = art.bolt.geometry.attributes.position;
      let lx = x, ly = hit.y, lz = z;
      for (let j = 0; j < 12; j++) {
        data.setXYZ(j * 2, lx, ly, lz);
        lx = x + (j % 2 ? -.68 : .55) * (1 + j * 0.16);
        ly = hit.y + (j + 1) * 2.72;
        lz = z - j * 0.37;
        data.setXYZ(j * 2 + 1, lx, ly, lz);
      }
      data.needsUpdate = true;
      art.bolt.material.opacity = 1 - age * 2.5;
    }
  }
  if (active) for (const special of S.specials) {
    if (special.power !== 'skyArrows' || !special.target) continue;
    const age = T.t - special.at, e = special.target;
    for (let j = 0; j < (MOBILE ? 18 : 23) && arrows < art.trails.instanceMatrix.count; j++) {
      const p = (age - j * 0.013) / 0.87;
      if (p < 0 || p > 1) continue;
      const phi = j * 2.399963, x = WX(e.lx) + Math.cos(phi) * (0.50 + j * 0.11);
      const z = WZ(e.d) + Math.sin(phi) * (0.50 + j * 0.10);
      const y = e.type === 'guardian' ? seaDeckFloor(T, e.d, e.lx) : 2.8;
      volcanicArtPoint.set(x + (1 - p) * 6.3, y + (1 - p) * 24, z - (1 - p) * 23);
      volcanicArtDir.set(-6.3, -24, 23).normalize();
      volcanicInstanceAt(art.trails, arrows++, volcanicArtPoint, 0.070, 0.89, 0.069,
        j % 3 ? 0xc09cff : 0xeed6ff, volcanicArtDir);
    }
  }
  const move = active ? O.move : null;
  const age = move ? T.t - move.at : 0;
  for (const warning of art.warnings) warning.visible = false;
  for (const mist of art.waterMist) mist.visible = false;
  for (const warning of art.guardianWarnings) warning.visible = false;
  let warningCount = 0;
  if (active) for (const { kind, targetX, targetD, markers, at } of seaGuardianWindups(S)) {
    const { radius, impact, color } = SEA_GUARDIAN_MOVES[kind];
    for (const { lx, d } of markers ?? [{ lx: targetX, d: targetD }]) {
      const warning = art.guardianWarnings[warningCount++];
      drawSeaWarning(T, warning, lx, d, radius, (T.t - at) / impact, kind === 'water');
      warning.material.uniforms.warningColor.value.setHex(color);
    }
  }
  const jetter = active ? S.guardians.find(G => G.move?.kind === 'water' && G.dead === null) : null;
  const jetActor = jetter ? art.guardians?.[jetter.index] : null;
  if (jetActor?.windup.neck) {
    const { launch, impact } = SEA_GUARDIAN_MOVES.water;
    const jet = jetter.move, flight = (T.t - jet.at - launch) / (impact - launch);
    if (flight > 0 && flight < 1.17) {
      jetActor.windup.neck.getWorldPosition(seaJetSource);
      seaJetSource.x += Math.sin(jetter.yaw) * 0.48;
      seaJetSource.y -= 0.08;
      seaJetSource.z += Math.cos(jetter.yaw) * 0.48;
      seaJetTarget.set(WX(jet.targetX), seaDeckFloor(T, jet.targetD, jet.targetX) + 0.16, WZ(jet.targetD));
      streams = renderSeaJet(art, streams, clamp(flight, 0, 1), smoothstep(flight, 0.49, 1.18), 0.76, 0.36);
    }
  }
  const squid = active ? S.squid.move : null;
  const wave = squid?.kind === 'squidWave' ? squid : null;
  art.squidWave.visible = false;
  art.squidLane.visible = false;
  art.squidFoam.visible = false;
  for (const mark of art.squidWarnings) mark.visible = false;
  if (wave) {
    const p = seaSquidProgress(T, wave), x = seaSquidWaveX(clamp(p, 0, 1));
    const height = seaDeckFloor(T, wave.d, x / BWW) - (1 - smoothstep(x, -11.4, -SEA_BOARD.deckHalf)) * 1.53;
    art.squidWave.visible = p >= -0.10 && p <= 1.18;
    art.squidWave.position.set(x, height, WZ(wave.d));
    if (p < 1) {
      art.squidLane.visible = true;
      art.squidLane.position.set(0, seaDeckFloor(T, wave.d, 0) + 0.115, WZ(wave.d));
      art.squidLane.material.uniforms.progress.value = clamp(p, 0, 1);
      art.squidLane.material.uniforms.strength.value = smoothstep(p, -0.75, -0.38) * (1 - smoothstep(p, 0.64, 1));
    }
    art.squidWave.material.uniforms.clock.value = T.t;
    art.squidWave.material.uniforms.strength.value = (0.25 + 0.75 * smoothstep(p, -0.26, 0.13)) * (1 - smoothstep(p, 0.92, 1.18));
    if (p > 0.05 && p < 1.02) {
      const strength = art.squidWave.material.uniforms.strength.value;
      for (let i = 0; i < 14 && droplets < art.jets.instanceMatrix.count; i++) {
        const strip = i / 13, spray = (T.t * 2.7 + i * 0.617) % 1;
        const arch = Math.sin(Math.PI * strip);
        volcanicArtPoint.set(x + 0.30 + spray * 0.88, height + arch * strength * (1.31 + spray * 1.54),
          WZ(wave.d) + (strip - 0.5) * SEA_SQUID_WAVE.halfDepth * 2.08);
        volcanicArtDir.set(0.64, 0.95 - spray * 1.58, (strip - 0.5) * 0.59).normalize();
        const radius = 0.10 * arch * strength * (1 - spray * 0.62);
        volcanicInstanceAt(art.jets, droplets++, volcanicArtPoint, radius, 0.46 * arch * strength, radius, 0xcdeeff, volcanicArtDir);
      }
    }
    art.squidFoam.visible = p < 0.52;
    art.squidFoam.position.set(0, seaDeckFloor(T, wave.d, 0) + 0.08, WZ(wave.d));
    art.squidFoam.material.opacity = smoothstep(p, -0.63, -0.12) * (1 - smoothstep(p, 0.12, 0.52)) * 0.55;
    const travel = (T.t - wave.at - 0.40) / (SEA_SQUID_WAVE.warning - 0.40);
    if (art.squid?.root.visible && travel > 0 && travel < 1.30) {
      seaJetSource.copy(art.squid.root.position);
      seaJetSource.x += 2.65; seaJetSource.y += 1.34; seaJetSource.z -= 0.42;
      seaJetTarget.set(-SEA_BOARD.deckHalf - 0.45, seaDeckFloor(T, wave.d, -1) + 0.55, WZ(wave.d));
      streams = renderSeaJet(art, streams, clamp(travel, 0, 1), smoothstep(travel, 0.50, 1.30), 1.38, 0.65);
    }
  } else if (squid?.kind === 'squidSlam') {
    const age = T.t - squid.at;
    for (const [i, strike] of squid.strikes.entries()) {
      if (strike.fired) continue;
      drawSeaWarning(T, art.squidWarnings[i], strike.lx, strike.d, SEA_SQUID_SLAM.radius, clamp(age / strike.at, 0, 1), false);
    }
  }
  for (const [index, strike] of (move?.strikes ?? []).entries()) {
    const lead = strike.water ? 1.24 : 0.69;
    if (!strike.fired && age >= strike.at - lead) {
      drawSeaWarning(T, art.warnings[index], strike.lx, strike.d, strike.radius, (age - strike.at + lead) / lead, strike.water);
    }
    if (!strike.water) continue;
    const fall = (age - strike.at + SEA_WATER_IMPACT) / SEA_WATER_IMPACT;
    if (fall <= 0 || fall > 1.30) continue;
    const floor = seaDeckFloor(T, strike.d, strike.lx);
    const x = WX(strike.lx), z = WZ(strike.d), spread = strike.radius;
    const mist = art.waterMist[index], drift = Math.min(fall, 1);
    mist.visible = true;
    mist.position.set(x, floor + 5.8 * (1 - drift * drift), z - 0.13);
    mist.scale.set(0.95 + drift * 2.4, 3.0 + drift * 1.6, 1);
    mist.material.opacity = 0.23 * Math.sin(Math.PI * fall / 1.30);
    for (let i = 0; i < (MOBILE ? 31 : 42) && streams < art.streams.instanceMatrix.count; i++) {
      const drop = fall - i * 0.010;
      if (drop <= 0 || drop >= 1) continue;
      const angle = i * 2.39996, r = (0.12 + (i % 9) * 0.095) * spread * (0.42 + drop * 0.78);
      const y = floor + (5.4 + i % 4 * 0.47) * (1 - drop * drop);
      volcanicArtPoint.set(x + Math.cos(angle) * r, y, z + Math.sin(angle) * r);
      volcanicArtDir.set(Math.cos(angle) * 0.16, -1, Math.sin(angle) * 0.18).normalize();
      volcanicInstanceAt(art.streams, streams++, volcanicArtPoint, 0.09 + (i % 4) * 0.029,
        0.79 + drop * 1.04, 0.10, i % 3 ? 0xa5dbf4 : 0x54a7d3, volcanicArtDir);
    }
  }
  finishVolcanicInstances(art.jets, droplets);
  finishVolcanicInstances(art.streams, streams);
  finishVolcanicInstances(art.trails, arrows);
  const p = move?.kind === 'surf' ? (age - 0.85) / SEA_WAVE_TIME : -1;
  art.wake.visible = p >= 0 && p <= 1 || move?.kind === 'sweep' && age < 2.16;
  if (p >= 0 && p <= 1) {
    const depth = seaWaveDepth(p);
    art.wake.position.set(0.0, seaDeckFloor(T, depth, 0) + 0.11, WZ(depth));
    art.wake.scale.set(SEA_BOARD.deckHalf * 2.10, 1, 2.70);
    art.wake.material.opacity = 0.49 + 0.26 * Math.sin(Math.PI * p);
  } else if (art.wake.visible) {
    const depth = move.d, x = age >= 0.90 ? WX(seaSweepPosition(move, age)) : 0;
    art.wake.position.set(x, seaDeckFloor(T, depth, x / BWW) + 0.08, WZ(depth));
    art.wake.scale.set(age < 0.90 ? SEA_BOARD.deckHalf * 2.12 : 5.4, 1, 2.22);
    art.wake.material.opacity = age < 0.90 ? 0.12 + 0.35 * age / 0.90 : 0.62;
  }
}
function drawSeaWarning(T, mesh, lx, d, radius, progress, water) {
  setVolcanicFootprint(mesh, lx, d, radius, progress, 0.72 + 0.26 * progress);
  mesh.position.y = seaDeckFloor(T, d, lx) + 0.11;
  mesh.material.uniforms.warningColor.value.setHex(water ? 0x84e2fa : 0xffb582);
}

function renderSeaFinale(T) {
  const visible = T.volcanic?.mage.deadAt != null;
  if (!visible) {
    if (seaFinaleArt) seaFinaleArt.root.visible = false;
    return;
  }
  const art = seaFinaleArt ??= buildSeaFinaleArt();
  const { lift, roll, pitch } = seaMotion(T);
  art.root.visible = true;
  if (art.landmarks) art.landmarks.visible = !seaOnDeck(T);
  art.boat.position.set(0, SEA_BOARD.deck + lift, WZ(seaCenter()));
  art.boat.rotation.set(pitch, 0, roll);
  art.ocean.material.uniforms.clock.value = T.t;
  const dawn = seaVictoryLight(T);
  art.ocean.material.uniforms.dawn.value = dawn;
  art.sun.visible = dawn > 0;
  art.sun.material.opacity = dawn * 0.85;
  for (const G of T.sea.guardians) renderSeaGuardian(T, G, art);
  renderSeaSpines(T, art);
  renderSeaCreatures(T, art);
  renderSeaTentacles(T, art);
  renderSeaWaterEffects(T, art);
}
function renderSeaBanners(T, t, counts) {
  if (!seaOnDeck(T) || T.sea.cinematic || T.end || T.sea.wonAt !== null) return;
  for (const banner of T.sea.banners) {
    const age = banner.hitAt === null ? 0 : t - banner.hitAt;
    if (age < RUNE_DISSOLVE_TIME) renderRune(banner, t, counts, age / RUNE_DISSOLVE_TIME,
      seaDeckFloor(T, banner.d, banner.lx));
  }
}
