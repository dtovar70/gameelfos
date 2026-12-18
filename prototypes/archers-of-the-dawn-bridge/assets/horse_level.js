const horseLevel = (() => {
  const route = {
    cage: 28, breakAt: 41.5, gapStart: 37, gapEnd: 47, mountAt: 31.4,
    descentStart: 36, descentEnd: 59, ascentStart: 145, ascentEnd: 166,
    returnAt: 173, eagleAt: 91, meteorsAt: 123, finish: 183, drop: 6.6,
    width: 8.4, pace: 5.56, rush: 7.4, shotTime: 0.35,
  };
  const obstacles = [
    { d: 49, x: -1.68, yaw: 0.14 }, { d: 60, x: 1.60, yaw: -0.13 },
    { d: 73, x: -1.58, yaw: -0.12 }, { d: 83, x: 1.69, yaw: 0.14 },
    { d: 97, x: -1.56, yaw: 0.07 }, { d: 108, x: 1.54, yaw: -0.08 },
    { d: 119, x: -1.60, yaw: 0.13 }, { d: 138, x: 1.49, yaw: -0.11 },
    { d: 153, x: -1.58, yaw: 0.10 },
  ];
  const ruby = [0xffb445, 0x6ddbc6, 0xe398ed];
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const guardShot = { release: 0.82, finish: 1.27 };
  const point = new THREE.Vector3(), delta = new THREE.Vector3(), aimRay = new THREE.Ray();
  const bowNock = new THREE.Vector3(), bowGrip = new THREE.Vector3(), arrowForward = new THREE.Vector3(0, 0, -1);
  const bowAngles = new THREE.Euler(), bowWorld = new THREE.Quaternion(), handWorld = new THREE.Quaternion();
  const handPosition = new THREE.Vector3(), handScale = new THREE.Vector3();
  const rayPoint = new THREE.Vector3(), bounds = new THREE.Sphere(), up = new THREE.Vector3(0, 1, 0);
  const cameraLook = new THREE.Vector3();
  let art, loading;

  function initialize(T) {
    T.horseLevel = {
      phase: 'bridge', cut: null,
      guards: [-1, 1].map((side, i) => ({ kind: 'guard', x: side * 2.35, d: 20 + i * 3.4,
        side, hp: 4, index: i, dead: null, next: 1.25 + i * 0.85, attack: null, age: 0, movement: 0, stride: 0 })),
      gems: [-1.22, 0, 1.22].map((x, index) => ({ kind: 'gem', index, x, h: [1.41, 2.36, 1.80][index],
        d: route.cage - 1.52 })),
      unlocked: 0, birds: [], bolts: [], danger: [], trails: [],
      run: { x: 0, distance: 0, yaw: 0, elapsed: 0, phase: 0, fromPhase: 0, jumpTime: null },
      passed: new Set(), available: false, failed: false, clearedAt: null, nextRock: 0, rockCount: 0,
      graceUntil: 0, destroyed: false, notice: '', noticeUntil: 0,
    };
    if (!loading && renderer) {
      loading = Promise.all([horseTrial.getModels(), new THREE.GLTFLoader().loadAsync('assets/horse_logs.glb')])
        .then(([mount, logs]) => {
          art = makeArt(mount, logs.scene);
          return art;
        }).catch(error => { loading = null; throw error; });
    }
    loading?.then(() => { T.horseLevel.available = true; }).catch(error => {
      T.horseLevel.failed = true;
      console.warn('Nivel del caballo', error);
    });
  }

  const metres = T => T.crossing.d * DZ;
  const playerX = T => WX(T.px);
  const mounted = L => L.phase !== 'bridge';
  const alive = group => group.filter(e => e.dead === null);
  const guardsDefeated = L => L.guards.every(guard => guard.dead !== null);
  const pathCenter = d => (12.1 * smoothstep(d, 27, 39) + 9.8 * smoothstep(d, 39, 56) +
    (4.2 * Math.sin((d - 51) * 0.075) + 1.7 * Math.sin((d - 51) * 0.121)) *
    smoothstep(d, 48, 65) * (1 - smoothstep(d, 134, 151))) * (1 - smoothstep(d, 150, route.returnAt));
  function pathFloor(d) {
    return -route.drop * smoothstep(d, route.descentStart, route.descentEnd) *
      (1 - smoothstep(d, route.ascentStart, route.ascentEnd));
  }
  const pathPitch = d => -Math.atan2(pathFloor(d + 0.5) - pathFloor(d - 0.5), 1);
  const laneLimit = d => lerp(0.58, 2.66, smoothstep(d, 35, 45));
  const collapseAt = 2.89, resumeRideAt = 5.95;

  function canMove(T) { return T.horseLevel.available && T.horseLevel.cut === null; }
  function canShoot(T) {
    const L = T.horseLevel;
    return L.phase !== 'finish' && (L.phase !== 'meteors' && L.phase !== 'return' || alive(L.birds).length > 0);
  }
  function canSkip() {
    return scene === 'crossing' && !graphicsLost && Boolean(state?.horseLevel?.cut);
  }
  function collapse(T) {
    const L = T.horseLevel;
    if (L.destroyed) return;
    L.destroyed = true;
    sfx('shieldBurst');
    playCombat('stoneCrash', 0.83, 0, 'ogreFall', 0.72);
    shake(12, 0.72);
    events.push({ horseBridgeBroken: true, t: T.t });
  }
  function skip(T) {
    const L = T.horseLevel, C = T.crossing;
    collapse(T);
    L.cut = null;
    L.phase = 'forest';
    C.d = C.safeD = route.mountAt / DZ;
    T.px = C.safeLx = pathCenter(route.mountAt) / BWW;
    C.lift = 0;
    L.run.elapsed = 0;
    L.run.jumpTime = null;
    L.run.yaw = -Math.atan2(pathCenter(route.mountAt + 1) - pathCenter(route.mountAt), 1);
    L.graceUntil = T.t + 0.55;
    L.notice = 'Sigue el sendero de la derecha';
    L.noticeUntil = T.t + 3.5;
    cancelCrossingInput(); down.clear();
    events.push({ horseMounted: true, t: T.t });
  }
  function hurt(T, reason) {
    if (T.t < T.horseLevel.graceUntil || T.crossing.death || T.end) return;
    loseCrossingLife(T, reason);
  }

  function targets(T) {
    const L = T.horseLevel;
    if (mounted(L)) return alive(L.birds);
    if (L.phase !== 'bridge' || L.cut) return [];
    if (!guardsDefeated(L)) return alive(L.guards);
    return L.gems.slice(L.unlocked);
  }
  function targetHeight(e) { return e.kind === 'guard' ? 1.36 : e.h; }
  function targetRadius(e) { return e.kind === 'guard' ? 0.99 : e.kind === 'gem' ? 0.39 : 0.91; }
  function intersect(T, ray, range) {
    let target = null;
    for (const e of targets(T)) {
      bounds.center.set(e.x, targetHeight(e), -e.d);
      bounds.radius = targetRadius(e);
      if (!ray.intersectSphere(bounds, rayPoint)) continue;
      const distance = ray.origin.distanceTo(rayPoint);
      if (distance > range) continue;
      range = distance;
      target = e;
    }
    return { range, target };
  }
  function aim(T, ray) {
    const result = intersect(T, ray, 61);
    if (result.target) {
      const e = result.target;
      return { lx: e.x / BWW, d: e.d / DZ, h: targetHeight(e), horseTarget: e };
    }
    ray.at(result.range, rayPoint);
    return { lx: rayPoint.x / BWW, d: -rayPoint.z / DZ, h: rayPoint.y };
  }
  function fire(T, requested) {
    const L = T.horseLevel, C = T.crossing, d = metres(T), x = playerX(T);
    const start = new THREE.Vector3(x + 0.17, pathFloor(d) + (mounted(L) ? 2.72 : 1.43) + C.lift, -d - 0.38);
    let target = requested;
    if (requested === true) {
      const candidates = targets(T).filter(e => e.d >= d - 1.2 && e.d - d < 26);
      if (L.phase === 'bridge' && guardsDefeated(L)) candidates.splice(1);
      candidates.sort((a,b) => Math.hypot(a.d - d, a.x - x) - Math.hypot(b.d - d, b.x - x));
      const e = candidates[0];
      target = e ? { lx: e.x / BWW, d: e.d / DZ, h: targetHeight(e), horseTarget: e } :
        { lx: (x - Math.sin(C.yaw)*20) / BWW, d: (d + Math.cos(C.yaw)*20) / DZ, h: start.y };
    }
    const finish = new THREE.Vector3(WX(target.lx), target.h, WZ(target.d));
    const direction = finish.clone().sub(start).normalize();
    if (L.bolts.length < 12) L.bolts.push({ player: true, p: start, direction, at: T.t, speed: 29,
      follow: target.horseTarget ?? null, reached: false });
    C.shotAt = T.t;
    C.bowPitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z));
    C.shotYaw = Math.atan2(-direction.x, -direction.z);
    bowSound(1);
    events.push({ horseArrow: mounted(L) ? 'mounted' : 'onFoot', t: T.t });
  }
  function hitTarget(T, e) {
    const L = T.horseLevel;
    if (e.kind === 'gem') {
      if (e.index !== L.unlocked) {
        L.notice = 'Dispara al diamante iluminado';
        L.noticeUntil = T.t + 1.6;
        playCombat('armour', 0.35); return;
      }
      L.unlocked++;
      sfx('rubyCrack');
      events.push({ horseDiamond: L.unlocked, t: T.t });
      if (L.unlocked === L.gems.length) {
        L.cut = { at: T.t, x: playerX(T), d: metres(T) };
        L.bolts.length = 0;
        cancelCrossingInput(); down.clear();
        sfx('cage');
        events.push({ horseRescued: true, t: T.t });
      }
    } else {
      e.flash = T.t;
      if (--e.hp === 0) {
        if (e.kind === 'guard') e.fallYaw = guardHeading(T, e);
        e.dead = T.t;
        e.attack = null;
        T.kills++;
        awardScore(e.kind === 'eagle' ? 230 : 180);
        sfx(e.kind === 'eagle' ? 'eagle' : 'axe');
        events.push({ horseEnemyDefeated: e.kind, index: e.index, t: T.t });
        if (e.kind === 'eagle' && alive(L.birds).length === 0) {
          L.clearedAt = T.t;
          L.notice = '¡Sigue galopando!';
          L.noticeUntil = T.t + 1.7;
        } else if (e.kind === 'guard' && guardsDefeated(L)) {
          T.crossing.safeD = T.crossing.d;
          T.crossing.safeLx = T.px;
        }
      } else playCombat('armour', 0.31);
    }
    const [x, y] = sp(e.x / BWW, e.d / DZ, targetHeight(e));
    burst(x, y, 10, e.kind === 'gem' ? '#ffd698' : '#ece4ca', 135, 0.44, 2.5, 'shard');
  }
  function advanceBolts(T, dt) {
    const L = T.horseLevel, x = playerX(T), d = metres(T);
    for (const arrow of L.bolts.slice()) {
      if (T.t - arrow.at > 2.25) { arrow.reached = true; continue; }
      if (arrow.player) {
        const e = arrow.follow;
        if (e && (e.kind === 'gem' ? !L.cut && e.index >= L.unlocked : e.dead === null)) {
          point.set(e.x, targetHeight(e), -e.d).sub(arrow.p).normalize();
          if (point.dot(arrow.direction) > 0.45) arrow.direction.lerp(point, Math.min(1, dt * 11)).normalize();
        }
        const travel = dt * arrow.speed;
        aimRay.set(arrow.p, arrow.direction);
        const result = intersect(T, aimRay, travel + 0.04);
        if (result.target) {
          arrow.reached = true; hitTarget(T, result.target);
        } else arrow.p.addScaledVector(arrow.direction, travel);
      } else {
        const p = clamp((T.t - arrow.at) / arrow.flight, 0, 1);
        arrow.p.lerpVectors(arrow.start, arrow.end, p);
        arrow.p.y += Math.sin(p * Math.PI) * 0.44;
        if (p === 1) {
          arrow.reached = true;
          if (T.crossing.lift < 0.62 && Math.hypot(x - arrow.end.x, d + arrow.end.z) < 0.94) {
            hurt(T, 'Una flecha orca alcanzó a la arquera');
          }
        }
      }
      if (L.cut || T.crossing.death) break;
    }
    L.bolts = L.bolts.filter(arrow => !arrow.reached);
  }
  function guardHeading(T, guard) {
    return Math.atan2((guard.attack?.x ?? playerX(T)) - guard.x,
      Math.max(1.5, guard.d - (guard.attack?.d ?? metres(T))));
  }
  function guardGrip(draw, recoil, target) {
    return target.set(lerp(0.59, 0.43, draw), lerp(1.15, 1.54, draw) + 0.07 * recoil,
      lerp(0.39, 0.61, draw) - 0.12 * recoil);
  }
  function advanceGuards(T, dt) {
    const L = T.horseLevel, d = metres(T);
    if (d < route.cage - 22) return;
    for (const e of L.guards) {
      if (e.dead !== null) continue;
      e.age += dt;
      const desired = e.side * 2.29 + Math.sin(e.age * 1.78 + e.index * 1.8) * 1.17;
      const old = e.x;
      e.x += clamp(desired - e.x, -dt * 2.5, dt * 2.5);
      e.movement = (e.x - old) / dt;
      e.stride += Math.abs(e.x - old) * 0.60;
      if (!e.attack && T.t >= Math.max(e.next, L.graceUntil)) {
        e.attack = { at: T.t, x: playerX(T), d, fired: false };
        sfx('siegeWindup');
      }
      const shot = e.attack;
      if (!shot) continue;
      const age = T.t - shot.at;
      if (age >= guardShot.release && !shot.fired) {
        shot.fired = true;
        const start = guardGrip(1, 0, new THREE.Vector3());
        start.z += 0.14;
        start.applyAxisAngle(up, guardHeading(T, e));
        start.x += e.x;
        start.z -= e.d;
        const end = new THREE.Vector3(shot.x, 0.88, -shot.d);
        L.bolts.push({ player: false, p: start.clone(), direction: end.clone().sub(start).normalize(),
          start, end, at: T.t, flight: clamp(start.distanceTo(end) / 14.4, 0.43, 1.13), reached: false });
        bowSound(1);
        events.push({ horseGuardArrow: e.index + 1, t: T.t });
      }
      if (age >= guardShot.finish) { e.attack = null; e.next = T.t + 1.15 + e.index * 0.23; }
    }
    const gem = L.gems[1];
    gem.x = Math.sin(T.t * 1.48) * 0.39;
    gem.h = 2.38 + Math.sin(T.t * 2.05) * 0.17;
  }
  function beginEagles(T) {
    const L = T.horseLevel, d = metres(T);
    L.phase = 'eagles';
    L.birds = [-4.9, -1.4, 2.8, 5.4].map((offset, i) => ({
      kind: 'eagle', index: i, x: pathCenter(d + 13) + offset, d: d + 11 + i * 2.1,
      h: pathFloor(d + 11 + i * 2.1) + 3.4 + i * 0.97, hp: 2, dead: null,
      next: T.t + 2.05 + i * 1.42, attack: null,
    }));
    L.notice = 'Dispara a las águilas negras desde la silla';
    L.noticeUntil = T.t + 4.2;
    T.crossing.safeD = route.eagleAt / DZ;
    T.crossing.safeLx = pathCenter(route.eagleAt) / BWW;
    sfx('eagleCry');
    events.push({ horseEagles: L.birds.length, t: T.t });
  }
  function advanceBirds(T, dt) {
    const L = T.horseLevel, d = metres(T);
    const birds = alive(L.birds);
    for (const bird of birds) {
      if (!bird.attack && T.t >= Math.max(bird.next, L.graceUntil) && !birds.some(other => other.attack)) {
        bird.attack = { at: T.t, x: playerX(T), d: d + 3.2, fromX: bird.x, fromD: bird.d, fromH: bird.h };
        sfx('eagleCry');
      }
      const attack = bird.attack;
      if (attack) {
        const age = T.t - attack.at, dive = smoothstep(age, 0.49, 1.30);
        bird.x = lerp(attack.fromX, attack.x, dive);
        bird.h = lerp(attack.fromH, pathFloor(attack.d) + 1.75, dive) + 5.1 * smoothstep(age, 1.31, 1.96);
        bird.d = lerp(attack.fromD, attack.d, dive) - 6.3 * smoothstep(age, 1.32, 1.96);
        if (!attack.checked && age >= 1.30) {
          attack.checked = true;
          if (Math.hypot(playerX(T) - attack.x, d - attack.d) < 1.30) hurt(T, 'Un águila alcanzó a la arquera');
        }
        if (age > 1.96) { bird.attack = null; bird.next = T.t + 3.6; }
      } else {
        const angle = T.t * 1.63 + bird.index * 1.51;
        const blend = Math.min(1, dt * 3.6);
        bird.x = lerp(bird.x, pathCenter(d + 11) + (bird.index - 1.5) * 2.63 + 0.94 * Math.sin(angle), blend);
        bird.d = lerp(bird.d, d + 10 + bird.index * 2 + 1.35 * Math.cos(angle), blend);
        bird.h = lerp(bird.h, pathFloor(bird.d) + 3.22 + bird.index * 0.70 + 0.58 * Math.sin(angle), blend);
      }
    }
  }
  function advanceMeteors(T) {
    const L = T.horseLevel, d = metres(T);
    if (T.t >= L.nextRock && d < route.ascentEnd - 10 && L.danger.length < 5) {
      const i = L.rockCount++, flight = 1.38 / (i % 3 === 2 ? 1.13 : 1);
      const hitD = d + flight * (route.rush - 0.82) + (i % 3 === 2 ? 0.43 : -0.45);
      const local = clamp(playerX(T) - pathCenter(d), -2.55, 2.55);
      const x = pathCenter(hitD) + clamp(local + (i % 3 === 1 ? (local < 0 ? 1 : -1)*1.32 : 0), -2.46, 2.46);
      L.danger.push({ x, d: hitD, at: T.t, flight, radius: i % 3 === 2 ? 2.06 : 1.72 });
      L.nextRock = T.t + (i % 3 === 2 ? 0.67 : 0.93);
      sfx('siegeWindup');
    }
    for (const rock of L.danger) {
      if (rock.done || T.t - rock.at < rock.flight) continue;
      rock.done = true;
      const [x, y] = sp(rock.x / BWW, rock.d / DZ, pathFloor(rock.d) + 0.18);
      burst(x, y, 19, '#ffad57', 170, 0.67, 2.3, 'shard');
      playCombat('stoneCrash', 0.64, 0, 'ogreFall', 0.93);
      shake(3.7, 0.26);
      if (Math.hypot(playerX(T) - rock.x, d - rock.d) < rock.radius) hurt(T, 'Una roca ardiente alcanzó al caballo');
      events.push({ horseMeteorImpact: true, t: T.t });
    }
    L.danger = L.danger.filter(rock => T.t - rock.at < rock.flight + 0.71);
  }
  function controls() {
    return {
      side: clamp(crossingInput.x + Number(down.has('ArrowRight') || down.has('KeyD')) -
        Number(down.has('ArrowLeft') || down.has('KeyA')), -1, 1),
      forward: clamp(crossingInput.y + Number(down.has('ArrowUp') || down.has('KeyW')) -
        Number(down.has('ArrowDown') || down.has('KeyS')), -1, 1),
    };
  }
  function update(T, dt, action, shot) {
    const L = T.horseLevel, C = T.crossing;
    if (!L.available) return;
    C.zoom = lerp(C.zoom, crossingZoomGoal, 1 - Math.exp(-dt * 8));
    if (C.death) {
      if (T.t - C.death.at >= 1.25) {
        respawnCrossing(T);
        L.graceUntil = T.t + 1.30;
        L.bolts.length = L.danger.length = 0;
        L.run.jumpTime = null;
        for (const e of [...L.guards, ...L.birds]) { e.attack = null; e.next = T.t + 1.7 + e.index * 0.75; }
        L.nextRock = T.t + 1.8;
        for (const [i, log] of obstacles.entries()) if (log.d >= metres(T) + 1) L.passed.delete(i);
      }
      return;
    }
    if (L.cut) {
      const age = T.t - L.cut.at;
      if (age >= collapseAt) collapse(T);
      if (age >= resumeRideAt) skip(T);
      return;
    }
    const oldD = metres(T), oldX = playerX(T), { side, forward } = controls();
    if (!mounted(L)) {
      const jump = advanceCrossingJump(T, dt, action, forward > 0.8);
      C.lift = jump.lift;
      const length = Math.max(1, Math.hypot(side, forward));
      const edge = guardsDefeated(L) ? route.cage - 3.35 : 17.6;
      if (!jump.takingOff) {
        C.d = clamp(oldD + forward * dt * (forward > 0.78 ? 3.1 : 1.96) / length, 0, edge) / DZ;
        T.px = clamp(oldX + side * dt * 3.5 / length, -BWW + 0.75, BWW - 0.75) / BWW;
      }
      if (oldX !== playerX(T) || oldD !== metres(T)) {
        C.stride += Math.hypot(oldX - playerX(T), oldD - metres(T)) * 0.56;
        T.moved = true;
      }
      C.walkBlend = lerp(C.walkBlend, Number(Math.abs(oldX-playerX(T))+Math.abs(oldD-metres(T)) > 0.001), dt * 9);
      C.strafeBlend = lerp(C.strafeBlend, side, dt * 8);
      C.yaw = lerp(C.yaw, Math.atan2(-side, Math.max(0.35, Math.abs(forward))) * 0.64, dt * 7);
      advanceGuards(T, dt);
    } else {
      const pace = L.phase === 'meteors' ? route.rush + Math.max(0, forward)*1.34 : route.pace + Math.max(0, forward)*1.16;
      const newD = Math.min(route.finish, oldD + pace * dt);
      const width = laneLimit(newD);
      const offset = clamp(oldX - pathCenter(oldD) + side * dt * 4.9, -width, width);
      C.d = newD / DZ;
      T.px = (pathCenter(newD) + offset) / BWW;
      const run = L.run, { gallop, jump } = art.mount;
      if (action && run.jumpTime === null) { run.jumpTime = 0; run.fromPhase = run.phase; }
      if (run.jumpTime !== null) {
        run.jumpTime += dt;
        if (run.jumpTime >= jump.getClip().duration) { run.jumpTime = null; run.phase = gallop.getClip().duration * 0.36; }
      }
      const jumpPhase = run.jumpTime === null ? 0 : run.jumpTime / jump.getClip().duration;
      C.lift = 0.78 * smoothstep(jumpPhase, 0.14, 0.51) * (1 - smoothstep(jumpPhase, 0.54, 0.84));
      run.phase = (run.phase + dt * pace / 4.45) % gallop.getClip().duration;
      run.elapsed = clamp(run.elapsed + dt * (newD > oldD ? 1 : -1.42), 0, .65);
      const yaw = -Math.atan2(playerX(T) - oldX, Math.max(0.09, newD - oldD));
      run.yaw = lerp(run.yaw, clamp(yaw, -1.05, 1.05), dt * 8.3);
      C.yaw = run.yaw;
      for (const [i, log] of obstacles.entries()) {
        if (newD < log.d || L.passed.has(i)) continue;
        L.passed.add(i);
        if (Math.abs(offset - log.x) > 1.62) continue;
        if (jumpPhase < 0.28 || jumpPhase > 0.71) hurt(T, 'El caballo tropezó con un tronco');
        else events.push({ horseLogJump: i + 1, t: T.t });
      }
      if (L.phase === 'forest' && newD >= route.eagleAt) beginEagles(T);
      if (alive(L.birds).length) advanceBirds(T, dt);
      if (L.phase === 'eagles' && newD >= route.meteorsAt) {
        L.phase = 'meteors'; L.nextRock = T.t + 0.45;
        C.safeD = C.d; C.safeLx = pathCenter(newD) / BWW;
        L.notice = '¡Galopa! Evita las marcas de las rocas';
        L.noticeUntil = T.t + 3.8;
        events.push({ horseMeteorRun: true, t: T.t });
      }
      if (L.phase === 'meteors') advanceMeteors(T);
      if (L.phase === 'meteors' && newD >= route.ascentEnd) {
        L.phase = 'return';
        C.safeD = C.d; C.safeLx = pathCenter(newD) / BWW;
        events.push({ horseReturnAscent: true, t: T.t });
      }
      if (newD >= route.finish && !C.death && alive(L.birds).length === 0) {
        L.phase = 'finish';
        events.push({ horseBridgeRejoined: true, t: T.t });
        win();
      }
    }
    if (!L.cut && !C.death && shot && !C.aim && canShoot(T) && T.t - C.shotAt >= route.shotTime) fire(T, shot);
    if (!L.cut && !C.death) advanceBolts(T, dt);
  }

  function stageMesh(parent, geometry, material, x, y, z, sx=1, sy=1, sz=1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    parent.add(mesh);
    return mesh;
  }
  function gravel() {
    const tex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#89795b'; g.fillRect(0, 0, w, h);
      let seed = 6769;
      const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i=0;i<2000;i++) {
        const x=random()*w, y=random()*h, r=0.6+random()*3.1;
        g.fillStyle = ['#62554290','#b9a57c8c','#716c4890','#514a3940'][i%4];
        g.beginPath(); g.ellipse(x,y,r*1.65,r*.53,random()*Math.PI,0,Math.PI*2); g.fill();
      }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  function forestSurface(offsets, surface) {
    const positions = [], uv = [], faces = [], width = offsets.length;
    for (let d = 31; d <= route.returnAt; d++) {
      const center = pathCenter(d), height = pathFloor(d), row = (d - 31) * width;
      for (const [i, offset] of offsets.entries()) {
        const x = Math.max(BR_WIDTH * 0.5 + .012, center + offset);
        const y = surface ? height + .018 : height - .085 +
          smoothstep(Math.abs(offset), 4.0, 23) * (Math.sin(d * .31 + i * 1.6) * 1.8 + .44 * offset);
        positions.push(x, y, -d);
        uv.push((x - center + route.width * .5) / 2.65, d / 4.7);
        if (row && i) {
          const n = row + i;
          faces.push(n - width - 1, n - width, n - 1, n - 1, n - width, n);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
  }
  function makeForestRoad(field) {
    const texture = gravel();
    const ground = new THREE.MeshStandardMaterial({color:0x424c41, map:texture, roughness:.89});
    const trail = new THREE.MeshStandardMaterial({color:0x99927f, map:texture, roughness:.63});
    stageMesh(field, forestSurface([-28,-16,-8,-4.2,0,4.2,9,17,28,44], false), ground, 0,0,0);
    stageMesh(field, forestSurface([-4.2,0,4.2], true), trail, 0,0,0);
  }

  function pathLamp(parts, group, x, y, d) {
    add(parts,G.box,'#4a3424',0,x,y+.72,-d,.16,1.42,.16);
    add(parts,G.box,'#ffe08a',2,x,y+1.48,-d,.28,.33,.27);
    add(parts,G.cone,'#3a2a20',0,x,y+1.80,-d,.30,.31,.30);
    const glow = volcanicSprite(group,glowTex,0xffc060,.63);
    glow.position.set(x,y+1.49,-d);
    glow.scale.set(2.45,2.43,1);
  }
  function makeBridgeStage(field) {
    const stone = new THREE.MeshStandardMaterial({map:stoneTex,color:0xacb5c8,roughness:.52});
    const edge = BR_WIDTH * .5, parts = M();
    function slab(x, d, width, depth, height) {
      return stageMesh(field, bridgeDeckGeometry(x,-d,width,depth,height,false), stone, x,-height*.5,-d);
    }
    for (const [near, far] of [[-14,route.gapStart],[route.gapEnd,route.finish+29]]) {
      slab(0,(near+far)*.5,BR_WIDTH,far-near,1.22);
      for (const side of [-1,1]) {
        const spans = side < 0 ? [[near,far]] : near < 0 ? [[near,30.3]] : [[near,159],[175,far]];
        for (const [a,b] of spans) {
          const x = side * (edge-.27);
          add(parts,G.box,'#b08a62',0,x,.35,-(a+b)*.5,.60,.70,b-a);
          for (let d=a+.75; d<b-.4; d+=2.4) add(parts,G.box,'#c49a6c',0,x,.95,-d,.62,.5,1.30);
          for (let d=a+5; d<b-.9; d+=11) pathLamp(parts,field,x,.86,d);
        }
      }
      for (let d=near+13; d<far-2; d+=17.8) {
        if (d>150 && d<175) continue;
        add(parts,G.box,'#756168',0,0,-6.2,-d,BR_WIDTH-1.28,11.3,2.64);
        add(parts,G.box,'#96807b',0,0,-1.25,-d,BR_WIDTH+.14,.51,2.86);
      }
    }

    const crumble = [], cols = 7, rows = 4, width = BR_WIDTH / cols;
    const depth = (route.gapEnd - route.gapStart) / rows;
    for (let row=0; row<rows; row++) for (let col=0; col<cols; col++) {
      const x = (col-(cols-1)*.5)*width, d = route.gapStart + (row+.5)*depth;
      const mesh = slab(x,d,width-.013,depth-.013,1.22);
      const side = col === 0 ? -1 : col === cols-1 ? 1 : 0;
      if (side && (side < 0 || row > 0)) {
        const rail = M();
        add(rail,G.box,'#b08a62',0,side*(width*.5-.27),.96,0,.60,.70,depth);
        add(rail,G.box,'#c49a6c',0,side*(width*.5-.27),1.56,0,.62,.5,1.30);
        mesh.add(new THREE.Mesh(build(rail),MAT));
      }
      crumble.push({mesh,x,d,index:row*cols+col});
    }
    field.add(new THREE.Mesh(build(parts),MAT));
    return crumble;
  }
  function makeForestScenery(field) {
    const parts = M();
    for (const [d,side] of [[32,1],[37,1],[43,1],[50,-1],[58,1],[72,-1],[87,1],[103,-1],[122,1],[145,1],[158,-1],[167,1]]) {
      pathLamp(parts, field, Math.max(BR_WIDTH*.5+.49,pathCenter(d)+side*3.70),pathFloor(d),d);
    }
    add(parts,G.box,'#553824',0,9.70,.75,-34.3,.18,1.60,.18);
    add(parts,G.box,'#8d683d',0,9.63,1.42,-34.3,1.52,.30,.15);
    add(parts,G.cone,'#ddb064',1,10.46,1.42,-34.3,.40,.53,.21,0,0,-Math.PI*.5);
    field.add(new THREE.Mesh(build(parts),MAT));

    let seed=5197;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const prefix=levelThreeSceneArt ? 'treeMobile' : 'tree';
    const trees=Object.fromEntries([0,1,2].map(i=>[prefix+i,[]]));
    for (const side of [-1,1]) for (let i=0;i<60;i++) {
      const d=35+i*2.19+(random()-.5)*1.4;
      const offset=5.55+random()*13;
      const x=pathCenter(d)+side*offset;
      const s=.66+random()*.83;
      if (x < BR_WIDTH*.5+1.6) continue;
      const floor=pathFloor(d) + side*.37*Math.max(0,offset-6) - .56;
      trees[prefix+(i%3)].push([x,floor,-d,random()*6.283,s,s,s]);
    }
    addForestPropInstances(field,trees);
  }
  function boulderMaterial() {
    const material = new THREE.MeshStandardMaterial({ color: 0x827b70, roughness: 0.93, flatShading: true });
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 boulderPoint;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nboulderPoint = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 boulderPoint;')
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          vec3 p = boulderPoint;
          float veins = sin(29.0*p.y + 4.0*sin(8.0*p.x + p.z*8.0) + 7.0*p.x);
          float layers = sin(11.0*p.x+19.0*p.y+5.0*p.z) * cos(12.0*p.y-9.0*p.z);
          float grain = sin(94.0*p.x+71.0*p.y) * cos(111.0*p.z+84.0*p.y);
          float fissures = smoothstep(.91,.99,veins) * smoothstep(-.28,.23,layers);
          diffuseColor.rgb *= (.81 + layers*.16 + grain*.065) * (1.0-.40*fissures);
        `);
    };
    return material;
  }
  function makeArt(mount, logsAsset) {
    const field = new THREE.Scene();
    field.background = fortressSky;
    field.fog = new THREE.Fog(0x333e55,16,95);
    const skyLight = new THREE.HemisphereLight(0xc0c9e8,0x493b4c,.86);
    const moon = new THREE.DirectionalLight(0xaabbf1,.72);
    const rim = new THREE.DirectionalLight(0xaac4ff,.58);
    moon.position.set(-9,12,-3);
    rim.position.set(6,4,12);
    field.add(skyLight,moon,rim);
    const rain = [rainStreaks,rainRings].map(source => {
      const layer = source.clone();
      layer.geometry = source.geometry.clone();
      layer.material = source.material.clone();
      field.add(layer);
      return layer;
    });
    const water = stageMesh(field,new THREE.PlaneGeometry(230,254).rotateX(-Math.PI*.5),
      riverMaterial.clone(),0,RIVER_Y,-102);
    water.material.color.setHex(0x546d86);
    water.material.map = riverTex.clone();
    for (const cliff of bridgeCliffs.children) {
      if ((cliff.position.x > 0 && cliff.position.z < -17) || cliff.position.z < -207) continue;
      field.add(cliff.clone());
    }
    const crumble = makeBridgeStage(field);
    makeForestRoad(field);
    makeForestScenery(field);
    const cage=new THREE.Group();
    cage.position.set(0,0,-route.cage);
    field.add(cage);
    cage.scale.set(1.35,1.14,1.43);
    cage.add(new THREE.Mesh(mCage(),MAT));
    const door=stageMesh(cage,mCageDoor(),MAT,CAGE_DOOR.x,0.20,1.25);
    const gems=ruby.map((color,i)=>{
      const mat=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.54,
        metalness:.24,roughness:.30,flatShading:true});
      const gem=stageMesh(field,new THREE.OctahedronGeometry(.39),mat,0,0,0);
      const light=volcanicSprite(field,glowTex,color,.39);
      return {gem,light};
    });
    const logs=obstacles.map((log,i)=>{
      const source=logsAsset.children[i%logsAsset.children.length];
      const mesh=source.clone(true);
      mesh.position.set(pathCenter(log.d)+log.x,0,-log.d); mesh.rotation.y=log.yaw;
      field.add(mesh); return mesh;
    });
    const shadow=stageMesh(field,new THREE.PlaneGeometry(2.45,3.75).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:0x1b1611,map:glowTex,transparent:true,opacity:.55,depthWrite:false}),0,.035,0);
    const stoneShape=meteorBodies[0].geometry;
    const bigRock=stageMesh(field,stoneShape,boulderMaterial(),
      0,0,-route.breakAt,5.7,5.4,5.0);
    const emberColor=0xff7019;
    const rocks=Array.from({length:5},()=>{
      const model=burningRockModels[0];
      const mesh=stageMesh(field,model?.geometry ?? stoneShape,model?.material ?? meteorBodies[0].material,0,0,0);
      const flame=volcanicSprite(field,glowTex,emberColor,.66);
      const tail=Array.from({length:4},()=>volcanicSprite(field,glowTex,emberColor,.31));
      return {mesh,flame,tail};
    });
    const dust=Array.from({length:9},()=>volcanicSprite(field,glowTex,0xc9ae88,.38,false));
    const arrowMaterial=new THREE.MeshBasicMaterial({color:0xe8c393});
    const enemyArrow=new THREE.MeshBasicMaterial({color:0xeaa15a});
    const arrows=Array.from({length:16},()=>stageMesh(field,mFlightArrow(),arrowMaterial,0,0,0,1.18,1.18,1.18));
    const marks=makeVolcanicFootprints(field,new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),8,0xffa251);
    field.add(mount.actor);
    return {field,mount,logs,shadow,cage,door,gems,crumble,bigRock,rocks,dust,arrows,arrowMaterial,enemyArrow,marks,models:null};
  }

  function actorFrom(rig, field, clips) {
    const group=new THREE.Group();
    field.add(group);
    const character=cloneVolcanicMount(rig,group);
    const mixer=new THREE.AnimationMixer(character.actor);
    const actions = Object.fromEntries(Object.entries(clips(character.bones)).filter(([,clip])=>clip)
      .map(([name,clip])=>[name,mixer.clipAction(clip)]));
    return {group,...character,mixer,actions};
  }
  function makeActors(field) {
    const playerRig=RIGS.find(r=>r.spec.crossingActor);
    const orc=RIGS.find(r=>r.spec.glb==='orcTripoCrowd'&&r.spec.crowd==='grunt');
    const eagle=RIGS.find(r=>r.spec.glb==='eagle'&&r.spec.clip==='Flap');
    if (!playerRig || !orc || !eagle) return null;
    const { act }=playerRig;
    const player=actorFrom(playerRig,field,()=>({
      idle:act.crossingIdle.getClip(), walk:act.crossingWalk.getClip(),
      left:act.crossingLeft.getClip(), right:act.crossingRight.getClip(),
      jump:act.crossingJump.getClip(), aim:act.aim.getClip(), shoot:act.shoot.getClip(),
      death:act.crossingDeath.getClip(),
    }));
    const bowGeometry=mBow(), bowMaterial=archerGearMaterials();
    player.bow=stageMesh(player.group,bowGeometry,bowMaterial,0,0,0,.75,.75,.75);
    const guardBow = bowGeometry.clone();
    guardBow.groups = guardBow.groups.filter(group => group.materialIndex !== 2);
    const cord = new THREE.LineBasicMaterial({ color: 0xe0c895 });
    const heldArrow = mFlightArrow();
    const heldArrowMaterial = new THREE.MeshBasicMaterial({ color: 0xe5bd82, vertexColors: true });
    const guards=[0,1].map(i=>{
      const character=actorFrom(orc,field,bones=>Object.fromEntries(
        ['left','right','death'].map(name => [name, orcArcherClip(bones, name)])));
      character.group.name = 'Orco arquero ' + (i + 1);
      const wrist = character.bones.LeftHand;
      character.bow=stageMesh(wrist,guardBow,bowMaterial,0,0,0);
      character.bow.name = 'Arco del guardia';
      const line = new THREE.BufferGeometry().setAttribute('position',
        new THREE.BufferAttribute(new Float32Array(9), 3).setUsage(THREE.DynamicDrawUsage));
      character.cord = new THREE.Line(line, cord);
      character.cord.frustumCulled = false;
      character.bow.add(character.cord);
      character.heldArrow = stageMesh(character.group, heldArrow, heldArrowMaterial, 0,0,0,.78,.78,.78);
      character.heldArrow.name = 'Flecha preparada';
      character.aimMixer = new THREE.AnimationMixer(character.actor);
      character.aimAction = character.aimMixer.clipAction(orcArcherClip(character.bones, 'shoot'));
      character.aimAction.paused = true;
      return character;
    });
    const birds=Array.from({length:4},()=>{
      const bird=actorFrom(eagle,field,()=>({flap:eagle.act.Flap.getClip()}));
      for (const {material,emissive} of bird.materials) {
        material.color.multiplyScalar(.34);
        emissive.multiplyScalar(.46);
        material.emissive.copy(emissive);
      }
      return bird;
    });
    return {player,guards,birds};
  }
  function putBow(character, scale, toward) {
    const hand=character.bones.LeftHand ?? character.bones.RightHand;
    hand.getWorldPosition(point);
    character.bow.position.copy(character.group.worldToLocal(point));
    character.bow.position.y+=.02;
    character.bow.scale.setScalar(scale);
    character.bow.rotation.set(toward,Math.PI*.5,-.12);
  }
  function orientGuardBow(character, pitch, roll) {
    const hand = character.bones.LeftHand;
    character.group.updateMatrixWorld(true);
    hand.matrixWorld.decompose(handPosition, handWorld, handScale);
    character.bow.scale.set(0.86 / handScale.x, 0.86 / handScale.y, 0.86 / handScale.z);
    bowWorld.setFromRotationMatrix(character.group.matrixWorld);
    character.bow.quaternion.setFromEuler(bowAngles.set(pitch, Math.PI * 0.5, roll))
      .premultiply(bowWorld)
      .premultiply(handWorld.invert());
  }
  function poseOrc(T,e,character) {
    const { group, bow, bones, cord, heldArrow, aimMixer, aimAction } = character;
    const deadAge=e.dead===null ? -1 : T.t-e.dead;
    const fallDuration = character.actions.death.getClip().duration;
    group.visible=deadAge<fallDuration+0.68;
    if (!group.visible) return;
    group.position.set(e.x, -0.68 * smoothstep(deadAge, fallDuration + 0.20, fallDuration + 0.68), -e.d);
    group.rotation.y=e.fallYaw ?? guardHeading(T, e);
    heldArrow.visible = false;
    const attack = deadAge < 0 ? e.attack : null;
    if (!attack && aimAction.isScheduled()) aimAction.stop();
    const step=e.movement>0?'left':'right';
    sampleBlendedActor(character,e,deadAge<0 ? step : 'death',deadAge<0?e.stride%1:clamp(deadAge/fallDuration,0,1),T.t);
    const age = attack ? T.t - attack.at : 0;
    const draw = attack ? smoothstep(age, .08, guardShot.release - .02) *
      (1 - smoothstep(age, guardShot.release + .12, guardShot.finish)) : 0;
    const recoil = attack?.fired ? 1 - smoothstep(age, guardShot.release + .035, guardShot.release + .27) : 0;
    if (attack) {
      if (!aimAction.isScheduled()) aimAction.play();
      const release = window.HORSE_GUARD_ANIMATIONS.shoot.release;
      const duration = aimAction.getClip().duration;
      aimAction.time = age < guardShot.release ? lerp(0, release, clamp(age / guardShot.release, 0, 1)) :
        lerp(release, duration - 1e-5, clamp((age - guardShot.release) / (guardShot.finish - guardShot.release), 0, 1));
      aimAction.setEffectiveWeight(smoothstep(age, 0, .19) * (1 - smoothstep(age, guardShot.finish - .15, guardShot.finish)));
      aimMixer.update(0);
    }
    const cordDraw = attack?.fired ? 0.034 * recoil * Math.sin(age * 72) : 0.39 * draw;
    if (deadAge<0) {
      aimVolcanicRiderArm(bones,'Left',1,group.localToWorld(guardGrip(draw, recoil, point)));
      orientGuardBow(character, -.08 + .12 * recoil, .15 * (1 - draw));
      bow.localToWorld(bowNock.set(BOW_TIP.x + .39 * draw + .07 * recoil, .042 + .075 * recoil, 0));
      group.worldToLocal(bowNock);
      point.set(-.58, 1.05, .16).lerp(bowNock, draw);
      aimVolcanicRiderArm(bones,'Right',-1,group.localToWorld(point));
      heldArrow.visible = Boolean(attack && !attack.fired && age >= .16);
      if (heldArrow.visible) {
        group.worldToLocal(bow.getWorldPosition(bowGrip));
        delta.copy(bowGrip).sub(bowNock);
        delta.y -= 0.025;
        delta.normalize();
        heldArrow.position.copy(bowNock).addScaledVector(delta, .39);
        heldArrow.quaternion.setFromUnitVectors(arrowForward, delta);
      }
    } else {
      orientGuardBow(character, -.28, lerp(.15, 1.50, smoothstep(deadAge, .60, 1.68)));
    }
    const vertices = cord.geometry.attributes.position;
    vertices.setXYZ(0, BOW_TIP.x, BOW_TIP.y, 0);
    vertices.setXYZ(1, BOW_TIP.x + cordDraw, .042 * draw, 0);
    vertices.setXYZ(2, BOW_TIP.x, -BOW_TIP.y, 0);
    vertices.needsUpdate = true;
  }
  function renderActors(T, models, view) {
    const L=T.horseLevel,C=T.crossing,{player,guards,birds}=models;
    const mountView=view.riding;
    player.group.visible=!mountView;
    if (player.group.visible) {
      const aimWeight=Boolean(C.aim);
      const release=T.t-C.shotAt;
      const dead=Boolean(C.death), leap=view.leap>0 || C.jumpAge!==null;
      const hold=mountView || L.cut;
      const moving=view.walk || C.walkBlend>.21;
      const clip=dead?'death':leap?'jump':aimWeight?'aim':release<.37?'shoot':moving?
        (!hold&&Math.abs(C.strafeBlend)>.71?(C.strafeBlend>0?'right':'left'):'walk'):'idle';
      const phase=dead?(T.t-C.death.at)/1.35:leap?(view.leap || C.jumpFrame/1.4):aimWeight?.60:
        release<.37?release/.37:moving?(hold?T.t*1.25:C.stride)%1:.31;
      player.group.position.set(view.playerX, (L.cut?view.lift:C.lift), -view.playerD);
      player.group.rotation.y = Math.PI + (L.cut ? view.playerYaw : release < .25 ? C.shotYaw : C.yaw);
      sampleBlendedActor(player,T,clip,clamp(phase,0,1),T.t);
      putBow(player,.75,C.bowPitch*.43);
    }
    for (const [i,e] of L.guards.entries()) poseOrc(T,e,guards[i]);
    for (const [i,bird] of birds.entries()) {
      const e=L.birds[i];
      const dying=e?.dead!=null ? T.t-e.dead : 0;
      bird.group.visible=Boolean(e)&&dying<1.65;
      if (!bird.group.visible) continue;
      bird.group.position.set(e.x + dying*.49,Math.max(.24,e.h-dying*dying*5.8),-e.d+dying*2.4);
      bird.group.rotation.set(e.attack?.at!=null ? -.28 : -.083,
        Math.atan2((playerX(T)-e.x)*.36, Math.max(3,e.d-metres(T))), Math.sin(T.t*2+i)*.17+dying*1.5);
      sampleBlendedActor(bird,e,'flap',((T.t-e.index*.18)*1.47%1+1)%1,T.t);
    }
  }
  function actorsView(T) {
    const L=T.horseLevel;
    const view={playerX:playerX(T),playerD:metres(T),playerYaw:0,mountX:playerX(T),mountD:metres(T),
      mountYaw:L.run.yaw,riding:mounted(L),lift:0,leap:0,walk:false};
    if (!L.cut && !view.riding) {
      Object.assign(view,{mountX:0,mountD:route.cage+.05,mountYaw:Math.PI});
      return view;
    }
    if (!L.cut) return view;
    const age=T.t-L.cut.at;
    const release=smoothstep(age,.86,2.19), towardPath=smoothstep(age,3.28,4.89);
    const approach=smoothstep(age,3.54,5.11), mount=smoothstep(age,5.09,5.62);
    const x=lerp(0,pathCenter(route.mountAt)+.24,towardPath);
    const d=lerp(route.cage-3.20,route.mountAt,towardPath);
    Object.assign(view,{
      mountX:x, mountD:lerp(route.cage+.05,d,release),
      mountYaw:lerp(Math.PI,.11,smoothstep(age,2.28,4.57)),
      playerX:lerp(L.cut.x,x-.87*(1-mount),approach),
      playerD:lerp(L.cut.d,d+.18,approach),
      playerYaw: -.72 * (1-mount), lift:1.55*mount,
      riding:age>=5.57,walk:age>=3.54 && age<5.11,leap: mount>0 ? mount*.8+.06 : 0,
    });
    return view;
  }
  function drawSceneCamera(T, view) {
    const L=T.horseLevel, C=T.crossing, rider=view.riding, d=view.playerD, x=view.playerX;
    const reveal=L.cut ? T.t-L.cut.at : 0;
    const cinematic=L.cut?smoothstep(reveal,0,1.02)*(1-smoothstep(reveal,5.22,5.95)):0;
    const road=pathCenter(d+10);
    camera.position.set(x*.84+pathCenter(d)*.16, rider ? 5.05 : 4.10, -d+(rider?9.05:7.8));
    cameraLook.set(rider?lerp(x,road,.35):x*.67, rider?1.83:1.59, -d-(rider?8.3:7));
    if (cinematic) {
      const fall=smoothstep(reveal,1.40,2.61), link=smoothstep(reveal,3.20,5.46);
      point.set(lerp(6.4,-3.2,fall)* (1-link) + 1.5*link,lerp(5.9,7.7,fall),lerp(-19,-22.5,fall));
      camera.position.lerp(point,cinematic);
      point.set(lerp(2.55*fall,3.2,link),lerp(1.5,2.5,fall),lerp(-route.cage,-route.breakAt+.55,fall)*(1-link)+(-route.mountAt-4)*link);
      cameraLook.lerp(point,cinematic);
    }
    camera.position.sub(cameraLook).multiplyScalar(Math.pow(.91,C.zoom)).add(cameraLook);
    camera.fov=lerp(rider?56:52,60,cinematic);
    camera.lookAt(cameraLook); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  }

  function renderDanger(T) {
    const L=T.horseLevel;
    rockClock.value=T.t;
    for (const mark of art.marks) mark.visible=false;
    let warning=0;
    const warn=(x,d,range,age,color)=>{
      if (warning>=art.marks.length) return;
      const mark=art.marks[warning++];
      setVolcanicFootprint(mark,x/BWW,d/DZ,range,clamp(age,0,1),.87);
      mark.material.uniforms.warningColor.value.setHex(color);
    };
    if (!T.crossing.death) {
      for (const guard of L.guards) if (guard.attack && !guard.attack.fired)
        warn(guard.attack.x,guard.attack.d,.95,(T.t-guard.attack.at)/guardShot.release,0xffbd73);
      for (const bird of L.birds) if (bird.attack && !bird.attack.checked)
        warn(bird.attack.x,bird.attack.d,1.32,(T.t-bird.attack.at)/1.30,0xffb574);
    }
    for (const [i,fx] of art.rocks.entries()) {
      const rock=L.danger[i], active=rock&&!rock.done;
      fx.mesh.visible=fx.flame.visible=Boolean(active);
      for (const s of fx.tail) s.visible=Boolean(active);
      if (!active) continue;
      const p=clamp((T.t-rock.at)/rock.flight,0,1);
      warn(rock.x,rock.d,rock.radius,p,0xff903d);
      fx.mesh.position.set(rock.x+4.7*(1-p),.49+19.7*(1-p*p),-rock.d+3.1*(1-p));
      fx.mesh.rotation.set(p*4.2,i+p*3.1,.25+p*3);
      fx.mesh.scale.setScalar(1.24+rock.radius*.19);
      fx.flame.position.copy(fx.mesh.position).add(point.set(0,.24,0));
      fx.flame.scale.set(3.5,3.3,1);
      for (const [k,s] of fx.tail.entries()) {
        const trailing=clamp(p-(k+1)*.046,0,1);
        s.position.set(rock.x+4.7*(1-trailing),.50+19.7*(1-trailing*trailing),-rock.d+3.1*(1-trailing));
        const size=2.75-.45*k;
        s.scale.set(size,size*1.6,1);
      }
    }
    for (const [i,mesh] of art.arrows.entries()) {
      const a=L.bolts[i];
      mesh.visible=Boolean(a);
      if (!a) continue;
      mesh.material=a.player?art.arrowMaterial:art.enemyArrow;
      mesh.position.copy(a.p);
      mesh.quaternion.setFromUnitVectors(point.set(0,0,-1),a.direction);
    }
  }
  function renderBridge(T) {
    const L=T.horseLevel, age=L.cut?T.t-L.cut.at:L.destroyed?8:0;
    const impact=age-2.89;
    art.door.rotation.y = -1.58*smoothstep(age,.04,.87);
    for (const [i,{gem,light}] of art.gems.entries()) {
      const token=L.gems[i], locked=!guardsDefeated(L), current=i===L.unlocked;
      gem.visible=light.visible=i>=L.unlocked;
      if (!gem.visible) continue;
      gem.position.set(token.x,token.h,-token.d);
      gem.rotation.set(.18,T.t*1.45+i*.61,0);
      gem.scale.setScalar(!locked&&current ? 1.03+.079*Math.sin(T.t*5) : .83);
      gem.material.emissiveIntensity=locked?.13:current?.91:.22;
      light.position.copy(gem.position).z+=.10;
      light.scale.setScalar(current?1.65:1.07);
      light.material.opacity=locked?.10:current?.57:.16;
    }
    art.bigRock.visible=age>1.52 && impact<1.06;
    const falling=clamp((age-1.52)/1.37,0,1);
    art.bigRock.position.set(4.3*(1-falling),lerp(24,2.4,falling**2)-Math.max(0,impact)*11.9,-route.breakAt-3.5+(falling*3.1));
    art.bigRock.rotation.set(.42+falling*2.7,falling*.55,.67+falling*1.5);
    for (const part of art.crumble) {
      const delay=(part.index%5)*.045+Math.floor(part.index/5)*.036;
      const fall=Math.max(0,impact-delay);
      part.mesh.visible=fall<1.15;
      part.mesh.position.set(part.x+(part.x*.31+Math.sin(part.index)*.46)*fall,
        -.42-fall*fall*9.7,-part.d+fall*(Math.cos(part.index)*.90-.36));
      part.mesh.rotation.set(fall*(1+Math.sin(part.index)*.55),fall*.57,fall*(.7+part.x*.28));
    }
    for (const [i,dust] of art.dust.entries()) {
      const t=impact-i*.02;
      dust.visible=t>0 && t<1.58;
      if (!dust.visible) continue;
      const spread=(1+t*2.35), size=(1.2+(i%3)*.58)*spread;
      dust.position.set(Math.cos(i*2.4)*spread,.30+t*2.36,-route.breakAt+Math.sin(i*2.4)*spread);
      dust.scale.set(size,size*.72,1);
      dust.material.opacity=(1-t/1.58)*.62;
    }
  }
  function render(T) {
    if (!renderer || !art || !T.horseLevel.available) return;
    const L=T.horseLevel,C=T.crossing,view=actorsView(T),{run}=L;
    art.models ??= makeActors(art.field);
    if (art.mount.actor.parent!==art.field) art.field.add(art.mount.actor);
    drawSceneCamera(T,view);
    if (!C.death) {
      run.aim= view.riding ? C.aim ? .95 : .94*(1-smoothstep(T.t-C.shotAt,.09,.62)) : 0;
      const combat=C.aim ? aim(T,aimRay.set(camera.position,
        delta.set(C.aim.x/W*2-1,1-C.aim.y/H*2,.5).unproject(camera).sub(camera.position).normalize())) : null;
      run.aimPitch=combat ? Math.atan2(combat.h-2.72-C.lift,Math.max(1.3,(combat.d-C.d)*DZ)) : C.bowPitch;
      run.aimYaw=combat ? Math.atan2(playerX(T)-WX(combat.lx),Math.max(1.3,(combat.d-C.d)*DZ)) - run.yaw : C.shotYaw-run.yaw;
    } else run.aim=0;
    const age=L.cut?T.t-L.cut.at:0;
    if (L.cut || !view.riding) {
      run.elapsed=L.cut?.at!=null && (age>.85&&age<2.23 || age>3.0&&age<4.89) ? .48 : 0;
      run.phase=(T.t*.64)%art.mount.gallop.getClip().duration;
      run.jumpTime=null;
    }
    art.mount.riderPivot.visible=view.riding;
    for (const rein of art.mount.reins) rein.rein.visible=view.riding;
    run.x=view.mountX; run.distance=view.mountD;
    horseTrial.renderRider({...run,yaw:view.mountYaw},art.mount);
    for (const rein of art.mount.reins) rein.rein.visible &&=view.riding;
    if (C.death && view.riding) {
      const fall=smoothstep(T.t-C.death.at,0,1.1);
      art.mount.actor.rotateZ(fall*.16);
    }
    art.shadow.position.set(view.mountX,.045,-view.mountD);
    art.shadow.material.opacity=view.riding?.50:.42;
    renderBridge(T);
    renderDanger(T);
    if (art.models) renderActors(T,art.models,view);
    renderer.render(art.field,camera);
  }

  function draw(T) {
    const L=T.horseLevel,C=T.crossing;
    if (!L.available) clear('#272537');
    iconButton(BTN.pause.x,BTN.pause.y,'pause');
    iconButton(BTN.mute.x,BTN.mute.y,'mute');
    drawHearts(T);
    if (!L.available) {
      textO(L.failed?'No se pudo cargar el nivel':'Preparando el nivel del caballo…',CX,H*.48,24,'#ffebb2');
      return;
    }
    let title, detail;
    if (C.death) title=T.lives?'Volviendo al sendero':'Fin del recorrido';
    else if (L.cut) {
      title=T.t-L.cut.at<2.75?'EL CABALLO ES LIBRE':'EL PUENTE SE DERRUMBA';
      if (L.destroyed) detail='Sigue el camino de la derecha';
    } else if (L.phase==='bridge') {
      title='EL RESCATE DEL CABALLO';
      if (!guardsDefeated(L)) {
        const remaining=alive(L.guards).length;
        detail=metres(T)<3.4?'Avanza por el puente hacia la jaula':
          alive(L.guards).some(e=>e.attack&&!e.attack.fired)?'Esquiva las flechas de los orcos':`Orcos guardianes · ${remaining}/2`;
      } else detail=`Diamantes · ${L.unlocked}/3 · Dispara en orden`;
    } else if (L.phase==='forest') {
      title='EL SENDERO DEL BOSQUE';
      const next=obstacles.find(log=>log.d>metres(T));
      detail=next&&next.d-metres(T)<6.1?'¡Salta sobre los troncos!':'Guía al caballo por el sendero';
    } else if (L.phase==='eagles') {
      title='ÁGUILAS NEGRAS';
      detail=`${L.birds.length-alive(L.birds).length}/${L.birds.length} derribadas · Dispara desde la silla`;
    } else if (L.phase==='meteors') {
      title='ROCAS EN LLAMAS';
      detail='Inclina hacia delante para galopar más rápido';
    } else title='¡EL BOSQUE QUEDA ATRÁS!';
    textO(title,CX,104,23,'#ffe1a6');
    if (detail) textO(T.t<L.noticeUntil?L.notice:detail,CX,137,16.5,'#fff0ce');
    if (L.phase==='bridge'&&guardsDefeated(L)&&!L.cut) {
      for (const [i,gem] of L.gems.entries()) {
        if (i<L.unlocked) continue;
        const [x,y]=sp(gem.x/BWW,gem.d/DZ,gem.h+.53);
        textO(String(i+1),x,y,i===L.unlocked?21:17,i===L.unlocked?'#ffe7a2':'#e3dbcb');
      }
    }
    if (!L.cut && L.phase==='bridge') {
      for (const e of alive(L.guards)) {
        const [x,y]=sp(e.x/BWW,e.d/DZ,2.42);
        ctx.fillStyle='#28212b'; ctx.fillRect(x-20,y,40,5);
        ctx.fillStyle='#f09369'; ctx.fillRect(x-20,y,10*e.hp,5);
      }
    }
    drawFx();
    drawCrossingAim(C.aim);
  }
  return { initialize, canMove, canShoot, canSkip, skip, update, aim, render, draw };
})();
