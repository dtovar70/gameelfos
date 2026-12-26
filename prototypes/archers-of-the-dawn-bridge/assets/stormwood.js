const stormwood = (() => {
  const saveKey = 'adb-stormwood-v1';
  const length = 3;
  const powers = ['zigzag', 'superBlast', 'tripleBlast', 'rocket', 'magicArrow'];
  const supplies = ['zigzag', 'tripleBlast', 'magicArrow', 'superBlast', 'rocket'];
  const weather = {
    period: 22,
    strikes: [
      { at: .94, delay: .62, sample: 'stormThunder', volume: .79, rate: .96, light: .90 },
      { at: 4.85, delay: 1.04, sample: 'stormDistant', volume: .59, rate: .88, light: .56 },
      { at: 8.21, delay: .68, sample: 'stormThunder', volume: .87, rate: 1.02, light: 1 },
      { at: 12.35, delay: .92, sample: 'stormDistant', volume: .57, rate: .99, light: .65 },
      { at: 16.08, delay: .58, sample: 'stormThunder', volume: .92, rate: .92, light: .96 },
      { at: 19.78, delay: .93, sample: 'stormDistant', volume: .58, rate: .94, light: .66 },
    ],
  };
  const tigerSlots = [0, 3, 4], faunInterval = 10;
  const faunStrikes = [
    { clip: 'attack', frame: 1.33, contact: .84, duration: 1.48, point: [-.15, .47], height: .39 },
    { clip: 'takedown', frame: 1.30, contact: 1.06, duration: 2.26, point: [.04, .60] },
  ];
  const nightBosses = [
    { coat: 'white', actor: 3, delay: 3.2 }, { faun: 3, delay: 4.1 },
    { buffalo: 0, delay: 4.5 },
    { coat: 'black', actor: 0, delay: 4.5 }, { faun: 0, delay: 4.3 },
    { coat: 'red', actor: 4, delay: 3.7 }, { buffalo: 1, delay: 4.4 }, { faun: 4, delay: 4.6 },
    { faun: 1, delay: 5.0 }, { faun: 2, delay: 0 },
  ];
  const tigerNames = { white: ['Tigre blanco', 'White Tiger'], black: ['Tigre negro', 'Black Tiger'],
    red: ['Tigre rojizo', 'Red Tiger'] };
  const arrivalId = 'stormwood-tiger-arrival';
  const firstEagle = 10, eagleInterval = 8, eagleFlight = 6.4, releaseAt = 2.8;
  const title = () => languageText('El Bosque de la Tormenta', 'The Stormwood');
  const active = T => T.refuge?.chapter === 'stormwood';
  const firstLevel = T => active(T) && T.refuge.mission === 1;
  const isFinal = mission => mission === length;
  let progress = { lives: 3, cleared: 0 };
  const unlockedNext = () => refugeChapter.unlockedNext() && progress.cleared === length;

  function load() {
    try {
      const save = JSON.parse(localStorage.getItem(saveKey));
      if (!save) return;
      progress.cleared = save.cleared === true ? 1 :
        Number.isInteger(save.cleared) ? Math.max(0, Math.min(length, save.cleared)) : 0;
      if (Number.isInteger(save.lives) && save.lives > 0 && save.lives <= 3) progress.lives = save.lives;
    } catch (_) {}
  }

  function save() {
    try { localStorage.setItem(saveKey, JSON.stringify(progress)); } catch (_) {}
  }

  const canPlay = (mission, available = refugeChapter.unlockedNext()) => available && Number.isInteger(mission) &&
    mission >= 1 && mission <= length && mission <= progress.cleared + 1;
  function updateMenu(available) {
    document.getElementById('next-adventure-title').textContent = title();
    document.getElementById('next-adventure-status').textContent = available ? '' :
      languageText('Bloqueada · Salva el Refugio Élfico', 'Locked · Save the Elven Refuge');
    for (const choice of document.querySelectorAll('[data-stormwood-level]')) {
      const mission = Number(choice.dataset.stormwoodLevel);
      const unlocked = canPlay(mission, available), cleared = progress.cleared >= mission;
      choice.disabled = !unlocked;
      choice.querySelector('.level-indicator').hidden = !unlocked || !cleared;
      choice.querySelector('.level-lock').hidden = unlocked;
      const status = !unlocked ? languageText('Bloqueado', 'Locked') : cleared
        ? languageText('Completado', 'Complete') : languageText('Disponible', 'Available');
      choice.setAttribute('aria-label', `${title()} · ${languageText(`Nivel ${mission}`, `Level ${mission}`)} · ${status}`);
    }
  }

  function start(mission) {
    if (canPlay(mission, refugeChapter.unlockedNext())) beginRun(mission === 3 ? 3 : 1, mission, 'stormwood');
  }

  function initialize(T, mission) {
    if (!LOW_RESOURCE) stormwoodWoodland.preload();
    T.lives = progress.lives;
    T.maxLives = LEVEL_LIVES;
    T.hornDuration = 0;
    T.hornRoar = null;
    T.refuge = { mission, chapter: 'stormwood' };
    if (isFinal(mission)) {
      T.archers = T.shown = T.peak = 1;
      stormwoodJourney.initialize(T);
      return;
    }
    if (firstLevel(T)) T.stormwood = { nextTiger: 9, nextFaun: null, blasts: [], eagles: [], nextEagle: firstEagle, eagleCount: 0 };
    refugeBridge.initialize(T);
  }

  function spend(T) {
    progress.lives = T.lives || LEVEL_LIVES;
    save();
  }

  function finish(T) {
    const { mission } = T.refuge;
    progress.cleared = Math.max(progress.cleared, mission);
    spend(T);
    if (isFinal(mission)) return languageText('¡Salvaste el Bosque de la Tormenta! Has desbloqueado Rescate de la Tierra Élfica.',
      'You saved the Stormwood! Rescue of the Elven Lands is now unlocked.');
    if (mission === 2) return languageText('Completaste el nivel 2 del Bosque de la Tormenta.',
      'You completed Level 2 of the Stormwood.');
    return languageText('Has defendido el puente del Bosque de la Tormenta.', 'You defended the Stormwood bridge.');
  }

  function markTiger(boss, index) {
    boss.stormwoodRole = 'tiger';
    boss.stormwoodOrder = index;
    boss.walkPhase = 0;
    return boss;
  }
  function setFaunStrike(boss, index) {
    boss.faunStrike = faunStrikes[index % faunStrikes.length];
    boss.stopD = 1.6 + Math.hypot(...boss.faunStrike.point) * boss.healthHeight / DZ;
  }
  function rotateFaunStrike(boss) {
    if (boss.alternatesFaunStrikes) setFaunStrike(boss, boss.faunStrike === faunStrikes[0] ? 1 : 0);
  }
  function mixOrc(orc, woodland) {
    orc.woodland = woodland;
    if (woodland) orc.speed *= 1.12;
    return orc;
  }
  function advanceBosses(T, swarm, buffalo, cyclops, announce) {
    const { kharuns: tigers, cyclopes: fauns } = T.refuge;
    if (tigers.length < tigerSlots.length && T.t >= swarm.nextTiger) {
      const i = tigers.length;
      const boss = markTiger(buffalo(tigerSlots[i]), i);
      const hp = Math.round(680 + 4.1 * T.archers);
      Object.assign(boss, { lx: [0, -.58, .58][i], hp, max: hp });
      tigers.push(boss);
      swarm.nextTiger = T.t + 12;
      T.trollIn = true;
      // The opening tiger already had the close-up and roar.
      announce(T, boss, 'silent');
      T.banner = { txt: languageText(`Tigre acorazado · ${i+1}/3`, `Armored Tiger · ${i+1}/3`), t: 2.3, col: '#eed8a9' };
      events.push({ stormwoodBoss: 'tiger', order: i+1, t: T.t });
    }
    if (tigers.length !== tigerSlots.length || !tigers.every(boss => boss.dead)) return false;
    swarm.nextFaun ??= T.t + 4.5;
    if (fauns.length < 3 && T.t + .00001 >= swarm.nextFaun) {
      const i = fauns.length;
      const boss = cyclops(T, i, i);
      const hp = 1060 + 115*i + 4.2*T.archers;
      setFaunStrike(boss, i);
      Object.assign(boss, { stormwoodRole: 'faun', stormwoodOrder: i, lx: [-.50,.51,0][i],
        hp, max: hp, d: 215 + i*4, speed: 17.4 + .7*i });
      fauns.push(boss);
      swarm.nextFaun += faunInterval;
      T.ogreIn = true;
      announce(T, boss, i === 0 ? 'cutaway' : 'silent');
      T.banner = { txt: languageText(`Fauno gigante · ${i+1}/3`, `Giant Faun · ${i+1}/3`), t: 2.3, col: '#f1ba83' };
      events.push({ stormwoodBoss: 'faun', order: i+1, t: T.t });
    }
    return fauns.length === 3 && fauns.every(boss => boss.dead);
  }

  function advanceNightBosses(T, buffalo, cyclops, announce) {
    const R = T.refuge, { kharuns, cyclopes: fauns } = R;
    const wave = nightBosses[kharuns.length + fauns.length];
    if (!wave) return kharuns.every(boss => boss.dead) && fauns.every(boss => boss.dead);
    if (T.t < R.nextNightBoss) return false;
    const small = wave.faun >= 3;
    const giants = kharuns.filter(boss => !boss.dead).length + fauns.filter(boss => !boss.dead && !boss.smallFaun).length;
    if (!small && giants >= 2) return false;
    let boss, name;
    if (wave.coat) {
      const i=kharuns.filter(boss=>boss.stormwoodRole==='tiger').length;
      boss = markTiger(buffalo(i), i);
      const hp = Math.round(610 + 3.6 * T.archers);
      Object.assign(boss, { stormwoodActorSlot: wave.actor, tigerCoat: wave.coat, d: 171 + i * 4, hp, max: hp });
      kharuns.push(boss);
      T.trollIn = true;
      name = tigerNames[wave.coat];
    } else if (wave.buffalo!==undefined) {
      const i=wave.buffalo;
      boss=buffalo(i+3);
      const hp=Math.round(640+3.6*T.archers);
      Object.assign(boss,{stormwoodRole:'buffalo',stormwoodOrder:i,stormwoodActorSlot:i,
        healthHeight:KHARUN_HEIGHT*BOSS_S,lx:i===0?-.43:.43,d:191+i*9,hp,max:hp});
      kharuns.push(boss);
      T.trollIn=true;
      name=['Búfalo negro','Black Buffalo'];
    } else {
      const i = fauns.length, slot = wave.faun, height = STORMWOOD_FAUN_HEIGHTS[slot];
      boss = cyclops(T, slot, i);
      const hp = Math.round(small ? 470 + 3.2 * T.archers : 890 + 72 * slot + 3.9 * T.archers);
      const scale = height / STORMWOOD_FAUN_HEIGHTS[0];
      Object.assign(boss, { stormwoodRole: 'faun', stormwoodOrder: i, stormwoodActorSlot: slot,
        smallFaun: small, alternatesFaunStrikes: true, melee: true, longRange: false,
        healthHeight: height, hp, max: hp, hw: .31 * scale, dep: 8.1 * scale,
        d: small ? 156 + i*2 : 177 + i*3, speed: small ? 15.8 : 17.7 + slot * .7 });
      setFaunStrike(boss, i);
      fauns.push(boss);
      T.ogreIn = true;
      name = small ? ['Fauno pequeño', 'Small Faun'] : ['Fauno gigante', 'Giant Faun'];
    }
    R.nextNightBoss = T.t + wave.delay;
    const firstTiger = boss.stormwoodRole === 'tiger' && boss.stormwoodOrder === 0;
    announce(T, boss, firstTiger ? 'cutaway' : 'silent');
    T.banner = { txt: languageText(...name), t: 2.0, col: '#f1cf9e' };
    events.push({ stormwoodBoss: boss.stormwoodRole, order: boss.stormwoodOrder + 1,
      coat: boss.tigerCoat, small: boss.smallFaun, t: T.t });
    return false;
  }

  function roar(T, e) {
    const bear = e.stormwoodRole === 'bear';
    const tiger = e.stormwoodRole === 'tiger', index = e.stormwoodOrder;
    if (soundAllowed('stormwoodRoar', .18)) {
      const clip = bear ? audio.clips.trollRoar : tiger ? audio.clips.tigerRoar : audio.clips.kharunRoar ?? audio.clips.cyclopsRoar;
      if (clip) playSample(clip, bear ? 1.04 : tiger ? .96 : 1.02, 0, bear ? .95 : tiger ? [1,.97,1.03][index] : [.74,.84,.68][index % 3]);
    }
    events.push({ stormwoodRoar: e.stormwoodRole, order:index+1, intro: Boolean(e.refugeIntro), t:T.t });
  }

  function advanceEagles(T, bossesCleared) {
    const S = T.stormwood, { lerp, smoothstep, clamp } = THREE.MathUtils;
    if (!bossesCleared && T.t >= S.nextEagle) {
      const index = S.eagleCount++;
      const side = index % 2 ? 1 : -1;
      S.eagles.push({ index, side, startedAt:T.t, lx:side*1.24, d:68,
        h:9.4, pitch:0, bank:0, yaw:0, flash:0 });
      S.nextEagle = T.t + eagleInterval;
      sfx('eagleCry');
      events.push({ stormwoodEagle: 'arrival', index, t:T.t });
    }
    for (const bird of S.eagles) {
      const age = T.t - bird.startedAt, going = age <= releaseAt;
      const p = smoothstep(age, going ? 0 : releaseAt, going ? releaseAt : eagleFlight);
      const side = bird.side, pivot = -side * .25;
      const lastX = bird.lx, lastD = bird.d;
      bird.lx = going ? lerp(side*1.24, pivot, p) : lerp(pivot, -side*2.95, p);
      bird.d = going ? lerp(68, 5, p) : lerp(5, 36, p);
      bird.h = going ? lerp(9.4, 6.5, p) : lerp(6.5, 14.2, p);
      if (bird.lx !== lastX || bird.d !== lastD) {
        const yaw = Math.atan2(WX(bird.lx - lastX), WZ(bird.d - lastD));
        const turn = Math.atan2(Math.sin(yaw-bird.yaw), Math.cos(yaw-bird.yaw));
        bird.yaw += turn * .18;
      }
      bird.bank = side * (going ? p * .22 : .38 * Math.sin(p*Math.PI));
      bird.pitch = going ? .15*p : -.29*Math.sin(p*Math.PI);
      if (!going && !bird.released) {
        bird.released = true;
        const lx = clamp(T.px,-.84,.84), d = -1.4;
        T.refuge.rocks.push({ eagle: true, slot:bird.index, lx, d, from:{ x:WX(bird.lx), y:bird.h-.4, z:WZ(bird.d) },
          radius:1.48, age:0, flight:1.02, seed:bird.index * .731 });
        playRockThrow(.63,1.06);
        events.push({ stormwoodEagle: 'drop', index:bird.index, lx, t:T.t });
      }
    }
    S.eagles = S.eagles.filter(bird => T.t - bird.startedAt < eagleFlight);
  }

  function scheduleBlasts(T, point) {
    const { clamp } = THREE.MathUtils;
    const side = point.lx < 0 ? 1 : -1;
    for (const [i, [dx,dz,delay]] of [[0,0,0],[.34,5,.29],[-.18,-6,.60]].entries()) {
      T.stormwood.blasts.push({ lx:clamp(point.lx+dx*side,-.83,.83),d:Math.max(4,point.d+dz),at:T.t+delay,index:i+1 });
    }
  }

  function advanceBlasts(T, detonate) {
    T.stormwood.blasts = T.stormwood.blasts.filter(blast => {
      if (T.t < blast.at) return true;
      detonate(T, blast, 'tripleBlast');
      return false;
    });
  }

  const magicTarget = e => !e.dead && e.hp > 0 && !protectedEnemy(e) &&
    (e.type === 'orc' || e.stormwoodRole) && e.d >= 0 && e.d <= 155;
  function castMagic(T, arrow) {
    if (T.skyRain) return false;
    const targets = T.ents.filter(e => magicTarget(e) && e.d > arrow.d);
    if (!targets.length) return false;
    const volley = { shots:[], kills:0, rounds:0, magic:true };
    T.skyRain = volley;
    launchSkyArrows(T, volley, targets, Math.min(19, targets.length));
    arrow.dead = true;
    return true;
  }

  function lighting(T) {
    world.fog.color.setHex(0x36475b);
    world.fog.near = 34;
    world.fog.far = 147;
    SUN.intensity = .76;
    RIM.intensity = .61;
    bridgeLight.intensity = .81;
    if (T.end || reducedStormMotion.matches) return;
    const phase = weatherTime(T) % weather.period;
    for (const [i, strike] of weather.strikes.entries()) {
      const age = phase - strike.at;
      if (age < 0 || age > .63) continue;
      const light = strike.light * (1 - THREE.MathUtils.smoothstep(age, .025, .63));
      stormFlash = light;
      stormBolt = i % stormBolts.length;
      SUN.intensity += 2.04 * light;
      RIM.intensity += .88 * light;
      bridgeLight.intensity += .57 * light;
      world.fog.color.lerp(stormFog, light*.41);
      break;
    }
  }
  let stormFog;
  const weatherTime = T => T.refuge.intro?.age ?? T.t + (T.stormwood.weatherLead ?? 0);
  function dress(T) {
    if (!firstLevel(T)) return;
    stormFog ??= new THREE.Color(0x8498b6);
    lighting(T);
  }

  return { active, firstLevel, isFinal, canPlay, unlockedNext, powers, supplies, weather, weatherTime, arrivalId, title, load, updateMenu, start, initialize, spend, finish,
    markTiger, mixOrc, advanceBosses, advanceNightBosses, rotateFaunStrike, faunSwipe: faunStrikes[0],
    roar, advanceEagles, scheduleBlasts, advanceBlasts, magicTarget, castMagic, dress };
})();
