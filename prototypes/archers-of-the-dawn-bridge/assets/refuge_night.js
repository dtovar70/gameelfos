const refugeNight = (() => {
  const limit = 2, mineRadius = 3.4, mineTrigger = 1.65;
  let model, loading, sky;
  const models = [];
  const runeTitle = kind => kind === 'mine'
    ? languageText('Minas explosivas', 'Explosive mines')
    : languageText('Rayo de tormenta', 'Storm lightning');
  const distance = (a, b) => Math.hypot(WX(a.lx - b.lx), (a.d - b.d) * DZ);

  function initialize(T, loadWhirlwind = true) {
    T.refuge.night = { mines: [], shots: [], bolts: [] };
    if (!loadWhirlwind) return;
    loading ??= new THREE.GLTFLoader().parseAsync(glbBuffer(window.REFUGE_WHIRLWIND_GLB), '').then(({ scene }) => {
      model = scene;
      model.traverse(object => {
        if (!object.isMesh) return;
        object.material = new THREE.MeshBasicMaterial({
          vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
        });
      });
    }).catch(error => console.warn('Refuge whirlwind', error));
  }

  function activateBanner(T, banner, isTarget, center) {
    const stage = T.refuge.night, kind = banner.refugeRune;
    T.banner = { txt: runeTitle(kind), t: 1.9, col: kind === 'mine' ? '#ffbb79' : '#b1f8ff' };
    if (kind === 'mine') {
      const start = THREE.MathUtils.clamp(banner.d - 10, 17, 54);
      for (const [index, lane] of [-.51, .42, -.34, .49].entries()) {
        const lx = THREE.MathUtils.clamp(lane + banner.lx * .48, -.65, .65);
        stage.mines.push({ lx, d: start + index * 21, armed: T.t + .24, expires: T.t + 12.2 + index * .38 });
      }
      sfx('runeGood');
      events.push({ refugeMinefield: 4, t: T.t });
      return;
    }
    const strike = {
      lx: THREE.MathUtils.clamp(center?.lx ?? banner.lx, -.69, .69),
      d: THREE.MathUtils.clamp(center?.d ?? banner.d, 10, 128), t: T.t, seed: fxr() * 7,
    };
    stage.bolts.push(strike);
    const hits = hurtArea(T, strike, BR_WIDTH * .49, .21, isTarget);
    const scars = T.refuge.scars;
    if (scars.length >= 3) scars.shift();
    scars.push({ ...strike, lightning: true });
    const [x, y] = sp(strike.lx, strike.d, .36);
    burst(x, y, 31, '#b3f7ff', 345, .53, 3.2, 'shard');
    kickDust(strike.lx, strike.d, 2.5);
    sfx('divineThunder');
    shake(6.6, .31);
    events.push({ refugeStormBolt: hits, lx: strike.lx, d: strike.d, t: T.t });
  }

  function hurt(T, enemy, fraction) {
    const boss = enemy.type === 'boss';
    dealEnemyDamage(T, enemy, boss ? enemy.max * fraction : enemy.hp);
    enemy.flash = .14;
    if (enemy.hp <= 0) killEnt(enemy, false, boss);
  }
  function hurtArea(T, point, radius, fraction, isTarget) {
    let hits = 0;
    for (const enemy of T.ents) {
      if (!isTarget(enemy) || distance(enemy, point) > radius) continue;
      hurt(T, enemy, fraction);
      hits++;
    }
    return hits;
  }
  function detonateMine(T, mine, isTarget) {
    const hits = hurtArea(T, mine, mineRadius, .12, isTarget);
    if (T.arrowBlasts.length >= 6) T.arrowBlasts.shift();
    T.arrowBlasts.push({ lx: mine.lx, d: mine.d, h: .18, age: 0, super: true, radius: mineRadius, effectTime: .94 });
    kickDust(mine.lx, mine.d, 1.45);
    if (soundAllowed('refugeMines', .19)) sfx('superArrowBlast');
    shake(3.7, .24);
    events.push({ refugeMine: true, lx: mine.lx, d: mine.d, hits, t: T.t });
  }

  function shoot(T, arrow, power, isTarget) {
    const stage = T.refuge.night;
    if (!stage || stage.shots.length >= limit || !T.ents.some(e => isTarget(e) && e.d > arrow.d && e.d < 180)) return false;
    const vx = arrow.aimed ? arrow.vlx / Math.max(18, arrow.vd) : 0;
    const shot = {
      power, lx: THREE.MathUtils.clamp(arrow.lx, -.84, .84), d: arrow.d, vx,
      age: 0, reach: power === 'zigzag' ? 165 : 154, time: power === 'zigzag' ? 1.43 : 2.38, hit: new Set(),
    };
    stage.shots.push(shot);
    arrow.dead = true;
    playCombat(power === 'zigzag' ? 'bow' : 'wing', .60, 0, 'bow', .77);
    events.push({ refugeArrowLaunched: power, t: T.t });
    return true;
  }
  function shotPoint(shot, age) {
    const { power, lx, d, vx, reach, time } = shot;
    const travel = reach * Math.min(1, age / time);
    const base = THREE.MathUtils.clamp(lx + vx * travel, -.82, .82);
    if (power === 'vortex') return { lx: base, d: d + travel };
    const cycle = (travel / 38 + .25) % 1;
    const zig = 1 - 4 * Math.abs(cycle - .5);
    const delta = zig * .35 * Math.min(1, travel / 12);
    return { lx: THREE.MathUtils.clamp(base + delta, -.92, .92), d: d + travel };
  }
  function sweptDistance(enemy, start, end) {
    const x = WX(end.lx - start.lx), z = (end.d - start.d) * DZ;
    const dx = WX(enemy.lx - start.lx), dz = (enemy.d - start.d) * DZ;
    const projection = THREE.MathUtils.clamp((dx*x + dz*z) / Math.max(.0001, x*x + z*z), 0, 1);
    return Math.hypot(dx - x * projection, dz - z * projection);
  }
  function advance(T, dt, isTarget) {
    const stage = T.refuge.night;
    stage.mines = stage.mines.filter(mine => {
      const triggered = T.t >= mine.armed && T.ents.some(enemy => isTarget(enemy) && distance(enemy, mine) < mineTrigger);
      if (!triggered && T.t < mine.expires) return true;
      detonateMine(T, mine, isTarget);
      return false;
    });
    stage.bolts = stage.bolts.filter(bolt => T.t - bolt.t < .72);
    stage.shots = stage.shots.filter(shot => {
      const start = shotPoint(shot, shot.age);
      shot.age += dt;
      const end = shotPoint(shot, shot.age);
      const vortex = shot.power === 'vortex';
      const width = vortex ? 2.7 : .98;
      for (const enemy of T.ents) {
        if (!isTarget(enemy) || shot.hit.has(enemy) || sweptDistance(enemy, start, end) > width) continue;
        shot.hit.add(enemy);
        hurt(T, enemy, vortex ? .25 : .19);
      }
      if (shot.age < shot.time) return true;
      events.push({ refugeArrow: shot.power, hits: shot.hit.size, t: T.t });
      return false;
    });
  }

  function dress() {
    sky ??= celestialSky.texture((g, w, h) => {
      const gradient = g.createLinearGradient(0, 0, 0, h);
      for (const [stop, color] of [[0,'#090e23'], [.31,'#182746'], [.57,'#465778'], [.81,'#374661'], [1,'#212c49']])
        gradient.addColorStop(stop, color);
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
      celestialSky.paintMoon(g, w, h, .858, .121);
      g.save(); g.scale(w / 320, h / 512);
      for (const [x, y, rx, ry, color] of [
        [52,96,114,21,'#425779'], [241,161,170,30,'#0d162e'], [104,228,160,29,'#222e48'],
        [243,258,144,35,'#34425f'], [197,80,157,27,'#111a35'],
      ]) {
        g.save(); g.translate(x,y); g.scale(rx,ry);
        const cloud = g.createRadialGradient(0,0,.12,0,0,1);
        cloud.addColorStop(0,color); cloud.addColorStop(1,color+'00');
        g.fillStyle = cloud; g.fillRect(-1,-1,2,2);
        g.restore();
      }
      g.restore();
    });
    world.background = sky;
    world.fog.color.setHex(0x3b4865);
    world.fog.near = 41;
    world.fog.far = 147;
    SUN.color.setHex(0xc3d4ff);
    SUN.intensity = .96;
    bridgeLight.color.setHex(0xaabde6);
    bridgeLight.intensity = .81;
    RIM.color.setHex(0xaebde8);
    RIM.intensity = .81;
    sunGlow.material.opacity = 0;
  }

  function render(T) {
    for (const entry of models) entry.root.visible = false;
    if (!model || !T.refuge?.night) return;
    let index = 0;
    for (const shot of T.refuge.night.shots) {
      if (shot.power !== 'vortex') continue;
      if (!models[index]) {
        const root = model.clone(), materials = [];
        root.traverse(o => {
          if (!o.isMesh) return;
          o.material = o.material.clone();
          materials.push(o.material);
        });
        world.add(root);
        models[index] = { root, materials };
      }
      const { root, materials } = models[index++];
      const { lx, d } = shotPoint(shot, shot.age);
      const { smoothstep } = THREE.MathUtils;
      const height = smoothstep(shot.age, 0, .30);
      const fade = 1 - smoothstep(shot.age, shot.time - .24, shot.time);
      root.position.set(WX(lx), .035, WZ(d));
      root.rotation.y = shot.age * 7.8;
      root.scale.set(.60 + height * .40, Math.max(.01, height), .60 + height * .40);
      for (const material of materials) material.opacity = .61 * fade * Math.min(1, height + .24);
      root.visible = true;
    }
  }
  function draw(T) {
    const { mines, shots, bolts } = T.refuge.night;
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const mine of mines) {
      const flash = .48 + .22 * Math.sin((T.t - mine.armed) * 7);
      traceArrowShockwave(mine.lx, mine.d, mineTrigger, .055);
      ctx.fillStyle = '#76361e48'; ctx.fill();
      ctx.globalAlpha = flash;
      ctx.lineWidth = 2; ctx.strokeStyle = '#ff9960'; ctx.stroke();
      traceArrowShockwave(mine.lx, mine.d, .27, .09);
      ctx.fillStyle = '#ffb35a'; ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const shot of shots) {
      if (shot.power === 'vortex') {
        const { lx, d } = shotPoint(shot, shot.age);
        traceArrowShockwave(lx, d, 1.65 + .62 * Math.sin(shot.age * 9) ** 2, .06);
        ctx.strokeStyle = '#7cf3cf79'; ctx.lineWidth = 2.7; ctx.stroke();
        continue;
      }
      const points = Array.from({ length: 19 }, (_, i) => {
        const sample = shotPoint(shot, Math.max(0, shot.age - i * .012));
        return sp(sample.lx, sample.d, 1.15);
      });
      const width = THREE.MathUtils.clamp(sAt(shotPoint(shot, shot.age).d) * 9, 3, 10);
      stroke(points, [[width * 3.1, '#a759ec59'], [width * 1.48, '#bf91fa'], [width * .56, '#fff1c8']]);
      const [x,y] = points[0], [u,v] = points[1], angle = Math.atan2(y-v,x-u);
      ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
      ctx.beginPath(); ctx.moveTo(width * 1.7, 0); ctx.lineTo(-width, -.78 * width);
      ctx.lineTo(-width * .34, 0); ctx.lineTo(-width, .78 * width); ctx.closePath();
      ctx.fillStyle = '#ffe2a2'; ctx.fill();
      ctx.restore();
    }
    for (const bolt of bolts) drawBolt(T, bolt);
    ctx.restore();
  }
  function stroke(points, layers) {
    ctx.beginPath();
    points.forEach(([x, y], i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
    for (const [width, color] of layers) {
      ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
    }
  }
  function drawBolt(T, bolt) {
    const [x, y] = sp(bolt.lx, bolt.d, .22);
    if (y < hudTextFloor()) return;
    const age = T.t - bolt.t, width = THREE.MathUtils.clamp(sAt(bolt.d) * 15, 8, 16);
    const height = y - hudTextFloor() - 5;
    const points = Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      return [x + Math.sin(u * 10) * width * 1.85 + (i ? Math.sin(i * 21.1 + bolt.seed) * width * 1.24 : 0), y - u * height];
    });
    ctx.globalAlpha = (1 - age / .72) ** 1.25;
    for (const [index, side] of [[2,1],[4,-1],[6,1],[9,-1],[10,1]]) {
      const [x0,y0] = points[index];
      const reach = width * (3.1 + index * .12);
      const drop = Math.min(height * .26, y - y0);
      stroke([[x0,y0],[x0 + side * reach*.43,y0+drop*.30],[x0 + side * reach*.64,y0+drop*.58],
        [x0 + side * reach,y0+drop]], [[width * .68, '#66c9ff63'], [width * .19, '#aeefff']]);
    }
    stroke(points, [[width * 3.0, '#548cfb42'], [width * 1.63, '#56d6ff94'], [width * .67, '#b7faff'], [width * .30, '#f8ffff']]);
    ctx.globalAlpha = 1;
  }

  return { initialize, activateBanner, shoot, advance, dress, render, draw, runeTitle };
})();
