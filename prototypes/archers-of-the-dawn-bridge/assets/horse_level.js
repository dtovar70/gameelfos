const horseLevel = (() => {
  const route = {
    cage: 28, breakAt: 41.5, gapStart: 37, gapEnd: 47, mountAt: 31.4,
    descentStart: 36, descentEnd: 59, ascentStart: 185, ascentEnd: 207,
    returnAt: 215, eagleAt: 91, meteorsAt: 144, finish: 229, drop: 6.6,
    width: 8.4, pace: 5.56, rush: 7.4, shotTime: 0.35,
  };
  const obstacles = [
    { d: 49, x: -1.68, yaw: 0.14 }, { d: 55, x: 1.60, yaw: -0.13 },
    { d: 62, x: -1.58, yaw: -0.12 }, { d: 69, x: 1.69, yaw: 0.14 },
    { d: 76, x: -1.56, yaw: 0.07 }, { d: 83, x: 1.54, yaw: -0.08 },
    { d: 90, x: -1.60, yaw: 0.13 }, { d: 97, x: 1.49, yaw: -0.11 },
    { d: 104, x: -1.58, yaw: 0.10 }, { d: 111, x: 1.64, yaw: -0.13 },
    { d: 118, x: -1.53, yaw: 0.09 }, { d: 125, x: 1.67, yaw: 0.06 },
    { d: 132, x: -1.62, yaw: -0.12 }, { d: 139, x: 1.51, yaw: 0.11 },
  ];
  const forestStart = 145, forestLength = 39;
  const forestMeteor = { firstDelay:1.75, interval:2.1, flight:1.38, radius:1.72 };
  const escape = { start: 225, pickup: 349, land: 231, finalStop: 251, bridgeEnd: 378 };
  const volcanoSite = { x:-22, d:259, height:25, spill:218, turnAt:5.1, escapeAt:7.25 };
  const waterCrystals=[[-2.45,336,11.75],[2.30,318,11.90],[-.45,300,11.65],
    [-2.45,282,11.85],[2.55,264,11.65],[-1.15,246,11.75]];
  const waterCrystalHealth=5;
  const pickupTime=3.35, horseReleaseAt=1.87;
  const finalTrees={throwRate:1.28,rockInterval:1.76,arrowInterval:5.15,warning:1.12,flight:.63,radius:1.02};
  const finalRockOffsets=[[0,0],[2.7,1.7],[-2.7,.65],[.35,3.1]];
  const forestLogs = [5,14,23,33].map((d,i)=>({d,x:i%2?1.55:-1.64,yaw:(i%2?1:-1)*.10}));
  const bridgeLogs = [237,247,258,269,281,292,304,316,327,339].map((d,i)=>({
    d,x:i%2?2.25:-2.25,yaw:(i%2?1:-1)*.13
  }));
  const allLogs = [...obstacles,...bridgeLogs];
  const saplingSites = [[76,-5.15],[107,5.2],[133,-5.15]];
  const escapeTrees = [[251,-5.2],[279,5.3],[310,-5.3],[333,5.2]];
  const rescueCage = { scaleX: 1.35, scaleY: 1.14, scaleZ: 1.43, hoofClearance: .025 };
  const footLimit = () => BWW-.52;
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const guardShot = { drawAt: .20, release: 0.68, finish: 1.06, recovery: 0.70, stagger: 0.44,
    speed: 18.8, minFlight: 0.32 };
  const point = new THREE.Vector3(), delta = new THREE.Vector3(), aimRay = new THREE.Ray();
  const bowNock = new THREE.Vector3(), bowGrip = new THREE.Vector3(), arrowForward = new THREE.Vector3(0, 0, -1);
  const bowAngles = new THREE.Euler(), bowWorld = new THREE.Quaternion(), handWorld = new THREE.Quaternion();
  const handPosition = new THREE.Vector3(), handScale = new THREE.Vector3();
  const bowMatrix=new THREE.Matrix4(),bowScale=new THREE.Matrix4();
  const playerBowDirection=new THREE.Vector3(),playerBowStart=new THREE.Vector3(),playerBowTarget=new THREE.Vector3();
  const shotLine=new THREE.Vector3(),torsoParent=new THREE.Quaternion(),torsoTurn=new THREE.Quaternion();
  const stanceRotation=new THREE.Quaternion(),footPoint=new THREE.Vector3();
  const rayPoint = new THREE.Vector3(), bounds = new THREE.Sphere(), up = new THREE.Vector3(0, 1, 0);
  const eagleRay=new THREE.Ray(),eagleBounds=new THREE.Sphere(new THREE.Vector3(),1);
  const eagleHitTint=new THREE.Color(0xffa169);
  const cameraLook = new THREE.Vector3();
  let art, mountLoading, courseLoading;

  function preload() {
    if (!renderer) return;
    art ??= makeOpeningArt();
    if (!mountLoading) {
      art.mountFailed=false;
      mountLoading=horseMount.getModels().then(mount=>{
        art.mount=mount;
        art.field.add(mount.actor);
      }).catch(error=>{
        mountLoading=null;
        art.mountFailed=true;
        console.warn('Caballo del nivel 4',error);
      });
    }
    if (!courseLoading) {
      art.courseFailed=false;
      const loader=new THREE.GLTFLoader();
      courseLoading=Promise.all([
        loader.loadAsync('assets/horse_logs.glb'),
        loader.loadAsync('assets/horse_finale.glb'),
        loader.loadAsync('assets/horse_trail_sign.glb'),
      ]).then(([logs,finale,sign])=>{
        addCourseArt(art,logs.scene,finale.scene,sign.scene);
      }).catch(error=>{
        courseLoading=null;
        art.courseFailed=true;
        console.warn('Sendero del nivel 4',error);
      });
    }
  }

  function initialize(T) {
    T.horseLevel = {
      phase: 'bridge', cut: null,
      guards: [[-2.36,20],[2.36,22.1],[-5.05,24.2],[5.05,25.5]].map(([lane,d],index)=>({
        kind:'guard',x:lane,lane,d,hp:6,maxHp:6,index,dead:null,next:null,attack:null,age:0,movement:0,stride:0
      })),
      gems: crossingDiamonds(route.cage / DZ, 0, FORTRESS_CAGE_DIAMONDS, 0.24, 2.19)
        .map(gem => ({ ...gem, kind: 'gem', x: WX(gem.lx), d: gem.d * DZ })),
      unlocked: 0, gemsAt:null, birds: [], bolts: [], danger: [], treeRocks: [], skyArrows:[], forestShift: null, forestCells: new Map(),
      saplings: saplingSites.map(([d,offset],index)=>({kind:'sapling',index,d,offset,hp:6,maxHp:6,dead:null,next:0,attack:null})),
      finale: { at:null, front:volcanoSite.spill, crystals:[], quenched:0, water:[] },
      run: { x: 0, distance: 0, yaw: 0, elapsed: 0, phase: 0, fromPhase: 0, jumpTime: null, jumpQueuedUntil: -Infinity },
      passed: new Set(), available: false, nextRock: 0, rockCount: 0,
      graceUntil: 0, destroyed: false, collapseTime:null, notice: '', noticeUntil: 0,
    };
  }

  const metres = T => T.crossing.d * DZ;
  const playerX = T => WX(T.px);
  const mounted = L => ['forest','eagles','meteors','return','eruption','escape','pickup'].includes(L.phase);
  const air = L => L.phase==='flight' || L.phase==='landing';
  const inScene = L => L.cut || ['eruption','pickup','landing'].includes(L.phase);
  const alive = group => group.filter(e => e.dead === null);
  const guardsDefeated = L => L.guards.every(guard => guard.dead !== null);
  const pathCenter = (d,shift=0) => (12.1 * smoothstep(d, 27, 39) + 9.8 * smoothstep(d, 39, 56) +
    (4.2 * Math.sin((d - 51) * 0.075) + 1.7 * Math.sin((d - 51) * 0.121)) *
    smoothstep(d, 48, 65) * (1 - smoothstep(d, 126, 143))) * (1 - smoothstep(d-shift, 191, route.returnAt));
  function pathFloor(d,shift=0) {
    return -route.drop * smoothstep(d, route.descentStart, route.descentEnd) *
      (1 - smoothstep(d-shift, route.ascentStart, route.ascentEnd));
  }
  const exitShift = T => T.horseLevel.forestShift ?? Infinity;
  const shifted = (T,d) => d+(T.horseLevel.forestShift ?? 0);
  const courseX = (T,d) => pathCenter(d,exitShift(T));
  const courseY = (T,d) => pathFloor(d,exitShift(T));
  const pathPitch = (d,shift=0) => Math.atan2(pathFloor(d+.5,shift)-pathFloor(d-.5,shift),1);
  const bowHeight = L => air(L) ? 12.5 : mounted(L) ? 2.72 : 1.43;
  const laneLimit = d => lerp(0.58, 2.66, smoothstep(d, 35, 45));
  const rockAppearsAt = 1.52, collapseAt = 5.85, resumeRideAt = 10.55;
  const lookForRockAt = 2.20;
  const saddleTransferAt = 10.14, eagleDismountAt = 1.98;
  const horseRunsAt = 7.45;
  const mountedJump = { duration: 1.12, landingPhase: .84, buffer: .18 };
  const mountedFall = { offSaddle: .095, ground: .46, hoofImpact: .48, clipTime: .68, horseSpeed: 2.35, respawn: 1.06 };
  const cagedYaw = Math.PI - .35;

  function canMove(T) { return T.horseLevel.available && !inScene(T.horseLevel) && T.horseLevel.phase !== 'finish'; }
  function canShoot(T) {
    const L = T.horseLevel;
    return !inScene(L) && L.phase !== 'finish' && L.phase !== 'escape';
  }
  function canSkip() {
    return scene === 'crossing' && !graphicsLost && Boolean(state?.horseLevel?.cut) && watchedCinematic('horse-rescue');
  }
  function collapse(T) {
    const L = T.horseLevel;
    if (L.destroyed) return;
    L.destroyed = true;
    L.collapseTime=T.t;
    sfx('shieldBurst');
    playCombat('stoneCrash', 0.83, 0, 'ogreFall', 0.72);
    shake(12, 0.72);
    events.push({ horseBridgeBroken: true, t: T.t });
  }
  function skip(T) {
    const L = T.horseLevel, C = T.crossing;
    if (T.t - L.cut.at >= resumeRideAt) rememberCinematic('horse-rescue');
    collapse(T);
    L.cut = null;
    L.phase = 'forest';
    C.d = C.safeD = route.mountAt / DZ;
    T.px = C.safeLx = courseX(T,route.mountAt) / BWW;
    C.lift = 0;
    L.run.elapsed = 0;
    L.run.jumpTime = null;
    L.run.jumpQueuedUntil = -Infinity;
    L.run.yaw = -Math.atan2(courseX(T,route.mountAt + 1) - courseX(T,route.mountAt), 1);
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
  function horseNeigh(volume, rate, delay=0) {
    const clip=audio?.clips.horseNeigh;
    if (clip && audio.out && !muted) playSample(clip,volume,delay,rate);
  }

  function targets(T) {
    const L = T.horseLevel;
    if (L.phase==='flight') return L.finale.crystals.slice(L.finale.quenched,L.finale.quenched+1);
    if (L.phase==='finalFight') return alive(L.saplings);
    if (mounted(L)) return [...alive(L.birds),...alive(L.saplings).filter(e=>Math.abs(e.d-metres(T))<26)];
    if (L.phase !== 'bridge' || L.cut) return [];
    if (!guardsDefeated(L)) return alive(L.guards);
    return L.gems.filter((gem,i)=>gem.hitAt===null && gemReveal(T,i)>.70);
  }
  function gemReveal(T,index) {
    const at=T.horseLevel.gemsAt;
    return at===null?0:smoothstep(T.t-at-index*.045,0,.34);
  }
  function targetHeight(e) { return e.kind === 'guard' ? 1.36 : e.h; }
  function targetLive(T,e) {
    if (e.kind==='gem') return e.hitAt===null && gemReveal(T,T.horseLevel.gems.indexOf(e))>.70;
    return e.kind==='water'?e.hitAt===null:e.dead===null;
  }
  function intersect(T, ray, range, selected = null) {
    let target = null;
    for (const e of selected ? [selected] : targets(T)) {
      let distance;
      if (e.kind === 'gem') {
        if (ray.direction.z >= -1e-6) continue;
        distance = (-e.d - ray.origin.z) / ray.direction.z;
        if (distance < 0 || distance > range) continue;
        ray.at(distance, rayPoint);
        if (!inCrossingDiamond(e, rayPoint.x / BWW, rayPoint.y)) continue;
      } else if (e.kind==='eagle') {
        const wing=Math.abs(e.bank??0);
        const radiusX=1.42-wing*.21, radiusY=.66+wing*.30;
        eagleRay.origin.copy(ray.origin).sub(bounds.center.set(e.x,e.h,-e.d));
        eagleRay.origin.x/=radiusX; eagleRay.origin.y/=radiusY; eagleRay.origin.z/=.78;
        eagleRay.direction.set(ray.direction.x/radiusX,ray.direction.y/radiusY,ray.direction.z/.78);
        const scale=eagleRay.direction.length();
        eagleRay.direction.divideScalar(scale);
        if (!eagleRay.intersectSphere(eagleBounds,rayPoint)) continue;
        distance=eagleRay.origin.distanceTo(rayPoint)/scale;
      } else {
        bounds.center.set(e.x, targetHeight(e), -e.d);
        bounds.radius = e.kind==='water' ? 1.16 : e.kind==='sapling' ? 1.05 : e.kind==='guard' ? .99 : .91;
        if (!ray.intersectSphere(bounds, rayPoint)) continue;
        distance = ray.origin.distanceTo(rayPoint);
      }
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
  function launchPoint(T,position) {
    const d=metres(T);
    return position.set(playerX(T)+.17,courseY(T,d)+bowHeight(T.horseLevel)+T.crossing.lift*.66,-d-.38);
  }
  function fire(T, requested) {
    const L = T.horseLevel, C = T.crossing, d = metres(T), x = playerX(T);
    const start = launchPoint(T,new THREE.Vector3());
    const aimed=requested!==true;
    const target=aimed?requested:{lx:(x-Math.sin(C.yaw)*20)/BWW,d:(d+Math.cos(C.yaw)*20)/DZ,h:start.y};
    const finish = new THREE.Vector3(WX(target.lx), target.h, WZ(target.d));
    const direction = finish.clone().sub(start).normalize();
    if (L.bolts.length < 12) L.bolts.push({ player: true, aimed, p: start, direction, at: T.t, speed: 29,
      follow: target.horseTarget ?? null, reached: false });
    C.shotAt = T.t;
    C.horseShotDirection=direction.clone();
    C.bowPitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z));
    C.shotYaw = Math.atan2(-direction.x, -direction.z);
    C.shotAimed=aimed;
    bowSound(1);
    events.push({ horseArrow: mounted(L) ? 'mounted' : 'onFoot', t: T.t });
  }
  function beginRescue(T) {
    const L=T.horseLevel;
    if (!art.mount || !art.finale) return;
    L.cut={at:T.t,x:playerX(T),d:metres(T)};
    L.bolts.length=0;
    cancelCrossingInput(); down.clear();
    sfx('cage');
    horseNeigh(1.38,.97,.16);
    events.push({horseRescued:true,t:T.t});
  }
  function hitTarget(T, e) {
    const L = T.horseLevel;
    if (e.kind==='water') {
      e.lastHitAt=T.t;
      if (--e.hp>0) {
        const [x,y]=sp(e.x/BWW,e.d/DZ,e.h);
        burst(x,y,8,'#9deeff',90,.32,2,'shard');
        playCombat('armour',.24,0,'wood',1.25);
        return;
      }
      e.hitAt=T.t;
      L.finale.quenched++;
      L.finale.water.push(e);
      if (soundAllowed('waterCrystal',.16)) playCombat('surfImpact',.55,0,'wood',1.08);
      sfx('rubyCrack');
      events.push({horseWaterCrystal:L.finale.quenched,t:T.t});
      return;
    }
    if (e.kind === 'gem') {
      e.hitAt = T.t;
      L.unlocked++;
      sfx('fortressGem');
      events.push({ horseDiamond: L.unlocked, t: T.t });
      if (L.unlocked===L.gems.length) beginRescue(T);
    } else {
      e.hitAt = T.t;
      if (--e.hp === 0) {
        if (e.kind === 'guard') e.fallYaw = guardHeading(T, e);
        e.dead = T.t;
        e.attack = null;
        T.kills++;
        awardScore(e.kind === 'eagle' ? 230 : 180);
        sfx(e.kind === 'eagle' ? 'eagle' : 'axe');
        events.push({ horseEnemyDefeated: e.kind, index: e.index, t: T.t });
        if (e.kind === 'eagle' && alive(L.birds).length === 0) {
          openForestExit(T);
          L.notice = '¡Sigue hacia la subida al puente!';
          L.noticeUntil = T.t + 1.7;
        } else if (e.kind === 'guard' && guardsDefeated(L)) {
          L.gemsAt=T.t;
          sfx('archersJoin');
          events.push({horseCageGemsRevealed:L.gems.length,t:T.t});
          T.crossing.safeD = T.crossing.d;
          T.crossing.safeLx = T.px;
        }
      } else playCombat('armour', 0.31);
    }
    const [x, y] = sp(e.x / BWW, e.d / DZ, targetHeight(e));
    burst(x, y, 10, e.kind === 'gem' ? '#ff6988' : '#ece4ca', 135, 0.44, 2.5, 'shard');
  }
  function advanceBolts(T, dt) {
    const L = T.horseLevel, x = playerX(T), d = metres(T);
    for (const arrow of L.bolts.slice()) {
      if (T.t - arrow.at > 2.25) { arrow.reached = true; continue; }
      if (arrow.player) {
        const e = arrow.follow;
        if (e && !targetLive(T,e)) { arrow.reached=true; continue; }
        if (e) {
          point.set(e.x, targetHeight(e), -e.d).sub(arrow.p).normalize();
          if (point.dot(arrow.direction) > .12) arrow.direction.lerp(point,Math.min(1,dt*(e.kind==='eagle'?19:13))).normalize();
        }
        const travel = dt * arrow.speed;
        if (!arrow.aimed) {
          arrow.p.addScaledVector(arrow.direction,travel);
          continue;
        }
        aimRay.set(arrow.p, arrow.direction);
        const result = intersect(T, aimRay, travel + 0.04,e);
        if (result.target) {
          arrow.reached=true;
          if (result.target===e || !['gem','water'].includes(result.target.kind)) hitTarget(T,result.target);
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
    for (const e of L.guards) {
      if (e.dead !== null) continue;
      e.age += dt;
      const desired = e.lane + Math.sin(e.age * 1.78 + e.index * 1.8) * 1.17;
      const old = e.x;
      e.x += clamp(desired - e.x, -dt * 2.5, dt * 2.5);
      e.movement = (e.x - old) / dt;
      e.stride += Math.abs(e.x - old) * 0.60;
      e.next ??= T.t + e.index * guardShot.stagger;
      if (!e.attack && T.t >= Math.max(e.next, L.graceUntil)) {
        e.attack = { at: T.t, x: playerX(T), d, fired: false };
      }
      const shot = e.attack;
      if (!shot) continue;
      const age = T.t - shot.at;
      if (!shot.drew && age>=guardShot.drawAt) {
        shot.drew=true;
        const distance=Math.hypot(playerX(T)-e.x,d-e.d);
        if (distance<25 && !muted) playCombat('woodCreak',lerp(.31,.13,clamp(distance/25,0,1)),0,'wood',1.36);
        events.push({horseGuardDraw:e.index+1,age,t:T.t});
      }
      if (age >= guardShot.release && !shot.fired) {
        shot.fired = true;
        const start = guardGrip(1, 0, new THREE.Vector3());
        start.z += 0.14;
        start.applyAxisAngle(up, guardHeading(T, e));
        start.x += e.x;
        start.z -= e.d;
        const end = new THREE.Vector3(shot.x, 0.88, -shot.d);
        L.bolts.push({ player: false, p: start.clone(), direction: end.clone().sub(start).normalize(),
          start, end, at: T.t, flight: Math.max(guardShot.minFlight, start.distanceTo(end) / guardShot.speed),
          reached: false });
        bowSound(1);
        events.push({ horseGuardArrow: e.index + 1, t: T.t });
      }
      if (age >= guardShot.finish) { e.attack = null; e.next = T.t + guardShot.recovery + e.index * 0.20; }
    }
  }
  function beginEagles(T) {
    const L = T.horseLevel, d = metres(T);
    L.phase = 'eagles';
    L.birds = [-4.9, -1.4, 2.8, 5.4].map((offset, i) => ({
      kind: 'eagle', index: i, x: courseX(T,d + 13) + offset, d: d + 11 + i * 2.1,
      h: courseY(T,d + 11 + i * 2.1) + 3.4 + i * 0.97, hp: 2, maxHp:2, dead: null,
      next: T.t + 2.05 + i * 1.42, attack: null,
    }));
    L.notice = 'Dispara a las águilas negras desde la silla';
    L.noticeUntil = T.t + 4.2;
    T.crossing.safeD = route.eagleAt / DZ;
    T.crossing.safeLx = courseX(T,route.eagleAt) / BWW;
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
        bird.h = lerp(attack.fromH, courseY(T,attack.d) + 1.75, dive) + 5.1 * smoothstep(age, 1.31, 1.96);
        bird.d = lerp(attack.fromD, attack.d, dive) - 6.3 * smoothstep(age, 1.32, 1.96);
        if (!attack.checked && age >= 1.30) {
          attack.checked = true;
          if (Math.hypot(playerX(T) - attack.x, d - attack.d) < 1.30) hurt(T, 'Un águila alcanzó a la arquera');
        }
        if (age > 1.96) { bird.attack = null; bird.next = T.t + 3.6; }
      } else {
        const angle = T.t * 1.63 + bird.index * 1.51;
        const blend = Math.min(1, dt * 3.6);
        bird.x = lerp(bird.x, courseX(T,d + 11) + (bird.index - 1.5) * 2.63 + 0.94 * Math.sin(angle), blend);
        bird.d = lerp(bird.d, d + 10 + bird.index * 2 + 1.35 * Math.cos(angle), blend);
        bird.h = lerp(bird.h, courseY(T,bird.d) + 3.22 + bird.index * 0.70 + 0.58 * Math.sin(angle), blend);
      }
      bird.bank=Math.sin(T.t*2+bird.index)*.17;
    }
  }
  function advanceMeteors(T) {
    const L = T.horseLevel, d = metres(T);
    if (T.t>=L.nextRock && (L.forestShift===null || d<shifted(T,route.ascentStart)-12)) {
      const i=L.rockCount++, {flight,radius,interval}=forestMeteor;
      const hitD=d+flight*(route.rush-.82)-.45;
      const local = clamp(playerX(T) - courseX(T,d), -2.55, 2.55);
      const x = courseX(T,hitD) + clamp(local + (i % 2 === 1 ? (local < 0 ? 1 : -1)*1.32 : 0), -2.46, 2.46);
      L.danger.push({ x, d: hitD, at: T.t, flight, radius });
      L.nextRock=T.t+interval;
      sfx('siegeWindup');
    }
    for (const rock of L.danger) {
      if (rock.done || T.t - rock.at < rock.flight) continue;
      rock.done = true;
      const [x, y] = sp(rock.x / BWW, rock.d / DZ, courseY(T,rock.d) + 0.18);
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
  function footInput(T,dt,side,forward) {
    const C=T.crossing;
    const scale=1/Math.max(1,Math.hypot(side,forward));
    let input=C.footInput;
    if (!input || T.t-input.at>dt*1.5) input=C.footInput={side:0,forward:0,at:T.t};
    const ease=1-Math.exp(-dt*(side||forward ? 20.5 : 37));
    input.side=lerp(input.side,side*scale,ease);
    input.forward=lerp(input.forward,forward*scale,ease);
    input.at=T.t;
    if (!side && !forward && Math.hypot(input.side,input.forward)<.025) input.side=input.forward=0;
    return input;
  }
  function advanceOnFoot(T,dt,action,side,forward,min,max,track) {
    const C=T.crossing, motion=FORTRESS_CROSSING, oldX=playerX(T),oldD=metres(T);
    ({side,forward}=footInput(T,dt,side,forward));
    const strength=Math.hypot(side,forward), angle=Math.atan2(Math.abs(side),forward);
    const releasing=T.t-C.shotAt<.22, aiming=crossingAimActive(C.aim);
    const retreat=C.aim||releasing?0:crossingRetreatBlend(side,forward);
    const pillars=track?.pillars;
    const runway=pillars ? crossingBridgeRunway(C.d,pillars[0]/DZ,pillars[1]/DZ) : 1;
    const running=runway*smoothstep(strength,.37,.96);
    const jump=advanceCrossingJump(T,dt,action,forward>.15&&running>.43);
    C.lift=jump.lift;
    const ease=1-Math.exp(-dt*14), gaitWeight=Number(C.jumpAge===null||jump.runningJump);
    const towardSide=smoothstep(angle,Math.PI/4,Math.PI/2);
    const towardBack=smoothstep(angle,Math.PI/2,Math.PI);
    const back=gaitWeight*towardBack*(1-retreat), lateral=gaitWeight*towardSide*(1-towardBack)*(1-retreat)*runway;
    const diagonal=gaitWeight*runway*smoothstep(angle,0,Math.PI/4)*(1-towardSide)*smoothstep(strength,.12,.58);
    // The rig applies back, diagonal and lateral weights in that order.
    const remaining=1-back-diagonal;
    C.backBlend=lerp(C.backBlend,back,ease);
    C.diagonalBlend=lerp(C.diagonalBlend,Math.sign(side)*(back<.999 ? diagonal/(1-back) : 0),ease);
    C.strafeBlend=lerp(C.strafeBlend,Math.sign(side)*(remaining>.001 ? clamp(lateral/remaining,0,1) : 0),ease);
    C.runBlend=lerp(C.runBlend,gaitWeight*running,ease);
    const time=jump.takingOff?0:jump.landingPace*dt;
    const speed=lerp(motion.walk,motion.run*(1-back-lateral)+motion.backRun*back+motion.strafe*lateral,C.runBlend);
    const airSpeed=pillars ? smoothstep(C.lift,.05,.38) : 0;
    const travel=pillars&&jump.jumping&&!jump.runningJump ? lerp(motion.walk,motion.jump,airSpeed) : speed;
    const nextD=clamp(oldD+forward*time*travel,min,max);
    const center=track ? track.center(nextD) : 0, half=track?.half ?? footLimit();
    const bend=track ? center-track.center(oldD) : 0;
    T.px=clamp(oldX+bend+side*time*travel,center-half,center+half)/BWW;
    C.d=nextD/DZ;
    const travelled=Math.hypot(oldX-playerX(T),oldD-metres(T));
    C.walkBlend=lerp(C.walkBlend,clamp(travelled/(motion.walk*dt)*1.6,0,1),ease);
    const stride=lerp(motion.walkStride,motion.runStride,C.runBlend);
    C.stride+=travelled/(stride*(1-back-diagonal-lateral)+motion.runStride*diagonal+motion.strafeStride*lateral+motion.backStride*back);
    if (travelled>.001) T.moved=true;
    let yaw=releasing?C.shotYaw:strength<.05?C.yaw:-.47*side*(1-lateral)*(1-diagonal*.60);
    if (aiming) {
      const target=crossingAimPoint(T,C.aim);
      const dx=WX(target.lx)-playerX(T),dz=target.d*DZ-metres(T);
      yaw=Math.atan2(-dx,dz);
      const height = T.horseLevel ? bowHeight(T.horseLevel) : CROSSING_AIM.height;
      C.bowPitch=Math.atan2(target.h-crossingPlayerFloor(T,C.d)-height-C.lift,Math.hypot(dx,dz));
    } else if (!releasing) {
      C.bowPitch=0;
      if (track && forward>0) yaw+=Math.atan2(-bend,Math.max(.015,nextD-oldD));
      if (retreat) {
        const travelYaw=travelled>.001?Math.atan2(oldX-playerX(T),nextD-oldD):Math.atan2(-side,forward);
        yaw+=retreat*crossingHeadingDelta(yaw,travelYaw);
      }
    }
    C.yaw+=crossingHeadingDelta(C.yaw,yaw)*Math.min(1,dt*(aiming||releasing?22:lerp(10,15,retreat)));
  }
  function advanceHorse(T,dt,action,oldD,oldX,newD,offset,firstLog,lastLog) {
    const L=T.horseLevel,C=T.crossing,run=L.run,{gallop}=art.mount;
    if (action) run.jumpQueuedUntil=T.t+mountedJump.buffer;
    if (run.jumpTime!==null) {
      run.jumpTime+=dt;
      if (run.jumpTime>=mountedJump.duration) {
        run.jumpTime=null;
        run.phase=gallop.getClip().duration*.36;
      }
    }
    if (run.jumpTime===null && T.t<=run.jumpQueuedUntil) {
      run.jumpTime=0;
      run.fromPhase=run.phase;
      run.jumpQueuedUntil=-Infinity;
    }
    const p=run.jumpTime===null?0:run.jumpTime/mountedJump.duration*mountedJump.landingPhase;
    C.lift=.78*smoothstep(p,.14,.51)*(1-smoothstep(p,.54,mountedJump.landingPhase));
    if (newD>oldD) run.phase=(run.phase+(newD-oldD)/4.45)%gallop.getClip().duration;
    run.elapsed=clamp(run.elapsed+dt*(newD>oldD?1:-1.42),0,.65);
    run.yaw=lerp(run.yaw,clamp(-Math.atan2(playerX(T)-oldX,Math.max(.09,newD-oldD)),-1.05,1.05),dt*8.3);
    C.yaw=run.yaw;
    for (let i=firstLog;i<lastLog;i++) {
      const log=allLogs[i];
      const d=logDepth(T,log);
      if (newD<d || L.passed.has(i)) continue;
      L.passed.add(i);
      if (oldD>d || Math.abs(offset-log.x)>(firstLog?1.98:1.62)) continue;
      if (p<.28 || p>.71) hurt(T,'El caballo tropezó con un tronco');
      else events.push({horseLogJump:i+1,t:T.t});
    }
    return p;
  }

  function openForestExit(T) {
    const L = T.horseLevel;
    const cells = Math.max(0,Math.ceil((metres(T)+27-forestStart)/forestLength));
    L.forestShift = cells*forestLength;
    events.push({horseForestExit:forestStart+L.forestShift,t:T.t});
  }

  function logDepth(T,log) {
    return log.d>=escape.start ? shifted(T,log.d) : log.d;
  }

  function forestCellAt(d) {
    return Math.floor((d-forestStart)/forestLength);
  }

  function advanceForestCells(T,oldD,newD,offset,jumpPhase) {
    const L=T.horseLevel;
    const first=Math.max(0,forestCellAt(oldD));
    const last=Math.min(forestCellAt(newD),L.forestShift===null?Infinity:L.forestShift/forestLength-1);
    for (let cell=first;cell<=last;cell++) {
      const base=forestStart+cell*forestLength;
      for (const log of forestLogs) {
        const d=base+log.d;
        if (oldD>=d || newD<d || Math.abs(offset-log.x)>1.62) continue;
        if (jumpPhase<.28 || jumpPhase>.71) hurt(T,'El caballo tropezó con un tronco');
        else events.push({horseLogJump:'forest',t:T.t});
      }
    }
  }

  function updateForestSaplings(T) {
    const L=T.horseLevel,d=metres(T);
    const first=Math.max(0,forestCellAt(d-12));
    const last=Math.min(forestCellAt(d+41),L.forestShift===null?Infinity:L.forestShift/forestLength-1);
    for (const [cell,trees] of L.forestCells) if (cell<first || cell>last) {
      L.saplings=L.saplings.filter(e=>!trees.includes(e));
      L.forestCells.delete(cell);
    }
    for (let cell=first;cell<=last;cell++) {
      if (L.forestCells.has(cell)) continue;
      const base=forestStart+cell*forestLength;
      const trees=[[12,5.3],[29,-5.3]].map(([offset,lane],i)=>({
        kind:'sapling',index:10+cell*2+i,d:base+offset,offset:lane,hp:6,maxHp:6,dead:null,next:0,attack:null
      }));
      L.forestCells.set(cell,trees);
      L.saplings.push(...trees);
    }
  }

  function advanceSaplings(T,dt) {
    const L=T.horseLevel,d=metres(T),v=L.phase==='escape'?8.2:mounted(L)?route.pace:0;
    const final=L.phase==='finalFight',throwRate=final?finalTrees.throwRate:1;
    for (const e of L.saplings) {
      e.x=courseX(T,e.d)+e.offset;
      e.h=courseY(T,e.d)+1.35;
      if (e.dead!==null || e.d<d-8 || e.d>d+30) { e.attack=null; continue; }
      e.yaw=Math.atan2(playerX(T)-e.x,Math.max(3,e.d-d));
      if (T.t<L.graceUntil) {e.attack=null;continue;}
      if (!e.attack && T.t>=e.next && L.treeRocks.length<5) {
        const [dx,dz]=final?finalRockOffsets[((e.throws??0)+e.index)%finalRockOffsets.length]:[0,v*1.65];
        const x=final?clamp(playerX(T)+dx,-5.15,5.15):playerX(T);
        const hitD=final?clamp(d+dz,shifted(T,escape.land)+.2,shifted(T,escape.finalStop)+.7):d+dz;
        e.attack={at:T.t,x,d:hitD,fired:false};
        e.throws=(e.throws??0)+1;
        e.next=T.t+(final?finalTrees.rockInterval:2.65)+e.index%3*.22;
      }
      if (!e.attack) continue;
      const age=(T.t-e.attack.at)*throwRate;
      if (age>=FOREST_SAPLING.releaseAt && !e.attack.fired) {
        e.attack.fired=true;
        const {x,d:hitD}=e.attack, source=forestRockRelease ?? {x:.13,y:.79,z:.42};
        const from=new THREE.Vector3(source.x,source.y,source.z).multiplyScalar(FOREST_SAPLING.height)
          .applyAxisAngle(up,e.yaw).add(new THREE.Vector3(e.x,courseY(T,e.d),-e.d));
        L.treeRocks.push({from,x,d:hitD,at:T.t,flight:final?.90:1.10,radius:1.47});
        playRockThrow(.76,final?.97:1.06);
        events.push({horseTreeRock:e.index,x,d:hitD,t:T.t});
      }
      if (age>=FOREST_SAPLING.throwTime) e.attack=null;
    }
    for (const rock of L.treeRocks) {
      if (rock.done || T.t-rock.at<rock.flight) continue;
      rock.done=true;
      const [x,y]=sp(rock.x/BWW,rock.d/DZ,courseY(T,rock.d)+.10);
      burst(x,y,12,'#ffb171',154,.58,2.5,'shard');
      if (soundAllowed('horseTreeHit',.17)) playCombat('stoneCrash',.41,0,'ogreFall');
      if (T.crossing.lift<.57 && Math.hypot(playerX(T)-rock.x,d-rock.d)<rock.radius)
        hurt(T,'Una roca de los árboles alcanzó a la arquera');
    }
    L.treeRocks=L.treeRocks.filter(rock=>T.t-rock.at<rock.flight+.43);
  }
  function advanceFinalTreeArrows(T) {
    const L=T.horseLevel,{warning,flight,radius,arrowInterval}=finalTrees;
    const playerD=metres(T),playerLane=playerX(T);
    for (const tree of L.saplings) {
      if (tree.dead!==null || T.t<Math.max(tree.nextArrows,L.graceUntil) || playerD<tree.d-34) continue;
      const volley=tree.volleys??0,side=(volley+tree.index)%2===0?1:-1;
      const lane=clamp(playerLane,-4.75,4.75);
      const flank=Math.abs(lane+side*3.05)>5.25?-side:side;
      const firstD=clamp(playerD+.55,shifted(T,escape.land)+.26,shifted(T,escape.finalStop)+1.3);
      const secondD=clamp(playerD+2.25,shifted(T,escape.land)+.26,shifted(T,escape.finalStop)+2);
      const spots=[[lane,firstD],[lane+flank*3.05,secondD]];
      for (const [i,[x,d]] of spots.entries()) {
        const at=T.t+i*.22;
        L.skyArrows.push({x,d,at,flight:warning+flight,radius,side:flank});
        events.push({horseFireArrowWarning:tree.index,x,d,at,t:T.t});
      }
      tree.volleys=volley+1;
      tree.nextArrows=T.t+arrowInterval;
      if (soundAllowed('horseSkyBurn',.35)) playCombat('woodCreak',.38,0,'wood',.87);
    }
    for (const arrow of L.skyArrows) {
      if (arrow.done || T.t-arrow.at<arrow.flight) continue;
      arrow.done=true;
      const [x,y]=sp(arrow.x/BWW,arrow.d/DZ,.10);
      burst(x,y,13,'#ff9e49',178,.49,2.3,'shard');
      if (soundAllowed('horseSkyImpact',.18)) playCombat('wood',.42,0,'armour',1.11);
      if (T.crossing.lift<.64 && Math.hypot(playerLane-arrow.x,playerD-arrow.d)<radius)
        hurt(T,'Una flecha de fuego alcanzó a la arquera');
      events.push({horseFireArrowImpact:true,x:arrow.x,d:arrow.d,t:T.t});
    }
    L.skyArrows=L.skyArrows.filter(arrow=>T.t-arrow.at<arrow.flight+.32);
  }

  function startEruption(T) {
    const L=T.horseLevel;
    L.phase='eruption';
    L.run.jumpTime=null;
    L.run.jumpQueuedUntil=-Infinity;
    T.crossing.lift=0;
    L.finale.at=T.t;
    L.finale.front=shifted(T,volcanoSite.spill)-1.6;
    L.finale.mountYaw=L.run.yaw;
    L.bolts.length=L.danger.length=L.treeRocks.length=0;
    L.forestCells.clear();
    L.saplings=escapeTrees.map(([d,offset],index)=>({
      kind:'sapling',index,d:shifted(T,d),offset,hp:6,maxHp:6,dead:null,next:0,attack:null
    }));
    cancelCrossingInput(); down.clear();
    if (soundAllowed('horseEruption',.2)) playCombat('stoneCrash',.77,0,'ogreFall',.84);
    shake(10,.62);
    events.push({horseEruption:true,d:metres(T),t:T.t});
  }

  function startFlight(T) {
    const L=T.horseLevel,C=T.crossing,F=L.finale;
    L.phase='flight';
    F.at=T.t;
    F.crystals=waterCrystals.map(([x,d,h],index)=>({kind:'water',index,x,d:shifted(T,d),h,
      hp:waterCrystalHealth,maxHp:waterCrystalHealth,hitAt:null}));
    C.d=shifted(T,escape.pickup)/DZ;
    T.px=0;
    C.lift=0;
    L.notice='Cinco impactos por diamante';
    L.noticeUntil=T.t+3.3;
    events.push({horseEagleFlight:true,t:T.t});
  }

  function advanceFinale(T,dt,action,shot) {
    const L=T.horseLevel,C=T.crossing,F=L.finale,d=metres(T);
    const age=T.t-F.at;
    if (L.phase==='eruption') {
      F.front=lerp(shifted(T,volcanoSite.spill)-2,d-8.5,smoothstep(age,3.12,5.45));
      if (age>=volcanoSite.escapeAt) {
        L.phase='escape';C.safeD=C.d;C.safeLx=T.px;
        L.notice='¡Salta! La lava viene detrás';
        L.noticeUntil=T.t+3.4;
      }
    } else if (L.phase==='escape') {
      const {side,forward}=controls(),oldX=playerX(T);
      const next=Math.min(shifted(T,escape.pickup),d+dt*(7.96+Math.max(0,forward)*1.22));
      const x=clamp(oldX-side*dt*5.1,-5.4,5.4);
      C.d=next/DZ; T.px=x/BWW;
      advanceHorse(T,dt,action,d,oldX,next,x,obstacles.length,allLogs.length);
      F.front=Math.max(d-15,Math.min(d+.25,F.front+dt*8.05));
      if (next-F.front<1.02 && C.lift<.55) hurt(T,'La lava alcanzó al caballo');
      if (d>shifted(T,244) && d-C.safeD*DZ>28 && !C.death) {C.safeD=C.d;C.safeLx=clamp(T.px,-.38,.38);}
      if (!C.death) advanceSaplings(T,dt);
      if (!C.death && next>=shifted(T,escape.pickup)) {
        L.phase='pickup'; F.at=T.t; F.mountX=playerX(T);
        L.run.jumpTime=null;
        L.run.jumpQueuedUntil=-Infinity;
        C.lift=0;
        L.treeRocks.length=L.danger.length=L.bolts.length=0;
        cancelCrossingInput(); down.clear();
        sfx('eagleCry');
        events.push({horseEagleRescue:true,t:T.t});
      }
    } else if (L.phase==='pickup') {
      F.front=Math.min(shifted(T,escape.pickup)-2,F.front+dt*3.2);
      if (age>=pickupTime) startFlight(T);
    } else if (L.phase==='flight') {
      const crystal=F.crystals[F.quenched],{side,forward}=controls();
      const next=Math.max(crystal?crystal.d+5.9:shifted(T,escape.land),d-dt*(7.25+Math.max(0,forward)*1.3));
      C.d=next/DZ;
      T.px=clamp(playerX(T)-side*dt*4.5,-5.25,5.25)/BWW;
      if (shot && !C.aim && T.t-C.shotAt>=route.shotTime) fire(T,shot);
      advanceBolts(T,dt);
      if (!crystal && next<=shifted(T,escape.land)) {
        L.phase='landing';F.at=T.t;F.mountX=playerX(T);L.bolts.length=0;
        cancelCrossingInput(); down.clear();
      }
    } else if (L.phase==='landing') {
      if (age>=2.65) {
        L.phase='finalFight';
        T.px=0; C.safeD=C.d=shifted(T,escape.land)/DZ;C.safeLx=0;C.yaw=0;C.lift=0;
        L.saplings=[-2.9,2.9].map((offset,index)=>({
          kind:'sapling',index,offset,d:shifted(T,253+index*3.1),hp:14,maxHp:14,dead:null,
          next:T.t+1.30+index*.62,nextArrows:T.t+3.35+index*1.45,attack:null
        }));
        L.graceUntil=T.t+.9;
        events.push({horseFinalSaplings:2,t:T.t});
      }
    } else if (L.phase==='finalFight') {
      const {side,forward}=controls();
      advanceOnFoot(T,dt,action,side,forward,shifted(T,escape.land),shifted(T,escape.finalStop));
      advanceSaplings(T,dt);
      if (!C.death) advanceFinalTreeArrows(T);
      if (!C.death && shot && !C.aim && T.t-C.shotAt>=route.shotTime) fire(T,shot);
      if (!C.death) advanceBolts(T,dt);
      if (!C.death && L.saplings.every(tree=>tree.dead!==null)) {
        L.phase='finish';
        L.bolts.length=L.treeRocks.length=L.skyArrows.length=0;
        cancelCrossingInput(); down.clear();
        win();
      }
    } else return false;
    return true;
  }

  function update(T, dt, action, shot) {
    const L = T.horseLevel, C = T.crossing;
    if (!L.available) return;
    C.zoom = lerp(C.zoom, crossingZoomGoal, 1 - Math.exp(-dt * 8));
    if (C.death) {
      const age=T.t-C.death.at;
      const fellFromHorse=mounted(L);
      if (fellFromHorse && age>=mountedFall.hoofImpact && age-dt<mountedFall.hoofImpact) {
        if (soundAllowed('horseKnees',.24)) playCombat('stoneCrash',.34,0,'ogreFall',.94);
        shake(2.4,.26);
      }
      if (age >= (fellFromHorse ? mountedFall.respawn : 1.25)) {
        respawnCrossing(T);
        L.graceUntil = T.t + 1.30;
        L.bolts.length = L.danger.length = L.treeRocks.length = L.skyArrows.length = 0;
        for (const e of L.saplings) {
          e.attack=null; e.next=T.t+1.8;
          if (L.phase==='finalFight') e.nextArrows=T.t+3.3+e.index*1.4;
        }
        if (L.phase==='escape') {
          L.finale.front=metres(T)-10;
          for (let i=obstacles.length;i<allLogs.length;i++)
            if (logDepth(T,allLogs[i])>=metres(T)) L.passed.delete(i);
        }
        L.run.jumpTime = null;
        L.run.jumpQueuedUntil = -Infinity;
        for (const e of [...L.guards, ...L.birds]) { e.attack = null; e.next = T.t + 1.7 + e.index * 0.75; }
        L.nextRock = T.t + 1.8;
        for (const [i, log] of allLogs.entries()) if (logDepth(T,log) >= metres(T)-.02) L.passed.delete(i);
      }
      return;
    }
    if (L.phase==='bridge' && !L.cut && L.unlocked===L.gems.length) beginRescue(T);
    if (L.cut) {
      const age = T.t - L.cut.at;
      if (age >= collapseAt) collapse(T);
      if (age >= horseRunsAt && age-dt < horseRunsAt) horseNeigh(1.16,1.08);
      if (age >= resumeRideAt) skip(T);
      return;
    }
    if (advanceFinale(T,dt,action,shot)) return;
    const oldD = metres(T), oldX = playerX(T), { side, forward } = controls();
    if (!mounted(L)) {
      const edge = guardsDefeated(L) ? route.cage - 3.35 : 17.6;
      advanceOnFoot(T,dt,action,side,forward,0,edge);
      advanceGuards(T, dt);
    } else {
      const pace = L.phase === 'meteors' ? route.rush + Math.max(0, forward)*1.34 : route.pace + Math.max(0, forward)*1.16;
      const end=route.finish+exitShift(T);
      const newD=Math.min(end,oldD+pace*dt);
      const width = laneLimit(newD);
      const offset = clamp(oldX - courseX(T,oldD) + side * dt * 4.9, -width, width);
      C.d = newD / DZ;
      T.px = (courseX(T,newD) + offset) / BWW;
      const jumpPhase=advanceHorse(T,dt,action,oldD,oldX,newD,offset,0,obstacles.length);
      if (!C.death) advanceForestCells(T,oldD,newD,offset,jumpPhase);
      if (L.phase === 'forest' && newD >= route.eagleAt) beginEagles(T);
      if (alive(L.birds).length) advanceBirds(T, dt);
      if (L.phase === 'eagles' && newD >= route.meteorsAt && obstacles.every((_,i)=>L.passed.has(i)) && !C.death) {
        L.phase = 'meteors'; L.nextRock = T.t + forestMeteor.firstDelay;
        C.safeD = C.d; C.safeLx = courseX(T,newD) / BWW;
        L.notice = '¡Galopa! Evita las marcas de las rocas';
        L.noticeUntil = T.t + 3.8;
        events.push({ horseMeteorRun: true, t: T.t });
      }
      if (L.phase === 'meteors') {
        advanceMeteors(T);
        if (!C.death && forestCellAt(newD)>forestCellAt(oldD) && newD<route.ascentStart+exitShift(T)) {
          C.safeD=C.d;
          C.safeLx=courseX(T,newD)/BWW;
        }
      }
      if (L.phase === 'meteors' && newD>=route.ascentStart+exitShift(T) && !L.birds.some(bird => bird.dead === null)) {
        L.phase = 'return';
        C.safeD = C.d; C.safeLx = courseX(T,newD) / BWW;
        events.push({ horseReturnAscent: true, t: T.t });
      }
      if (L.phase==='return' && oldD<shifted(T,route.returnAt) && newD>=shifted(T,route.returnAt))
        events.push({horseBridgeRejoined:true,d:newD,t:T.t});
      if (newD>=end && !C.death && alive(L.birds).length === 0) {
        startEruption(T);
      }
    }
    if (mounted(L) && !inScene(L) && !C.death) {
      updateForestSaplings(T);
      advanceSaplings(T,dt);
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
  function forestSurface(offsets,surface,start,end) {
    const positions=[], uv=[], faces=[], width=offsets.length;
    for (let d=start;d<=end;d++) {
      const center=pathCenter(d),height=pathFloor(d),row=(d-start)*width;
      for (const [i,offset] of offsets.entries()) {
        const x=Math.max(BR_WIDTH*.5+.012,center+offset);
        const y=surface?height+.018:height-.085+
          smoothstep(Math.abs(offset),4,23)*(Math.sin(d*4*Math.PI/forestLength+i*1.6)*1.8+.44*offset);
        positions.push(x,y,-d);
        uv.push((x-center+route.width*.5)/2.65,d*8/forestLength);
        if (row && i) {
          const n=row+i;
          faces.push(n-width-1,n-width,n-1,n-1,n-width,n);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
  }
  function makeForestRoad(parent,start,end,ground,trail) {
    return [
      stageMesh(parent,forestSurface([-28,-16,-8,-4.2,0,4.2,9,17,28,44],false,start,end),ground,0,0,0),
      stageMesh(parent,forestSurface([-4.2,0,4.2],true,start,end),trail,0,0,0),
    ];
  }

  function pathLamp(parts, group, x, y, d) {
    add(parts,G.box,'#4a3424',0,x,y+.72,-d,.16,1.42,.16);
    add(parts,G.box,'#ffe08a',2,x,y+1.48,-d,.28,.33,.27);
    add(parts,G.cone,'#3a2a20',0,x,y+1.80,-d,.30,.31,.30);
    const glow=volcanicSprite(group,glowTex,0xffc060,.63);
    glow.position.set(x,y+1.49,-d);
    glow.scale.set(2.45,2.43,1);
  }
  function makeBridgePaving() {
    const paving=stoneTex.clone();
    paving.wrapT=THREE.RepeatWrapping;
    paving.needsUpdate=true;
    return finishMattePaving(new THREE.MeshStandardMaterial({map:paving,color:0xc5bdc8}));
  }
  function bridgeRails(parts,parent,side,start,end) {
    const x=side*(BR_WIDTH*.5-.27);
    if (end<=start) return;
    add(parts,G.box,'#b08a62',0,x,.35,-(start+end)*.5,.60,.70,end-start);
    for (let d=start+.75;d<end-.4;d+=2.4) add(parts,G.box,'#c49a6c',0,x,.95,-d,.62,.5,1.30);
    for (let d=start+5;d<end-.9;d+=11) pathLamp(parts,parent,x,.86,d);
  }
  function bridgeEdges(parts,parent,spans) {
    if (dawnBridgeEdge) {
      dawnBridgeEdge.addSpans(parent,spans.map(([side,start,end])=>[side*(BR_WIDTH*.5-.27),-end,-start]));
    } else for (const [side,start,end] of spans) bridgeRails(parts,parent,side,start,end);
  }
  function bridgePier(parts,d) {
    add(parts,G.box,'#756168',0,0,-6.2,-d,BR_WIDTH-1.28,11.3,2.64);
    add(parts,G.box,'#96807b',0,0,-1.25,-d,BR_WIDTH+.14,.51,2.86);
  }
  function bridgeSpan(parent,start,end,stone,exit=false) {
    const d=(start+end)*.5;
    stageMesh(parent,bridgeDeckGeometry(0,-d,BR_WIDTH,end-start,1.22,false),stone,0,-.61,-d);
    const rails=M();
    bridgeEdges(rails,parent,exit?[
      [-1,start,end],[1,start,route.returnAt-14],[1,route.returnAt+2,end],
    ]:[[-1,start,end],[1,start,end]]);
    for (let position=start+8;position<end-2;position+=17.8) {
      if (!exit || position<route.returnAt-23 || position>route.returnAt+2) bridgePier(rails,position);
    }
    parent.add(new THREE.Mesh(build(rails),MAT));
  }

  function fracturedSlab(parent,outline,pivot,stone,core) {
    const points=outline.map(([x,d])=>new THREE.Vector2(x,d));
    const triangles=THREE.ShapeUtils.triangulateShape(points,[]);
    const positions=[],uv=[],colors=[];
    const geometry=new THREE.BufferGeometry();
    function vertex(index,lower) {
      const [x,d,depth]=outline[index];
      positions.push(x-pivot.x,lower?-depth:0,pivot.d-d);
      uv.push((x+BWW)/BR_WIDTH,(BR_NEAR+d)/BR_LEN);
      colors.push(1,1,1);
    }
    for (const [a,b,c] of triangles) {
      const [pa,pb,pc]=[points[a],points[b],points[c]];
      const order=(pb.x-pa.x)*(pc.y-pa.y)-(pb.y-pa.y)*(pc.x-pa.x)>0?[a,b,c]:[a,c,b];
      for (const index of order) vertex(index,false);
    }
    geometry.addGroup(0,positions.length/3,0);
    const start=positions.length/3;
    for (const [a,b,c] of triangles) { vertex(c,true);vertex(b,true);vertex(a,true); }
    for (let i=0;i<outline.length;i++) {
      const j=(i+1)%outline.length;
      const [xa,da,ha]=outline[i],[xb,db,hb]=outline[j];
      const before=positions.length/3;
      vertex(i,false);vertex(j,true);vertex(j,false);
      vertex(i,false);vertex(i,true);vertex(j,true);
      const width=Math.hypot(xb-xa,db-da)*.77;
      const x=(Math.sin(i*9.3+da*.81)+1)*.58;
      uv.splice(before*2,12,x,0,x+width,hb*.77,x+width,0,x,0,x,ha*.77,x+width,hb*.77);
      const tone=.67+.31*(.5+.5*Math.sin(da*2.27+i*9.65));
      for (let v=before*3;v<colors.length;v++) colors[v]=tone;
    }
    geometry.addGroup(start,positions.length/3-start,1);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return stageMesh(parent,geometry,[stone,core],pivot.x,0,-pivot.d);
  }

  function makeBridgeStage(field,stone) {
    const edge=BR_WIDTH*.5;
    const x=[-1,-.87,-.72,-.61,-.49,-.36,-.22,-.12,-.03,.09,.22,.35,.47,.60,.74,.87,1].map(v=>v*edge);
    const near=[-.28,.91,.42,1.54,-.10,-.93,-1.59,-.53,-2.12,-.75,1.48,.68,1.76,1.21,.24,1.03,-.18];
    const far=[.34,-1.01,-.44,-1.73,-.59,.85,2.08,.94,2.65,.76,-1.24,-.45,-1.87,-.98,-.11,-.83,.80];
    const random=seededForestRandom(26391);
    const coreTexture=canvasTex(128,128,(g,w,h)=>{
      g.fillStyle='#5a4e4b';g.fillRect(0,0,w,h);
      for (let i=0;i<310;i++) {
        const x=random()*w,y=random()*h,r=1.3+random()*9;
        g.fillStyle=['#9078756e','#302a2a89','#a8978a52','#726365a0'][i%4];
        g.beginPath();g.moveTo(x-r,y-r*.29);g.lineTo(x+r*.65,y-r*.52);
        g.lineTo(x+r,y+r*.25);g.lineTo(x-r*.30,y+r*.68);g.closePath();g.fill();
      }
    });
    coreTexture.wrapS=coreTexture.wrapT=THREE.RepeatWrapping;
    const core=new THREE.MeshStandardMaterial({map:coreTexture,vertexColors:true,roughness:.94,side:THREE.DoubleSide});
    const cuts=[near,far].map((line,j)=>line.map((d,i)=>[x[i],(j?route.gapEnd:route.gapStart)+d,
      .7+random()*.75+(i%4===2?.33:0)]));
    const [lipA,lipB]=cuts;
    const front=fracturedSlab(field,[[-edge,-14,1.22],[edge,-14,1.22],...lipA.slice().reverse()],
      {x:0,d:0},stone,core);
    const farEnd=forestStart;
    const back=fracturedSlab(field,[...lipB,[edge,farEnd,1.22],[-edge,farEnd,1.22]],{x:0,d:0},stone,core);
    front.name='Fractura irregular · entrada';
    back.name='Fractura irregular · salida';
    const rails=M();
    bridgeEdges(rails,field,[[-1,-14,lipA[0][1]-.17],[1,-14,30.3],
      [-1,lipB[0][1]+.34,farEnd],[1,lipB.at(-1)[1]+.34,farEnd]]);
    for (const d of [1,17,31,57,74,92,110,130]) bridgePier(rails,d);
    field.add(new THREE.Mesh(build(rails),MAT));

    const crumbling=[],nodes=[lipA];
    for (let row=1;row<4;row++) {
      const t=row/4;
      nodes.push(lipA.map(([startX,startD],i)=>[
        startX+(i===0||i===x.length-1?0:(random()-.5)*.66),
        lerp(startD,lipB[i][1],t)+(random()-.5)*1.1,.74+random()*.84
      ]));
    }
    nodes.push(lipB);
    for (let row=0;row<4;row++) for (let i=0;i<x.length-1;i+=2) {
      const top=nodes[row],bottom=nodes[row+1];
      const outline=[top[i],top[i+1],top[i+2],bottom[i+2],bottom[i+1],bottom[i]];
      const pieces=(i/2+row)%4===1?[outline.slice(0,4),[outline[0],...outline.slice(3)]]:[outline];
      for (const shape of pieces) {
        const pivot={x:shape.reduce((sum,e)=>sum+e[0],0)/shape.length,
          d:shape.reduce((sum,e)=>sum+e[1],0)/shape.length};
        const mesh=fracturedSlab(field,shape,pivot,stone,core);
        mesh.name='Fragmento del derrumbe';
        if (i===0 || i+2===x.length-1) {
          const anchor=i===0?top[i]:top[i+2],to=i===0?bottom[i]:bottom[i+2];
          const rail=M(),side=i===0?-1:1;
          const length=to[1]-anchor[1];
          add(rail,G.box,'#b08a62',0,side*(edge-.26)-pivot.x,.34,pivot.d-(anchor[1]+to[1])*.5,.57,.69,length);
          add(rail,G.box,'#c49a6c',0,side*(edge-.26)-pivot.x,.90,pivot.d-(anchor[1]+to[1])*.5,.61,.48,length*.56);
          mesh.add(new THREE.Mesh(build(rail),MAT));
        }
        const push=Math.sign(pivot.d-route.breakAt)*(.20+random()*.86);
        crumbling.push({mesh,...pivot,delay:.045*Math.abs(pivot.d-route.breakAt)+random()*.10,
          drift: pivot.x*.45+(random()-.5)*1.2,push,spin:(random()-.5)*3.2});
      }
    }
    const rubble=new THREE.Group();
    rubble.name='Piedras y bordes desprendidos';
    rubble.visible=false;
    field.add(rubble);
    const stones=M(),blocks=new THREE.IcosahedronGeometry(1,0);
    for (const [i,line] of cuts.entries()) for (const [x,d,depth] of line.slice(1,-1)) {
      const direction=i?-1:1;
      add(stones,blocks,i?'#766662':'#897776',0,x,-depth-.20,-d-direction*.19,
        .26+random()*.75,.32+random()*.61,.26+random()*.86,random(),random(),random());
      if (random()>.32) add(stones,blocks,'#594a47',0,x,-depth*.42,-d-direction*.69,.32,
        .20+random()*.27,.40+random()*.60,random(),random(),random());
    }
    rubble.add(new THREE.Mesh(build(stones),MAT));
    return {crumbling,rubble,breakNear:Math.max(...lipA.map(e=>e[1])),breakFar:Math.min(...lipB.map(e=>e[1]))};
  }

  function seededForestRandom(seed) {
    return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  function makeForestScenery(parent,start,end,terrain,loop=false) {
    const lamps=loop?[[150,1],[163,-1],[177,1]]:[[32,1],[37,1],[43,1],[50,-1],[58,1],[72,-1],
      [87,1],[103,-1],[122,1],[145,1],[158,-1],[171,1],[184,1],[190,1],[201,-1],[208,1]];
    const groundRay=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
    for (const surface of terrain) surface.updateWorldMatrix(true,false);
    const placements=lamps.filter(([d])=>d>=start&&d<end).map(([d,side])=>{
      const x=Math.max(BR_WIDTH*.5+.49,pathCenter(d)+side*3.70);
      groundRay.ray.origin.set(x,2,-d);
      const floor=groundRay.intersectObjects(terrain,false)[0]?.point.y??pathFloor(d);
      return [x,floor-.018,-d];
    });
    if (dawnBridgeEdge) dawnBridgeEdge.addLanterns(parent,placements);
    else {
      const parts=M();
      for (const [x,y,z] of placements) pathLamp(parts,parent,x,y,-z);
      parent.add(new THREE.Mesh(build(parts),MAT));
    }
    const random=seededForestRandom(5197+start);
    const prefix=levelThreeSceneArt?'treeMobile':'tree';
    const trees=Object.fromEntries([0,1,2].map(i=>[prefix+i,[]]));
    for (const side of [-1,1]) for (let base=Math.max(start+1,35);base<end-.7;base+=2.19) {
      const d=base+(random()-.5)*1.4,offset=5.55+random()*13;
      const x=pathCenter(d)+side*offset,size=.66+random()*.83;
      if (x<BR_WIDTH*.5+1.6) continue;
      const floor=pathFloor(d)+side*.37*Math.max(0,offset-6)-.56;
      trees[prefix+Math.floor(random()*3)].push([x,floor,-d,random()*Math.PI*2,size,size,size]);
    }
    addForestPropInstances(parent,trees);
  }

  function cloneHorseSapling(field) {
    const source=forestSaplingActors[0];
    if (!source) return null;
    const group=source.group.clone(true), model=group.children[0].children[0];
    const mesh=group.getObjectByName(source.mesh.name);
    mesh.bind(new THREE.Skeleton(source.mesh.skeleton.bones.map(b=>model.getObjectByName(b.name)),
      source.mesh.skeleton.boneInverses),source.mesh.bindMatrix);
    mesh.material=source.mesh.material.clone();
    mesh.frustumCulled=false;
    group.name='Árbol lanzarrocas';
    group.visible=false;
    field.add(group);
    const mixer=new THREE.AnimationMixer(model);
    const actions=Object.fromEntries(['walk','throw','death'].map(name=>[name,mixer.clipAction(source.actions[name].getClip())]));
    return {group,mesh,mixer,actions,young:true,barkLight:source.barkLight};
  }

  function animatedFlames(field, count, tint) {
    return Array.from({length:count},()=>{
      const flame=volcanicSprite(field,rockFlameAtlas?.clone()??crossingFlameTex,tint,.82,false);
      flame.center.set(.5,.22);
      flame.visible=false;
      return flame;
    });
  }

  function flameFrame(flame,time,offset) {
    if (rockFlameAtlas) {
      const {cols,rows}=fireSupplyScene;
      const frame=Math.floor(time*20+offset)%(cols*rows);
      flame.material.map.offset.set((frame%cols)/cols,Math.floor(frame/cols)/rows);
    }
  }
  function heatRock(rock) {
    rock.traverse(mesh=>{
      if (!mesh.isMesh) return;
      function hotSurface(source) {
        const material=source.clone();
        material.onBeforeCompile=shader=>{
          shader.vertexShader=shader.vertexShader
            .replace('#include <common>','#include <common>\nvarying vec3 rockSurface;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\nrockSurface=position;');
          shader.fragmentShader=shader.fragmentShader
            .replace('#include <common>','#include <common>\nvarying vec3 rockSurface;')
            .replace('#include <emissivemap_fragment>',`
              #include <emissivemap_fragment>
              vec3 hot=rockSurface*9.0;
              float seam=abs(sin(hot.x+sin(hot.y*1.23)+hot.z*.32) *
                sin(hot.y*1.18+sin(hot.z*1.47)+hot.x*.48) *
                sin(hot.z*1.14+sin(hot.x*1.52)+hot.y*.46));
              float vein=1.-smoothstep(.014,.055,seam);
              float heat=1.-smoothstep(.045,.30,seam);
              totalEmissiveRadiance+=vec3(1.9,.32,.025)*vein*.47+vec3(.37,.046,.004)*heat;
            `);
        };
        return material;
      }
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(hotSurface):hotSurface(mesh.material);
    });
  }
  function makeBridgeAsh(field) {
    const random=seededForestRandom(14098);
    const seeds=Array.from({length:82},(_,i)=>({
      x:(random()-.5)*9,d:(random()-.5)*7,side:i%2?-1:1,angle:random()*Math.PI*2,
      lift:.65+random()*2.3,drift:.38+random()*1.24,age:2+random()*5,delay:random()*.7,
      size:.022+random()*.075,ember:i%10===0,
    }));
    const flakes=volcanicInstances(field,new THREE.IcosahedronGeometry(1,0),seeds.length);
    flakes.name='Ceniza del derrumbe';
    return {flakes,seeds};
  }
  function renderBridgeAsh(T) {
    const {flakes,seeds}=art.ash,at=T.horseLevel.collapseTime;
    let count=0;
    if (at!==null) for (const seed of seeds) {
      const age=T.t-at-seed.delay;
      if (age<0 || age>seed.age) continue;
      const life=age/seed.age;
      const radius=age*seed.drift*(1-.32*life);
      point.set(seed.x+Math.cos(seed.angle)*radius+.28*age,
        .20+seed.lift*Math.sin(Math.PI*life)+.10*Math.sin(age*3+seed.angle),
        -route.breakAt+seed.d+Math.sin(seed.angle)*radius);
      const size=seed.size*(.80+.16*Math.sin(age*9+seed.angle))*(1-smoothstep(life,.62,1));
      const color=seed.ember&&life<.33?0xed8545:seed.side>0?0x938782:0x615854;
      volcanicInstanceAt(flakes,count++,point,size,size*.48,size*.77,color);
    }
    finishVolcanicInstances(flakes,count);
  }

  function makeFinaleArt(field,asset) {
    const volcano=asset.getObjectByName('Volcano');
    volcano.position.set(volcanoSite.x,-4,-volcanoSite.d);
    volcano.scale.set(15,volcanoSite.height+4,18);
    field.add(volcano);
    const fire=animatedFlames(field,9,0xffd09c);
    const trail=animatedFlames(field,9,0xffd6ae);
    const rockFlames=animatedFlames(field,23,0xffbb7a);
    for (const flame of rockFlames) flame.name='Llama alrededor de la roca';
    const rockFlameNormal=new THREE.Vector3();
    const plume=Array.from({length:11},()=>volcanicSprite(field,glowTex,0x59343b,.39,false));
    const lavaClock={value:0},front={value:0};
    const flowGeometry=new THREE.PlaneGeometry(1,1,8,8).rotateX(-Math.PI/2);
    const lava=waterCrystals.map(([,depth],i)=>{
      const min=i===waterCrystals.length-1?volcanoSite.spill-8:(depth+waterCrystals[i+1][1])*.5;
      const max=i===0?escape.pickup+1:(depth+waterCrystals[i-1][1])*.5;
      const material=new THREE.ShaderMaterial({
        uniforms:{clock:lavaClock,front,quench:{value:0},cascade:{value:-1},bridgeHalf:{value:BR_WIDTH*.5}},
        transparent:true,depthWrite:false,toneMapped:false,
        vertexShader:`
          uniform float clock;
          varying vec3 pos;
          varying float along;
          void main(){
            along=uv.y;
            pos=(modelMatrix*vec4(position,1.)).xyz;
            pos.y+=.10*sin(pos.z*1.38+pos.x*2.0+clock*2.9)*sin(pos.z*.51-clock);
            gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
          }`,
        fragmentShader:`
          uniform float clock,front,quench,cascade,bridgeHalf;
          varying vec3 pos;
          varying float along;
          float noise(vec2 p) {
            vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
            vec4 h=fract(sin(vec4(dot(i,vec2(111.,87.)),dot(i+vec2(1,0),vec2(111.,87.)),
              dot(i+vec2(0,1),vec2(111.,87.)),dot(i+1.,vec2(111.,87.))))*41758.5);
            return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
          }
          void main(){
            float turbulence=noise(vec2(pos.x*.69,pos.z*.38+clock*1.0));
            float shape=cascade<0.?front+pos.z+1.2*turbulence:
              (cascade-along)*12.+.30*turbulence;
            if(shape<0.) discard;
            vec2 p=vec2(pos.x*1.22,pos.z*.72+clock*1.65);
            float motion=noise(p+vec2(turbulence*4.1,turbulence*1.5));
            float filament=1.-smoothstep(.011,.067,abs(motion-.43));
            float spark=pow(noise(p*2.71+vec2(clock*.13,-clock*.3)),5.);
            vec3 base=mix(vec3(.056,.012,.009),vec3(.54,.073,.015),smoothstep(.17,.81,motion));
            vec3 hot=mix(base,vec3(.99,.36,.065),filament*.85+spark*.18);
            float edge=cascade<0.?smoothstep(bridgeHalf*.70,bridgeHalf,abs(pos.x)):0.;
            hot=mix(hot,hot*vec3(.63,.57,.69)+vec3(.045,.024,.019),edge*.72);
            hot=mix(hot,vec3(.12,.13,.15)+motion*.044,quench);
            float alpha=smoothstep(0.,.8,shape)*mix(.97,.74,quench);
            gl_FragColor=vec4(hot,alpha);
            #include <colorspace_fragment>
          }`,
      });
      const strip=stageMesh(field,flowGeometry,material,0,.16,-(min+max)*.5,BR_WIDTH+.14,1,max-min+.06);
      strip.name='Lava sobre el puente';
      strip.userData.start=min;
      strip.userData.depth=(min+max)*.5;
      return strip;
    });
    const { x:peakX,d:peakD,height:peakHeight,spill }=volcanoSite;
    const slopePoints=[[peakX+2,peakHeight,-peakD+1],[peakX+5,peakHeight-1.1,-peakD+4],
      [peakX+7,peakHeight-5.9,-peakD+7],[peakX+10,peakHeight-12,-peakD+12],
      [peakX+10,9,-peakD+18],[peakX+10,4.9,-peakD+25],[peakX+11,2.0,-spill-6],
      [-7,.55,-spill-2],[0,.16,-spill]];
    const slopeCurve=new THREE.CatmullRomCurve3(slopePoints.map(p=>new THREE.Vector3(...p)));
    const slopeVertices=[],slopeTriangles=[],slopeUV=[];
    for (let i=0;i<=43;i++) {
      const p=i/43,center=slopeCurve.getPoint(p),along=slopeCurve.getTangent(p);
      const sideways=new THREE.Vector3(-along.z,0,along.x).normalize();
      for (const side of [-1,1]) {
        slopeUV.push((side+1)*.5,p);
        slopeVertices.push(...center.clone()
          .addScaledVector(sideways,side*(.65+2.4*p+.22*Math.sin(i*.53))).toArray());
      }
      if (i) slopeTriangles.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1);
    }
    const slope=new THREE.BufferGeometry();
    slope.setAttribute('position',new THREE.Float32BufferAttribute(slopeVertices,3));slope.setIndex(slopeTriangles);
    slope.setAttribute('uv',new THREE.Float32BufferAttribute(slopeUV,2));
    const slopeMaterial=lava.at(-1).material.clone();
    slopeMaterial.side=THREE.DoubleSide;
    slopeMaterial.uniforms.clock=lavaClock;
    slopeMaterial.uniforms.front=front;
    const lavaSlope=stageMesh(field,slope,slopeMaterial,0,0,0);
    lavaSlope.name='Cascada de lava';
    const quartz=new THREE.MeshPhysicalMaterial({color:0x47c6f6,emissive:0x156692,emissiveIntensity:.95,
      metalness:.25,roughness:.20,clearcoat:.75,ior:1.45});
    const gems=waterCrystals.map((_,i)=>{
      const group=new THREE.Group();
      group.name=`Diamante de agua ${i+1}`; field.add(group);
      const gem=stageMesh(group,new THREE.OctahedronGeometry(1.37,0),quartz,0,0,0,1,1.68,.88);
      const inner=stageMesh(group,new THREE.OctahedronGeometry(1.37,0),
        new THREE.MeshBasicMaterial({color:0x91eefe,wireframe:true,transparent:true,opacity:.48}),0,0,0,1.014,1.70,.90);
      const halo=volcanicSprite(group,glowTex,0x51d2ff,.58);
      halo.scale.set(5.9,7.4,1);
      const ring=stageMesh(group,new THREE.TorusGeometry(1.55,.045,7,40),
        new THREE.MeshBasicMaterial({color:0x9ce8ff,transparent:true,opacity:.72}),0,0,0);
      ring.rotation.set(1.16,0,.35);
      return {group,gem,inner,ring};
    });
    const water=waterCrystals.map(()=>{
      const sheet=asset.getObjectByName('WaterCascade').clone();
      sheet.material=new THREE.ShaderMaterial({
        uniforms:{clock:{value:0},life:{value:0}},
        side:THREE.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,
        vertexShader:`
          uniform float clock;
          varying vec2 w;
          void main(){
            w=uv;
            vec3 p=position;
            p.x+=.16*sin(clock*15.+w.y*9.)*w.y;
            p.z+=.13*cos(clock*18.+w.y*12.)*w.y;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          }`,
        fragmentShader:`
          uniform float clock,life;
          varying vec2 w;
          void main(){
            float stripe=sin(w.x*23.+6.*sin(w.y*8.-clock*5.)+w.y*13.);
            float bubbles=sin(w.x*107.+w.y*71.-clock*32.)*sin(w.y*91.-clock*21.);
            float mirror=smoothstep(.46,1.,stripe)+.21*smoothstep(.67,1.,bubbles);
            float edge=smoothstep(0.,.17,w.x)*(1.-smoothstep(.82,1.,w.x));
            vec3 mixColor=mix(vec3(.034,.26,.45),vec3(.67,.91,1.),clamp(mirror,0.,1.));
            gl_FragColor=vec4(mixColor,life*edge*(.36+.40*mirror));
            #include <colorspace_fragment>
          }`
      });
      sheet.name='Cortina de agua'; field.add(sheet);
      const spray=Array.from({length:5},()=>volcanicSprite(field,glowTex,0xdaebf4,.40,false));
      const pool=stageMesh(field,new THREE.PlaneGeometry(1,1).rotateX(-Math.PI*.5),
        new THREE.MeshBasicMaterial({map:rippleTexture,color:0x98dfff,transparent:true,depthWrite:false}),0,.16,0);
      return {sheet,spray,pool};
    });
    const sprayModel=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
      new THREE.MeshBasicMaterial({color:0xb6efff,transparent:true,opacity:.73,depthWrite:false}),245);
    sprayModel.frustumCulled=false;
    sprayModel.count=0;field.add(sprayModel);
    const rockProjectiles=Array.from({length:6},()=>{
      const model=burningRockModels[0];
      const mesh=stageMesh(field,model.geometry,model.material,0,0,0);
      const halo=volcanicSprite(field,glowTex,0xff6824,.54);
      const flames=animatedFlames(field,2,0xffda92);
      return {mesh,halo,flames};
    });
    const skyArrows=animatedFlames(field,8,0xffc47d).map(flame=>{
      const mesh=stageMesh(field,arrowMesh.geometry,arrowMesh.material,0,0,0,1.2,1.2,1.2);
      mesh.name='Flecha de fuego del árbol';
      mesh.visible=false;
      return {mesh,flame};
    });
    const light=new THREE.PointLight(0xff591d,0,43,1.6);
    field.add(light);
    return {volcano,fire,trail,rockFlames,rockFlameNormal,plume,lava,lavaSlope,lavaClock,front,gems,water,sprayModel,rockProjectiles,skyArrows,light};
  }

  function renderFinaleArt(T) {
    const L=T.horseLevel,F=L.finale,A=art.finale,d=metres(T),t=T.t;
    const shift=L.forestShift??0, courseDepth=d-shift;
    const lava=!['bridge','forest','eagles','meteors','return'].includes(L.phase);
    A.volcano.position.z=-volcanoSite.d-shift;
    A.volcano.visible=courseDepth>201 && (lava || L.phase==='return');
    A.lavaClock.value=t;
    A.front.value=F.front;
    A.lavaSlope.position.z=-shift;
    const eruptionAge=L.phase==='eruption'?t-F.at:Infinity;
    A.lavaSlope.visible=lava && courseDepth>197 && F.quenched<waterCrystals.length && eruptionAge>.8;
    A.lavaSlope.material.uniforms.cascade.value=lerp(-.02,1.12,smoothstep(eruptionAge,.8,3.22));
    A.lavaSlope.material.uniforms.quench.value=F.quenched/waterCrystals.length;
    for (const [i,patch] of A.lava.entries()) {
      patch.position.z=-patch.userData.depth-shift;
      patch.visible=lava && eruptionAge>=3.12 && courseDepth>173 &&
        (F.quenched>i || F.front>patch.userData.start+shift);
      const cooled=F.water[i];
      patch.material.uniforms.quench.value=cooled?smoothstep(t-cooled.hitAt,.3,2.0):0;
    }
    const blast=L.phase==='eruption'?smoothstep(t-F.at,.25,1.15):lava?.69:.06;
    const craterY=volcanoSite.height-1;
    for (const [i,fire] of A.fire.entries()) {
      fire.visible=A.volcano.visible && lava;
      const p=(t*.45+i*.143)%1, angle=i*2.399;
      flameFrame(fire,t,i*11);
      fire.position.set(A.volcano.position.x+3+Math.cos(angle)*p*12,craterY+p*(8+blast*19),A.volcano.position.z+Math.sin(angle)*p*8);
      const size=3+p*5+blast*1.3;
      fire.scale.set(size,size*1.65,1);
      fire.material.opacity=blast*(1-p)*.98;
    }
    for (const [i,puff] of A.plume.entries()) {
      puff.visible=A.volcano.visible;
      const p=(t*.19+i*.128)%1;
      puff.position.set(A.volcano.position.x+3+p*16+Math.sin(i*5)*4,craterY+p*27,A.volcano.position.z+Math.sin(t*.7+i)*5);
      puff.scale.set(7+p*21,5+p*11,1);
      puff.material.opacity=(.20+.44*blast)*Math.sin(p*Math.PI);
    }
    A.light.position.set(0,3.5,-Math.min(F.front,d));
    A.light.intensity=lava && F.quenched<waterCrystals.length ? 24+29*blast : art.bigRock.visible ? 38 : 0;
    if (art.bigRock.visible) A.light.position.copy(art.bigRock.position);
    for (const [i,flame] of A.rockFlames.entries()) {
      flame.visible=art.bigRock.visible;
      if (!flame.visible) continue;
      const p=art.bigRock.position, angle=i*2.39996;
      const radius=i<14?.91:.24+(i-14)*.073;
      const flicker=Math.sin(t*11+i*1.77);
      A.rockFlameNormal.set(Math.cos(angle)*radius*8.75,Math.sin(angle)*radius*6.3,
        Math.sqrt(1-radius*radius)*6.6+.60);
      flame.position.copy(p).add(A.rockFlameNormal.applyQuaternion(camera.quaternion));
      flameFrame(flame,t,i*8);
      const size=(i<14?4.5:3.8)+flicker*.58;
      flame.scale.set(size,size*(1.2+.13*flicker),1);
      flame.material.rotation=.16*Math.cos(angle)+.13*flicker;
      flame.material.opacity=(i<14?.77:.60)+.10*flicker;
    }
    for (const [i,flame] of A.trail.entries()) {
      flame.visible=art.bigRock.visible;
      if (!flame.visible) continue;
      const p=art.bigRock.position, wave=Math.sin(t*8+i*2.11);
      flameFrame(flame,t,i*6);
      const trailing=i/(A.trail.length-1);
      flame.position.set(p.x+wave*(2+trailing*1.8),p.y+2.3+trailing*15,
        p.z-trailing*10+Math.cos(i*2.5)*2.2);
      const scale=5.6-trailing*2.5+wave*.45;
      flame.scale.set(scale,scale*1.58,1);
      flame.material.opacity=.93-trailing*.63;
    }
    for (const [i,fx] of A.gems.entries()) {
      const e=F.crystals[i];
      fx.group.visible=L.phase==='flight' && e?.hitAt===null && i<=F.quenched+1;
      if (!fx.group.visible) continue;
      fx.group.position.set(e.x,e.h,-e.d);
      const flash=1-smoothstep(t-(e.lastHitAt??-Infinity),0,.19);
      fx.inner.material.opacity=.48+.44*flash;
      fx.gem.rotation.y=fx.inner.rotation.y=t*.66+i*.32;
      fx.ring.rotation.z=.35+t*.23;
    }
    let drops=0;
    for (const [i,fx] of A.water.entries()) {
      const e=F.water[i],age=e?t-e.hitAt:-1;
      const live=age>=0 && age<2.48;
      fx.sheet.visible=fx.pool.visible=live;
      for (const puff of fx.spray) puff.visible=live&&age>.24;
      if (!live) continue;
      const fall=smoothstep(age,0,.37),power=1-smoothstep(age,.73,2.48);
      fx.sheet.material.uniforms.clock.value=t;
      fx.sheet.material.uniforms.life.value=power;
      fx.sheet.position.set(e.x,e.h,-e.d);
      fx.sheet.scale.set(2.9,e.h*fall,2.9);
      fx.pool.position.set(e.x,.16,-e.d);
      fx.pool.scale.setScalar(2+age*5.9);
      fx.pool.material.opacity=power*.54*fall;
      for (const [j,puff] of fx.spray.entries()) {
        const p=clamp((age-j*.07-.2)/2.12,0,1);
        puff.position.set(e.x+(j-2)*p*2.9,.5+p*(4+j%3),-e.d+Math.sin(j*2)*p*4.4);
        puff.scale.set(1.6+p*4.1,1.8+p*4.8,1);
        puff.material.opacity=Math.sin(p*Math.PI)*.35;
      }
      for (let j=0;j<34;j++) {
        const p=(age*(1.12+j%5*.096)+j*.083)%1;
        if (p>fall+.04) continue;
        const a=j*2.399,spread=.17+p*p*2.6;
        point.set(e.x+Math.cos(a)*spread,Math.max(.15,e.h*(1-p*p)),-e.d+Math.sin(a)*spread);
        volcanicInstanceAt(A.sprayModel,drops++,point,.045+power*.045,.16+.15*p,.062,0xa7ecff,up);
      }
    }
    finishVolcanicInstances(A.sprayModel,drops);
  }

  function renderSaplings(T,models) {
    const L=T.horseLevel,d=metres(T);
    for (const slot of models.saplings) if (slot) slot.group.visible=false;
    if (inScene(L) || air(L) || L.phase==='bridge' || !forestSaplingActors[0]) return;
    const visible=L.saplings.filter(e=>Number.isFinite(e.x)&&Math.abs(e.d-d)<42 &&
      (e.dead===null || T.t-e.dead<FOREST_SAPLING.deathTime));
    for (const [i,e] of visible.entries()) {
      if (i>=models.saplings.length) break;
      const actor=models.saplings[i] ??= cloneHorseSapling(art.field);
      const age=e.attack ? (T.t-e.attack.at)*(L.phase==='finalFight'?finalTrees.throwRate:1) : 0;
      const fall=e.dead===null?0:clamp((T.t-e.dead)/FOREST_SAPLING.deathTime,0,1);
      const clip=fall?'death':e.attack?'throw':'walk';
      e.flash=T.t-(e.hitAt??-Infinity)<.18?1:0;
      drawForestTreeActor(actor,e,e.x,-e.d,FOREST_SAPLING.height,clip,
        fall|| (e.attack?saplingThrowPhase(age):.16+.14*Math.sin(T.t*1.65+e.index)),T.t,
        courseY(T,e.d)-.55*smoothstep(fall,.75,1));
    }
  }

  function makeLog(parent,asset,log,index) {
    const mesh=asset.children[index%asset.children.length].clone(true);
    mesh.name=`Tronco ardiente ${index+1}`;
    mesh.position.set(pathCenter(log.d)+log.x,pathFloor(log.d),-log.d);
    mesh.rotation.set(pathPitch(log.d),log.yaw,0);
    parent.add(mesh);
    const flames=[-.86,0,.86].map((offset,j)=>{
      const flame=volcanicSprite(parent,rockFlameAtlas?.clone() ?? crossingFlameTex,0xffdfaa,.84,false);
      flame.center.set(.5,.13);
      flame.position.set(mesh.position.x+offset,mesh.position.y+.23+j%2*.09,-log.d-offset*Math.sin(log.yaw));
      return flame;
    });
    const glow=volcanicSprite(parent,glowTex,0xff751b,.35);
    glow.position.copy(mesh.position).y+=.50;
    glow.scale.set(3.35,2.25,1);
    return {mesh,flames,glow,d:log.d};
  }

  function makeOpeningArt() {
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
    const water = stageMesh(field,new THREE.PlaneGeometry(230,430).rotateX(-Math.PI*.5),
      riverMaterial.clone(),0,RIVER_Y,-186);
    water.material.color.setHex(0x546d86);
    water.material.map = riverTex.clone();
    for (const cliff of bridgeCliffs.children) {
      if ((cliff.position.x > 0 && cliff.position.z < -17) || cliff.position.z < -207) continue;
      field.add(cliff.clone());
    }
    const stone=makeBridgePaving(),bridge=makeBridgeStage(field,stone);
    const cage=new THREE.Group();
    cage.position.set(0,0,-route.cage);
    field.add(cage);
    cage.name = 'Jaula del caballo';
    cage.scale.set(rescueCage.scaleX,rescueCage.scaleY,rescueCage.scaleZ);
    const horseDoor={...CAGE_DOOR,x:-1.26,width:2.52};
    cage.add(new THREE.Mesh(mCage(horseDoor),MAT));
    const door=stageMesh(cage,mCageDoor(horseDoor),MAT,horseDoor.x,horseDoor.y,horseDoor.z);
    door.name='Puerta de la jaula del caballo';
    const gems=FORTRESS_CAGE_DIAMONDS.map((_,i)=>{
      const gem = stageMesh(field,fortressRubies.geometry,fortressRubies.material.clone(),0,0,0);
      gem.name = `Rubí del caballo ${i+1}`;
      const rim = stageMesh(field,fortressRubyRims.geometry,fortressRubyRims.material.clone(),0,0,0);
      rim.material.color.copy(fortressRubyTrim);
      const light = volcanicSprite(field,glowTex,fortressRubyRed,.38);
      return {gem,rim,light};
    });
    const fireLight = new THREE.PointLight(0xff7e33,0,7.4,2);
    const lanternLight = new THREE.PointLight(0xffc887,0,13,2);
    field.add(fireLight,lanternLight);
    const shadow=stageMesh(field,new THREE.PlaneGeometry(2.45,3.75).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:0x1b1611,map:glowTex,transparent:true,opacity:.55,depthWrite:false}),0,.035,0);
    const dust=Array.from({length:9},()=>volcanicSprite(field,glowTex,0xc9ae88,.38,false));
    const ash=makeBridgeAsh(field);
    const arrows=Array.from({length:16},()=>{
      const arrow = stageMesh(field,arrowMesh.geometry,arrowMesh.material,0,0,0);
      arrow.name = 'Flecha en vuelo';
      arrow.add(new THREE.Mesh(arrowTrail.geometry,arrowTrail.material));
      return arrow;
    });
    const marks=makeVolcanicFootprints(field,new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),14,0xffa251);
    return {field,stone,shadow,cage,door,gems,bridge,dust,ash,arrows,marks,
      rain,water,moon,skyLight,rim,fireLight,lanternLight,rocks:[],models:null};
  }

  function addCourseArt(opening,logsAsset,finaleAsset,sign) {
    const {field,stone}=opening;
    const exitField=new THREE.Group();
    exitField.name='Subida del bosque al puente';
    field.add(exitField);
    const texture=gravel();
    const ground=new THREE.MeshStandardMaterial({color:0x424c41,map:texture,roughness:.89});
    const trail=new THREE.MeshStandardMaterial({color:0x99927f,map:texture,roughness:.63});
    bridgeSpan(exitField,forestStart,escape.bridgeEnd,stone,true);
    const trailStart=makeForestRoad(field,31,forestStart,ground,trail);
    sign.name='Flecha del sendero · roble tallado';
    sign.position.set(9.62,0,-34.3);
    sign.rotation.y=-.18;
    field.add(sign);
    const exitTrail=makeForestRoad(exitField,forestStart,route.returnAt,ground,trail);
    makeForestScenery(field,31,forestStart,trailStart);
    makeForestScenery(exitField,forestStart,route.returnAt,exitTrail);
    const tileTemplate=new THREE.Group(),tileEnd=forestStart+forestLength;
    const loopTrail=makeForestRoad(tileTemplate,forestStart,tileEnd,ground,trail);
    makeForestScenery(tileTemplate,forestStart,tileEnd,loopTrail,true);
    bridgeSpan(tileTemplate,forestStart,tileEnd,stone);
    const forestTiles=Array.from({length:5},()=>{
      const group=tileTemplate.clone();
      group.name='Tramo del sendero del bosque';
      field.add(group);
      const logs=forestLogs.map((log,i)=>makeLog(group,logsAsset,{...log,d:forestStart+log.d},allLogs.length+i));
      return {group,logs};
    });
    const logs=obstacles.map((log,i)=>makeLog(field,logsAsset,log,i));
    const escapeLogs=bridgeLogs.map((log,i)=>makeLog(exitField,logsAsset,log,obstacles.length+i));
    const stoneShape=meteorBodies[0].geometry;
    const bigRock=finaleAsset.getObjectByName('ImpactRock');
    heatRock(bigRock);
    bigRock.position.set(0,0,-route.breakAt);
    bigRock.scale.set(9.4,7.2,7.4);
    bigRock.name = 'Roca que parte el puente';
    field.add(bigRock);
    const finale = makeFinaleArt(field,finaleAsset);
    const emberColor=0xff7019;
    const rocks=Array.from({length:5},()=>{
      const model=burningRockModels[0];
      const mesh=stageMesh(field,model?.geometry ?? stoneShape,model?.material ?? meteorBodies[0].material,0,0,0);
      const flame=volcanicSprite(field,glowTex,emberColor,.66);
      const tail=Array.from({length:4},()=>volcanicSprite(field,glowTex,emberColor,.31));
      return {mesh,flame,tail};
    });
    Object.assign(opening,{logs,escapeLogs,exitField,forestTiles,bigRock,rocks,finale});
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
  function archerStance(rig,actor,bones) {
    const aim=rig.act.aim.getClip(), shoot=rig.act.shoot.getClip();
    const upper=crossingBowTracks(bones,aim,shoot);
    const source=rig.parts.find(part=>part.bow).src;
    return {bones,upper,aimDuration:aim.duration,shootDuration:shoot.duration,source,
      string:source.groups.find(group=>group.materialIndex===2),gaze:archerBindForward(actor,bones.Head),draw:0};
  }
  function restoreArcherStance(stance) {
    if (stance.waistBalanced) {
      restoreCrossingAimWaist(stance.crossingBow.waist);
      stance.waistBalanced=false;
    }
    for (const {bone,base} of stance.upper) bone.quaternion.copy(base);
  }
  function soleVertices(actor,joints=/(?:Left|Right)(?:Leg|Foot|Toe)/) {
    const {skin}=actor;
    const {skinIndex,skinWeight}=skin.geometry.attributes;
    const feet=skin.skeleton.bones.map(bone=>joints.test(bone.name));
    const samples=[];
    for (let vertex=0;vertex<skinIndex.count;vertex++) {
      for (let i=0;i<4;i++) {
        if (!feet[skinIndex.getComponent(vertex,i)] || skinWeight.getComponent(vertex,i)<.09) continue;
        samples.push(vertex);
        break;
      }
    }
    return samples;
  }
  function lowestSole(character) {
    character.group.updateMatrixWorld(true);
    let lowest=Infinity;
    character.skin.skeleton.update();
    for (const index of character.sole) {
      character.skin.getVertexPosition(index,footPoint).applyMatrix4(character.skin.matrixWorld);
      lowest=Math.min(lowest,footPoint.y);
    }
    return lowest;
  }
  function groundOrc(character) {
    const lowest=lowestSole(character);
    if (Number.isFinite(lowest)) character.group.position.y+=Math.max(-.17,.012-lowest);
    character.group.updateMatrixWorld(true);
  }
  function makeActors(field) {
    const playerRig=RIGS.find(r=>r.spec.crossingActor);
    const orc=RIGS.find(r=>r.spec.glb==='orcTripoCrowd'&&r.spec.crowd==='grunt');
    if (!playerRig || !orc) return null;
    const { act }=playerRig;
    const player=actorFrom(playerRig,field,()=>({
      idle:act.crossingIdle.getClip(), walk:act.crossingWalk.getClip(), run:act.crossingRun.getClip(), back:act.crossingRunBack.getClip(),
      left:act.crossingLeft.getClip(), right:act.crossingRight.getClip(),
      diagonalLeft:act.crossingDiagonalLeft.getClip(),diagonalRight:act.crossingDiagonalRight.getClip(),
      jump:act.crossingJump.getClip(), runningJump:act.crossingRunningJump.getClip(),
      death:act.crossingDeath.getClip(), ride:act.crossingBoard.getClip(),
    }));
    player.group.name = 'Arquera a pie';
    player.actor.traverse(object=>{if(object.isSkinnedMesh) player.skin=object;});
    player.sole=soleVertices(player);
    const bowMaterial=archerGearMaterials();
    const prop=playerRig.parts.find(part=>part.bow);
    player.bow=stageMesh(player.group,prop.src.clone(),bowMaterial,0,0,0);
    player.bow.name='Arco de la arquera del puente';
    player.bow.matrixAutoUpdate=false;
    player.flightBow=stageMesh(player.group,prop.src,bowMaterial,0,0,0,.54,.54,.54);
    player.flightBow.name='Arco guardado durante el vuelo';
    player.flightBow.rotation.set(.10,0,-.62);
    player.flightBow.visible=false;
    player.stance=archerStance(playerRig,player.actor,player.bones);
    const part={grip:BOW_GRIP,k:1};
    player.stance.root=player.actor;
    player.stance.crossingBow={part,gaze:player.stance.gaze,waist:crossingAimWaist(player.actor,player.bones),
      mirror:crossingBowMirror(player.actor,player.bones,part)};
    const guardBow = mBow();
    guardBow.groups = guardBow.groups.filter(group => group.materialIndex !== 2);
    const cord = new THREE.LineBasicMaterial({ color: 0xe0c895 });
    const guards=Array.from({length:4},(_,i)=>{
      const character=actorFrom(orc,field,bones=>Object.fromEntries(
        ['left','right','death'].map(name => [name, orcArcherClip(bones, name)])));
      character.group.name = 'Orco arquero ' + (i + 1);
      character.actor.traverse(object=>{ if (object.isSkinnedMesh) character.skin=object; });
      character.sole=i===0?soleVertices(character):null;
      const wrist = character.bones.LeftHand;
      character.bow=stageMesh(wrist,guardBow,bowMaterial,0,0,0);
      character.bow.name = 'Arco del guardia';
      const line = new THREE.BufferGeometry().setAttribute('position',
        new THREE.BufferAttribute(new Float32Array(9), 3).setUsage(THREE.DynamicDrawUsage));
      character.cord = new THREE.Line(line, cord);
      character.cord.frustumCulled = false;
      character.bow.add(character.cord);
      character.heldArrow = stageMesh(character.group, arrowMesh.geometry, arrowMesh.material, 0,0,0,.78,.78,.78);
      character.heldArrow.name = 'Flecha preparada';
      character.aimMixer = new THREE.AnimationMixer(character.actor);
      character.aimAction = character.aimMixer.clipAction(orcArcherClip(character.bones, 'shoot'));
      character.aimAction.paused = true;
      return character;
    });
    for (const guard of guards) guard.sole=guards[0].sole;
    return {player,playerRig,guards,birds:[],transport:null,saplings:Array(6).fill(null)};
  }

  function prepareEagles(field,models) {
    if (models.transport) return;
    const eagle=RIGS.find(r=>r.spec.glb==='eagle'&&r.spec.clip==='Flap');
    if (!eagle) return;
    models.birds=Array.from({length:4},()=>{
      const bird=actorFrom(eagle,field,()=>({flap:eagle.act.Flap.getClip()}));
      for (const {material,emissive} of bird.materials) {
        material.color.multiplyScalar(.39);
        emissive.multiplyScalar(.46);
        material.emissive.copy(emissive);
        lightBlackEagleRim(material);
      }
      return bird;
    });
    const glide=RIGS.find(r=>r.spec.glb==='eagle'&&r.spec.clip==='Glide');
    models.transport=actorFrom(eagle,field,()=>({flap:eagle.act.Flap.getClip(),glide:glide?.act.Glide.getClip()}));
    models.transport.group.name='Águila gigante de rescate';
    models.transport.actor.traverse(object=>{if(object.isSkinnedMesh) models.transport.skin=object;});
    models.transport.sole=soleVertices(models.transport,/(?:Foot|Toes|AnkleLeg)_/);
    const {bones}=models.transport;
    models.transport.legs=Object.entries({L:1,R:-1}).flatMap(([side,sign])=>{
      const joints=['UpperLeg','LowerLeg','AnkleLeg','Foot','Toes','Toes_tip'];
      const flight=[[.08*sign,-.73,-.68],[-.16*sign,-.12,.98],[0,.25,.97],[-.13*sign,.20,.97],[0,.38,.92]];
      const landing=[[.12*sign,-.82,-.56],[-.10*sign,-.77,.63],[0,-.96,.28],[0,-.24,.97],[0,-.04,1]];
      return flight.map(([x,y,z],i)=>{
        const bone=bones[joints[i]+'_'+side],child=bones[joints[i+1]+'_'+side];
        return {bone,child,base:bone.quaternion.clone(),folded:new THREE.Vector3(x,y,z).normalize(),
          planted:new THREE.Vector3(...landing[i]).normalize()};
      });
    });
  }
  function poseEagleFeet(eagle,amount,landing) {
    eagle.group.getWorldQuaternion(bowWorld);
    for (const {bone,child,base,folded,planted} of eagle.legs) {
      base.copy(bone.quaternion);
      if (!amount) continue;
      bone.parent.getWorldQuaternion(handWorld).invert();
      point.copy(folded).lerp(planted,landing).normalize().applyQuaternion(bowWorld).applyQuaternion(handWorld);
      delta.copy(child.position).applyQuaternion(base).normalize();
      stanceRotation.setFromUnitVectors(delta,point).slerp(torsoTurn.identity(),1-amount);
      bone.quaternion.premultiply(stanceRotation);
    }
  }
  function posePlayerBow(stance,bow,shot,direction,figureScale=1) {
    const {upper,bones,source,string}=stance;
    const {LeftHand,RightHand,Spine,Head}=bones;
    const {holdAge,shotAge,drawing,shooting,draw,brace}=shot;
    const aimTime=holdAge%stance.aimDuration, shootTime=Math.min(stance.shootDuration,shotAge*1.68);
    for (const {bone,base,aim,shoot} of upper) {
      base.copy(bone.quaternion);
      if (drawing>0 && aim) bone.quaternion.slerp(stanceRotation.fromArray(aim.evaluate(aimTime)),drawing);
      if (shooting>0 && shoot) bone.quaternion.slerp(stanceRotation.fromArray(shoot.evaluate(shootTime)),shooting);
    }
    bow.parent.updateMatrixWorld(true);
    let mirror=null;
    if (direction && brace>0 && shot.foot) {
      const {side,target,grounded,gait}=shot.foot;
      mirror=stance.crossingBow.mirror;
      mirror.sight=Boolean(target);
      mirror.steer=brace;
      if (target) mirror.target.copy(target);
      else mirror.direction.copy(direction);
      steerCrossingDraw(stance);
      mirrorCrossingDraw(stance,side);
      stance.waistBalanced=balanceCrossingDraw(stance,side,grounded,gait);
      if (mirror.transferring) finishCrossingBowHandoff(stance);
    } else if (direction && brace>0) {
      // Steer the draw line through the torso. Both arms keep the angles of the animation.
      LeftHand.getWorldQuaternion(handWorld);
      shotLine.setFromMatrixPosition(BOW_GRIP).multiplyScalar(figureScale).applyQuaternion(handWorld)
        .add(LeftHand.getWorldPosition(handPosition)).sub(RightHand.getWorldPosition(point));
      if (shotLine.lengthSq()>1e-6) steerArcherBone(Spine,shotLine.normalize(),direction,brace);
      steerBowWrist(LeftHand,direction,brace);
      aimArcherHead(Head,stance.gaze,direction,brace);
      bow.parent.updateMatrixWorld(true);
    }
    const mirrored=mirror?.active??0;
    const hand=mirrored?RightHand:LeftHand;
    if (mirror?.transferring) {
      handPosition.copy(mirror.handoff);
      handWorld.copy(mirror.turn);
    } else {
      hand.getWorldPosition(handPosition);
      hand.getWorldQuaternion(handWorld);
    }
    if (!mirror) {
      bow.parent.worldToLocal(handPosition);
      handWorld.premultiply(bow.parent.getWorldQuaternion(bowWorld).invert());
    }
    const scale=tune.bowSize;
    bow.matrix.compose(handPosition,handWorld,handScale.setScalar(figureScale));
    if (!mirror?.transferring) bow.matrix.multiply(mirrored?mirror.grip:BOW_GRIP);
    bow.matrix.multiply(bowScale.makeScale(scale,scale,scale));
    if (mirror) {
      steerCrossingBowProp(bow.matrix,mirror);
      bow.matrix.premultiply(bowMatrix.copy(bow.parent.matrixWorld).invert());
    }
    bow.matrixWorldNeedsUpdate=true;
    if (draw>0 || stance.draw>0) {
      const positions=source.attributes.position, dst=bow.geometry.attributes.position;
      const bend=source.attributes.archerBowBend, {start,count}=string;
      RightHand.getWorldPosition(point);
      if (mirrored) point.lerp(LeftHand.getWorldPosition(delta),mirrored);
      bow.parent.worldToLocal(point).applyMatrix4(bowMatrix.copy(bow.matrix).invert());
      point.sub(bowNock.set(BOW_TIP.x,0,0)).clampLength(0,.56).multiplyScalar(draw*(1-.75*Math.sin(Math.PI*mirrored)));
      for (let i=start;i<start+count;i++) {
        delta.fromBufferAttribute(positions,i).addScaledVector(point,bend.getY(i));
        dst.setXYZ(i,delta.x,delta.y,delta.z);
      }
      dst.needsUpdate=true;
    }
    stance.draw=draw;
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
    heldArrow.geometry = arrowMesh.geometry;
    heldArrow.material = arrowMesh.material;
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
      groundOrc(character);
    } else {
      orientGuardBow(character, -.28, lerp(.15, 1.50, smoothstep(deadAge, .60, 1.68)));
    }
    const vertices = cord.geometry.attributes.position;
    vertices.setXYZ(0, BOW_TIP.x, BOW_TIP.y, 0);
    vertices.setXYZ(1, BOW_TIP.x + cordDraw, .042 * draw, 0);
    vertices.setXYZ(2, BOW_TIP.x, -BOW_TIP.y, 0);
    vertices.needsUpdate = true;
  }
  function renderActors(T, models, view, shot, aimDirection) {
    const L=T.horseLevel,C=T.crossing,{player,guards,birds}=models;
    const transport=models.transport;
    if (transport) transport.group.visible=Boolean(view.transport);
    if (transport && view.transport) {
      const [x,d,h,yaw]=view.transport;
      const age=T.t-L.finale.at;
      const landing=L.phase==='landing';
      const planted=landing?smoothstep(age,.91,1.44)*(1-smoothstep(age,1.96,2.35)):0;
      transport.group.position.set(x,h,-d);
      transport.group.rotation.set(.03*Math.sin(T.t*2)*(1-planted),yaw,.075*Math.sin(T.t*1.65)*(1-planted));
      transport.group.scale.setScalar(4.35);
      for (const {bone,base} of transport.legs) bone.quaternion.copy(base);
      const glide=landing&&age>=.98&&age<1.98&&transport.actions.glide;
      sampleBlendedActor(transport,L.finale,glide ? 'glide' : 'flap',glide ? .5 : (T.t*.84)%1,T.t);
      const legWeight=L.phase==='pickup'?smoothstep(age,1.10,2.64):1;
      transport.group.updateMatrixWorld(true);
      poseEagleFeet(transport,legWeight,planted);
      if (landing) {
        const lift=Math.max(-.28*planted,courseY(T,d)+.038-lowestSole(transport));
        transport.group.position.y+=lift;
        if (view.airSeat!=null) view.airSeat+=lift*(1-view.disembark);
      }
    }
    const mountView=view.riding;
    const detached=view.fallAge!==null && view.fallAge>=mountedFall.offSaddle;
    player.group.visible=!mountView || detached || view.airSeat!=null;
    if (player.group.visible) {
      const release=shot.shotAge;
      const hold=mountView || L.cut;
      const dead=Boolean(C.death);
      const runningJump=!dead&&!hold&&view.airSeat==null&&C.jumpRunning&&C.jumpAge!==null;
      const leap=view.leap>0 || (C.jumpAge!==null&&!runningJump);
      const moving=view.walk || C.walkBlend>.21;
      const side=C.strafeBlend>0?'right':'left';
      const gait=C.backBlend>.4?'back':Math.abs(C.diagonalBlend)>.37?(C.diagonalBlend>0?'diagonalRight':'diagonalLeft'):
        Math.abs(C.strafeBlend)>.55?side:C.runBlend>.48?'run':'walk';
      const clip=dead?'death':leap?'jump':view.airSeat!=null?'ride':moving?
        (hold?'walk':gait):'idle';
      const phase=dead?(T.t-C.death.at-(detached?mountedFall.offSaddle:0))/(detached?mountedFall.clipTime:CROSSING_DEATH_MOTION):
        leap?(view.leap || C.jumpFrame/1.4):moving?THREE.MathUtils.euclideanModulo(hold||view.walk?T.t*1.25:C.stride,1):.31;
      const saddleBlend=view.saddleBlend ?? 0;
      player.group.scale.setScalar(saddleBlend>0 ? lerp(1,art.mount.riderHeight/models.playerRig.spec.height,saddleBlend) : 1);
      player.group.position.set(view.playerX, detached ? courseY(T,view.playerD) : view.airSeat ?? (L.cut ? view.lift : C.lift), -view.playerD);
      player.group.rotation.y = Math.PI + (detached || L.cut ? view.playerYaw
        : view.disembark!=null ? Math.PI*(1-view.disembark) : release < .25 ? C.shotYaw : view.airSeat!=null ? Math.PI : C.yaw);
      restoreArcherStance(player.stance);
      const sampledPhase=moving&&!hold&&!dead&&!leap&&view.airSeat==null?crossingGaitPhase(phase,clip):phase;
      const jumpAction=player.actions.runningJump;
      const overlay=runningJump?{action:jumpAction,weight:C.jumpBlend,
        time:crossingRunningJumpTime(C.jumpAge,jumpAction.getClip().duration)}:null;
      sampleBlendedActor(player,detached?C.death:T,clip,clamp(sampledPhase,0,1),T.t,overlay);
      if (view.airSeat!=null && !dead && !leap) for (const side of ['Left','Right']) {
        for (const limb of ['UpLeg','Leg','Foot','ToeBase']) {
          const name=side+limb;
          if (player.bones[name] && art.mount.riderBones[name])
            player.bones[name].quaternion.copy(art.mount.riderBones[name].quaternion);
        }
      }
      if (saddleBlend>0) {
        const {riderBones}=art.mount;
        for (const [name,bone] of Object.entries(player.bones)) {
          if (riderBones[name]) bone.quaternion.slerp(riderBones[name].quaternion,saddleBlend);
        }
        const hip=player.bones.Hips;
        const targetRotation=riderBones.Hips.getWorldQuaternion(bowWorld);
        hip.parent.getWorldQuaternion(torsoParent).invert();
        hip.quaternion.slerp(torsoParent.multiply(targetRotation),saddleBlend);
        player.group.updateMatrixWorld(true);
        point.setFromMatrixPosition(riderBones.Hips.matrixWorld);
        delta.setFromMatrixPosition(hip.matrixWorld);
        player.group.position.addScaledVector(point.sub(delta),saddleBlend);
      }
      if (view.disembark>.68) {
        const floor=courseY(T,view.playerD);
        player.group.position.y+=Math.max(0,floor+.015-lowestSole(player));
      }
      if (detached) {
        const transfer=smoothstep(view.fallAge,mountedFall.offSaddle,mountedFall.offSaddle+.15);
        const { riderBones }=art.mount;
        if (transfer<1) for (const [name,bone] of Object.entries(player.bones)) {
          if (riderBones[name]) bone.quaternion.slerp(riderBones[name].quaternion,1-transfer);
        }
        const fall=smoothstep(view.fallAge,mountedFall.offSaddle,mountedFall.ground);
        if (fall<1) {
          player.group.updateMatrixWorld(true);
          point.setFromMatrixPosition(riderBones.Hips.matrixWorld);
          point.x+=view.fallSide*.12;
          delta.setFromMatrixPosition(player.bones.Hips.matrixWorld);
          player.group.position.addScaledVector(point.sub(delta),1-fall);
        }
      }
      posePlayerBow(player.stance,player.bow,shot,aimDirection);
      player.flightBow.visible=view.airSeat!=null && shot.drawing+shot.shooting<.02;
      player.bow.visible=!player.flightBow.visible;
      if (player.flightBow.visible) {
        player.group.worldToLocal(player.bones.Spine2.getWorldPosition(point));
        player.flightBow.position.set(.025,.09,-.20).add(point);
      }
    }
    for (const [i,e] of L.guards.entries()) poseOrc(T,e,guards[i]);
    renderSaplings(T,models);
    for (const [i,bird] of birds.entries()) {
      const e=L.birds[i];
      const dying=e?.dead!=null ? T.t-e.dead : 0;
      bird.group.visible=Boolean(e)&&dying<1.65;
      if (!bird.group.visible) continue;
      const flash=1-smoothstep(T.t-(e.hitAt??-Infinity),.04,.22);
      for (const {material,emissive} of bird.materials)
        material.emissive.copy(emissive).lerp(eagleHitTint,flash*.66);
      bird.group.position.set(e.x + dying*.49,Math.max(courseY(T,e.d)+.24,e.h-dying*dying*5.8),-e.d+dying*2.4);
      bird.group.rotation.set(e.attack?.at!=null ? -.28 : -.083,
        Math.atan2((playerX(T)-e.x)*.36, Math.max(3,e.d-metres(T))), (e.bank??0)+dying*1.5);
      sampleBlendedActor(bird,e,'flap',((T.t-e.index*.18)*1.47%1+1)%1,T.t);
    }
  }
  function escapingHorse(T,view,age) {
    if (age<horseReleaseAt) return;
    const F=T.horseLevel.finale,time=age-horseReleaseAt;
    const x=lerp(F.mountX,F.mountX<0?-1.2:1.2,smoothstep(time,0,.95));
    const distance=escape.pickup+8.9*time;
    view.horseRunning=distance<escape.bridgeEnd-1;
    view.mountX=x;view.mountD=shifted(T,Math.min(distance,escape.bridgeEnd-1));
    view.mountYaw=Math.atan2(F.mountX-x,8);
  }
  function actorsView(T) {
    const L=T.horseLevel;
    const cageFloor=CAGE_DOOR.y*rescueCage.scaleY+rescueCage.hoofClearance;
    const view={playerX:playerX(T),playerD:metres(T),playerYaw:0,mountX:playerX(T),mountD:metres(T),
      mountYaw:L.run.yaw,mountLift:0,riding:mounted(L),lift:0,leap:0,walk:false,fallAge:null};
    const F=L.finale;
    if (L.phase==='eruption' || L.phase==='escape') {
      view.reverse=L.phase==='escape'?1:smoothstep(T.t-F.at,volcanoSite.turnAt,volcanoSite.escapeAt-.25);
      if (L.phase==='eruption') view.mountYaw=F.mountYaw*(1-smoothstep(T.t-F.at,.1,.5));
    } else if (L.phase==='pickup') {
      const age=T.t-F.at;
      const arrive=smoothstep(age,.20,2.17), climb=smoothstep(age,2.17,pickupTime);
      const eagleD=lerp(shifted(T,escape.pickup)-35,shifted(T,escape.pickup),arrive)-climb*.7;
      const eagleX=lerp(F.mountX-3,F.mountX,arrive)*(1-climb);
      const height=lerp(13,2.0,arrive)+climb*8.55;
      view.transport=[eagleX,eagleD,height,lerp(Math.PI,0,smoothstep(age,1.75,2.54))];
      view.mountX=F.mountX; view.mountD=shifted(T,escape.pickup); view.reverse=1;
      escapingHorse(T,view,age);
      if (age>=horseReleaseAt) {
        view.playerX=eagleX;view.playerD=eagleD;
        view.airSeat=height+.76;view.playerYaw=Math.PI;
        view.leap=age<2.16?smoothstep(age,horseReleaseAt,2.16):0;
      }
      return view;
    } else if (L.phase==='flight') {
      const height=10.55+.23*Math.sin(T.t*3.7);
      view.transport=[view.playerX,view.playerD,height,0];
      view.airSeat=height+.78;
      escapingHorse(T,view,pickupTime+T.t-F.at);
      return view;
    } else if (L.phase==='landing') {
      const age=T.t-F.at,drop=smoothstep(age,0,1.46),leave=smoothstep(age,1.92,2.65);
      const height=lerp(10.55,.76,drop);
      const birdX=lerp(F.mountX,-1.38,drop);
      const walkOff=smoothstep(age,eagleDismountAt,2.65);
      view.disembark=smoothstep(age,1.35,eagleDismountAt);
      view.transport=[birdX-leave*3,shifted(T,escape.land)-leave*14,height+leave*9,0];
      view.playerX=lerp(birdX,1.15*(1-walkOff),view.disembark);
      view.playerD=shifted(T,escape.land)-1.65*view.disembark*(1-walkOff);
      view.airSeat=age<eagleDismountAt?(height+.78)*(1-view.disembark)+.30*Math.sin(Math.PI*view.disembark):null;
      if (age>=1.42 && age<eagleDismountAt) view.leap=lerp(.38,.96,smoothstep(age,1.42,eagleDismountAt));
      view.walk=age>=eagleDismountAt && age<2.60;
      view.reverse=1-smoothstep(age,1.38,2.65);
      return view;
    } else if (L.phase==='finalFight' || L.phase==='finish') {
      return view;
    }
    if (!L.cut && !view.riding) {
      Object.assign(view,{mountX:0,mountD:route.cage+.20,mountYaw:cagedYaw,mountLift:cageFloor});
      return view;
    }
    if (!L.cut) {
      if (T.crossing.death && view.riding) {
        const age=T.t-T.crossing.death.at;
        const side=view.playerX>courseX(T,view.playerD)?-1:1;
        const momentum=smoothstep(age,0,.37);
        const thrown=smoothstep(age,mountedFall.offSaddle,mountedFall.ground);
        view.mountX-=Math.sin(view.mountYaw)*.77*momentum;
        view.mountD+=Math.cos(view.mountYaw)*.77*momentum;
        view.playerX=view.mountX+side*1.62*thrown;
        view.playerD=view.mountD+.20*thrown;
        view.playerYaw=view.mountYaw-side*.48*thrown;
        view.fallAge=age;
        view.fallSide=side;
      }
      return view;
    }
    const age=T.t-L.cut.at;
    const release=smoothstep(age,1.08,2.63);
    const turnOut=smoothstep(age,horseRunsAt,8.00), roundCage=smoothstep(age,7.98,9.12);
    const intoTrail=smoothstep(age,9.04,9.47);
    const approach=smoothstep(age,7.72,9.65), mount=smoothstep(age,9.62,10.21);
    const x=lerp(4.3*turnOut,courseX(T,route.mountAt),intoTrail);
    const d=lerp(route.cage-4.85,route.mountAt,roundCage);
    const horseDepth=lerp(route.cage+.20,d,release);
    const floorAtThreshold=cageFloor*(1-smoothstep(release,.30,.70));
    const yaw=lerp(Math.PI,Math.PI*1.5,turnOut)+(Math.PI*.5+.24)*smoothstep(age,7.98,8.41);
    const mountYaw=lerp(yaw,Math.PI*2-.30,intoTrail)-(Math.PI-cagedYaw)*(1-smoothstep(age,.15,.83));
    const saddleBlend=smoothstep(age,9.84,saddleTransferAt);
    const stepAside=(1-smoothstep(Math.abs(L.cut.x),.72,1.88))*smoothstep(L.cut.d,20,24);
    const waitingX=L.cut.x+Math.sign(L.cut.x||1)*1.72*stepAside*smoothstep(age,.45,1.38);
    Object.assign(view,{
      mountX:x,mountD:horseDepth,mountLift:floorAtThreshold,mountYaw,saddleBlend,
      playerX:lerp(waitingX,x-.87*(1-mount),approach),
      playerD:lerp(L.cut.d,d+.18,approach),
      playerYaw:lerp(-.72*(1-mount),mountYaw-Math.PI*2,saddleBlend),lift:1.55*mount,
      riding:age>=saddleTransferAt,walk:age>=7.72&&age<9.65 || stepAside>.12&&age>.45&&age<1.38,
      leap:mount>0 ? mount*.8+.06 : 0,
    });
    return view;
  }
  function drawSceneCamera(T, view) {
    const L=T.horseLevel, C=T.crossing, rider=view.riding, d=view.playerD, x=view.playerX;
    const reveal=L.cut ? T.t-L.cut.at : 0;
    const cinematic=L.cut?smoothstep(reveal,0,1.02)*(1-smoothstep(reveal,9.88,resumeRideAt)):0;
    const road=courseX(T,d+10);
    const focusD=d+(rider?8.3:4.6), behind=rider?9.05:7.7;
    const offset=x-courseX(T,d);
    camera.position.set(rider ? courseX(T,d-behind*.62)+offset*.86 : x*.82,
      courseY(T,d-behind*.57)+(rider?5.05:4.65),-d+behind);
    cameraLook.set(rider?lerp(x,road,.65):x*.92,courseY(T,focusD)+(rider?1.83:1.24),-focusD);
    if (view.reverse) {
      const reverse=view.reverse;
      const angle=reverse*Math.PI;
      camera.position.set(x*.70+Math.sin(angle)*7.4,courseY(T,d)+lerp(5.05,7.3,reverse),
        -d+Math.cos(angle)*lerp(9.05,13.5,reverse));
      cameraLook.set(x*.74,courseY(T,d)+lerp(1.83,.96,reverse),-d+lerp(-8.3,-2.0,reverse));
    }
    if (L.phase==='eruption') {
      const age=T.t-L.finale.at;
      const look=smoothstep(age,.03,.86)*(1-smoothstep(age,volcanoSite.turnAt,volcanoSite.escapeAt-.28));
      const followFlow=smoothstep(age,2.05,4.45);
      camera.position.lerp(point.set(x*.48+lerp(5.4,7.1,followFlow),
        lerp(8.8,13.0,followFlow),-d+lerp(10,29,followFlow)),look);
      cameraLook.lerp(point.set(lerp(volcanoSite.x*.57,-6.6,followFlow),
        lerp(9.4,7.1,followFlow),-shifted(T,volcanoSite.d)+lerp(7,19,followFlow)),look);
    }
    if (L.phase==='pickup') {
      const a=T.t-L.finale.at,focus=smoothstep(a,.18,1.35);
      camera.position.lerp(point.set(8,7.0,-shifted(T,escape.pickup)-10.5),.85);
      point.set(lerp(view.mountX,view.transport[0],focus),lerp(2.6,view.transport[2]+.7,focus*.71),
        -lerp(view.mountD,view.transport[1],focus*.68));
      cameraLook.lerp(point,.93);
    }
    const landingAge=L.phase==='landing'?T.t-L.finale.at:0;
    const flightCamera=L.phase==='flight'?1:L.phase==='landing'?1-smoothstep(landingAge,1.10,2.40):0;
    if (flightCamera>0) {
      const altitude=view.transport[2]+.78;
      camera.position.lerp(point.set(x*.52,altitude+4.45,-d-12.2),flightCamera);
      cameraLook.lerp(point.set(x*.16,altitude-.10,-d+10.25),flightCamera);
    }
    const landingShot=smoothstep(landingAge,.80,1.31)*(1-smoothstep(landingAge,2.15,2.64));
    if (landingShot>0) {
      const floor=courseY(T,d);
      camera.position.lerp(point.set(6.75+x*.35,floor+8.60,-d+13.00),landingShot);
      cameraLook.lerp(point.set(-.35,floor+1.72,-d-.75),landingShot);
    }
    if (view.fallAge!==null) {
      const frame=smoothstep(view.fallAge,.04,.43);
      camera.position.lerp(point.set(view.mountX+view.fallSide*4.1,courseY(T,d)+4.1,-d+6.9),frame);
      cameraLook.lerp(point.set(lerp(view.mountX,x,.54),courseY(T,d)+.95,-lerp(view.mountD,d,.54)-.35),frame);
    }
    if (cinematic) {
      const widen=smoothstep(reveal,1.97,3.24), land=smoothstep(reveal,3.62,5.30);
      const link=smoothstep(reveal,7.05,9.59);
      const mountFocusX=lerp(view.mountX,9.2,.28);
      const mountFocusD=lerp(view.mountD,route.mountAt+4,.38);
      point.set(lerp(lerp(5.9,-12.4,widen),3.2,link),lerp(lerp(5.9,10.5,widen),6.8,link),
        lerp(lerp(-19,-12.8,widen),-23.6,link));
      camera.position.lerp(point,cinematic);
      point.set(lerp(lerp(0,-3.9,widen)*(1-land),mountFocusX,link),
        lerp(lerp(1.5,16,widen)*(1-land)+3.5*land,1.52,link),
        lerp(lerp(-lerp(route.cage,view.mountD,.75),-65,widen)*(1-land)-route.breakAt*land,-mountFocusD,link));
      cameraLook.lerp(point,cinematic);
    }
    const groundZoom=view.reverse?.42:rider?1:1-.75*smoothstep(Math.abs(x),footLimit()*.7,footLimit());
    const zoom=C.zoom*(1-cinematic)*(1-.72*landingShot)*lerp(groundZoom,.64,flightCamera);
    camera.position.sub(cameraLook).multiplyScalar(Math.pow(.91,zoom)).add(cameraLook);
    camera.fov=lerp(rider?56:54,64,Math.max(cinematic,landingShot,L.phase==='eruption'?.55:0));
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
      mark.position.y += courseY(T,d);
      mark.rotation.x = pathPitch(d,exitShift(T));
      mark.material.uniforms.warningColor.value.setHex(color);
    };
    if (!T.crossing.death) {
      for (const e of L.saplings) if (e.attack && !e.attack.fired)
        warn(e.attack.x,e.attack.d,1.47,(T.t-e.attack.at)*(L.phase==='finalFight'?finalTrees.throwRate:1)/FOREST_SAPLING.releaseAt,0xffa064);
      for (const guard of L.guards) if (guard.attack && !guard.attack.fired)
        warn(guard.attack.x,guard.attack.d,.95,(T.t-guard.attack.at)/guardShot.release,0xffbd73);
      for (const bird of L.birds) if (bird.attack && !bird.attack.checked)
        warn(bird.attack.x,bird.attack.d,1.32,(T.t-bird.attack.at)/1.30,0xffb574);
    }
    for (const [i,fx] of (art.finale?.skyArrows??[]).entries()) {
      const arrow=L.skyArrows[i], age=arrow?T.t-arrow.at:-1;
      const live=arrow&&!arrow.done&&age>=0&&!T.crossing.death;
      if (live) warn(arrow.x,arrow.d,arrow.radius,age/arrow.flight,0xff6333);
      fx.mesh.visible=fx.flame.visible=Boolean(live&&age>=finalTrees.warning);
      if (!fx.mesh.visible) continue;
      const p=clamp((age-finalTrees.warning)/finalTrees.flight,0,1);
      const y=lerp(14,.13,p**1.15);
      fx.mesh.position.set(arrow.x+arrow.side*1.15*(1-p),y,-arrow.d+2.9*(1-p));
      fx.mesh.quaternion.setFromUnitVectors(arrowForward,delta.set(-arrow.side*1.15,-14,-2.9).normalize());
      fx.flame.position.copy(fx.mesh.position).add(point.set(arrow.side*.07,.51,.12));
      flameFrame(fx.flame,T.t,i*5);
      fx.flame.scale.set(.54+p*.15,1.25+p*.34,1);
      fx.flame.material.rotation=-.21*arrow.side;
    }
    for (const [i,fx] of art.rocks.entries()) {
      const rock=L.danger[i], active=rock&&!rock.done;
      fx.mesh.visible=fx.flame.visible=Boolean(active);
      for (const s of fx.tail) s.visible=Boolean(active);
      if (!active) continue;
      const p=clamp((T.t-rock.at)/rock.flight,0,1);
      warn(rock.x,rock.d,rock.radius,p,0xff903d);
      const floor = courseY(T,rock.d);
      fx.mesh.position.set(rock.x+4.7*(1-p),floor+.49+19.7*(1-p*p),-rock.d+3.1*(1-p));
      fx.mesh.rotation.set(p*4.2,i+p*3.1,.25+p*3);
      fx.mesh.scale.setScalar(1.24+rock.radius*.19);
      fx.flame.position.copy(fx.mesh.position).add(point.set(0,.24,0));
      fx.flame.scale.set(3.5,3.3,1);
      for (const [k,s] of fx.tail.entries()) {
        const trailing=clamp(p-(k+1)*.046,0,1);
        s.position.set(rock.x+4.7*(1-trailing),floor+.50+19.7*(1-trailing*trailing),-rock.d+3.1*(1-trailing));
        const size=2.75-.45*k;
        s.scale.set(size,size*1.6,1);
      }
    }
    for (const [i,body] of (art.finale?.rockProjectiles??[]).entries()) {
      const rock=L.treeRocks[i];
      body.mesh.visible=body.halo.visible=Boolean(rock && !rock.done) && !inScene(L);
      if (!body.mesh.visible) { for (const flame of body.flames) flame.visible=false; continue; }
      const p=clamp((T.t-rock.at)/rock.flight,0,1);
      warn(rock.x,rock.d,rock.radius,p,0xff903d);
      point.set(rock.x,courseY(T,rock.d)+.25,-rock.d).lerp(rock.from,1-p);
      point.y+=Math.sin(Math.PI*p)*2.15;
      drawForestRock(body,point,.38,7*p+i,1,.25,i+rock.at,T.t);
      body.halo.position.copy(point);
      body.halo.scale.setScalar(1.24);
    }
    for (const [i,mesh] of art.arrows.entries()) {
      const a=L.bolts[i];
      mesh.visible=Boolean(a);
      if (!a) continue;
      mesh.geometry=arrowMesh.geometry;
      mesh.material=arrowMesh.material;
      mesh.position.copy(a.p);
      mesh.quaternion.setFromUnitVectors(point.set(0,0,-1),a.direction);
    }
  }
  function renderBridge(T) {
    const L=T.horseLevel, age=L.cut?T.t-L.cut.at:L.destroyed?resumeRideAt:0;
    const impact=age-collapseAt;
    art.door.rotation.y = -2.09*smoothstep(age,.05,.84);
    for (const [i,{gem,rim,light}] of art.gems.entries()) {
      const token=L.gems[i], hit=token.hitAt !== null;
      const elapsed=hit ? T.t-token.hitAt : 0;
      const reveal=gemReveal(T,i), appearance=L.gemsAt===null?0:T.t-L.gemsAt-i*.045;
      gem.visible=rim.visible=reveal>0 && !L.destroyed && (!L.cut || age<.88) && !(hit&&token.x===0);
      light.visible=gem.visible && (!hit || elapsed<.29);
      if (!gem.visible) continue;
      gem.position.set(token.x,token.h,-token.d);
      gem.geometry = hit && fortressBrokenRubies ? fortressBrokenRubies.geometry : fortressRubies.geometry;
      const grow=reveal*(1+.17*Math.sin(reveal*Math.PI));
      gem.scale.setScalar(token.size*grow*(hit?.94:1));
      gem.material.color.copy(hit ? elapsed<.29 ? fortressRubyHit : fortressRubyDim : fortressRubyRed);
      rim.position.copy(gem.position).z-=.055;
      rim.scale.setScalar(token.size*1.24*grow);
      light.position.copy(gem.position).z+=.065;
      const fade=1-smoothstep(appearance,.25,.82);
      light.scale.setScalar(.88+reveal*fade*.52);
      light.material.opacity=hit?.40:.27*reveal+.43*reveal*fade;
    }
    if (art.bigRock) {
      art.bigRock.visible=age>=rockAppearsAt && impact<1.78;
      const falling=clamp((age-rockAppearsAt)/(collapseAt-rockAppearsAt),0,1);
      const sinking=Math.max(0,impact);
      art.bigRock.position.set(lerp(-12,0,falling)+.9*sinking,lerp(35,4.6,falling**2)-sinking*(4.7+7*sinking),
        lerp(-106,-route.breakAt,falling)-.66*sinking);
      art.bigRock.rotation.set(.42+falling*2.7+sinking*.5,falling*.55,.67+falling*1.5);
    }
    for (const part of art.bridge.crumbling) {
      const fall=Math.max(0,impact-part.delay);
      part.mesh.visible=fall<1.6;
      part.mesh.position.set(part.x+part.drift*fall,-fall*fall*8.2,-part.d-part.push*fall);
      part.mesh.rotation.set(fall*(.95+part.spin*.18),fall*.48,fall*part.spin);
    }
    art.bridge.rubble.visible=impact>=.18;
    for (const [i,dust] of art.dust.entries()) {
      const t=impact-i*.02;
      dust.visible=t>0 && t<1.90;
      if (!dust.visible) continue;
      const spread=(1+t*2.35), size=(1.2+(i%3)*.58)*spread;
      dust.position.set(Math.cos(i*2.4)*spread,.30+t*2.36,-route.breakAt+Math.sin(i*2.4)*spread);
      dust.scale.set(size,size*.72,1);
      dust.material.opacity=(1-t/1.90)*.62;
    }
    renderBridgeAsh(T);
  }
  function renderStorm(T, view) {
    stormFlash = 0;
    stormBolt = -1;
    renderFortressStorm(T);
    const { playerX:x, playerD:d, riding } = view;
    const [streaks, ripples] = art.rain;
    renderRain(T,streaks,ripples,stormRainStrength(T));
    const floor = courseY(T,d), slope = pathPitch(d,exitShift(T));
    for (const layer of art.rain) {
      layer.position.set(riding ? x : 0,floor,0);
      layer.material.uniforms.rainRamp.value.set(0,0,0);
    }
    // Ripple positions span several metres and would float above either ramp.
    ripples.visible = ripples.visible && Math.abs(slope) < .15;
    ripples.material.uniforms.dropSpan.value.set(-art.bridge.breakFar,-art.bridge.breakNear);
    const lavaLight = ['eruption','escape','pickup'].includes(T.horseLevel.phase) ? .14 : 0;
    art.moon.intensity = .96 + stormFlash * 1.48;
    art.skyLight.intensity = 1.13 + stormFlash * .33 + lavaLight;
    art.rim.intensity = .68 + stormFlash * .57 + lavaLight;
    const lampBase = d < route.gapStart ? -9 : route.gapEnd + 5;
    const lampD = lampBase + Math.round((d+5-lampBase)/11)*11;
    const lampX = (x < 0 ? -1 : 1)*(BR_WIDTH*.5-.27);
    art.lanternLight.position.set(lampX,2.34,-lampD);
    art.lanternLight.intensity = (1-smoothstep(Math.abs(x-lampX),7,14)) *
      (1-smoothstep(Math.abs(d-lampD),4,10)) * 36;
    if (!riding && Math.abs(d-route.cage)<11 && !T.horseLevel.cut) {
      art.lanternLight.position.set(1.1,1.84,-route.cage+2.75);
      art.lanternLight.intensity=24;
    }
    art.water.position.z=-Math.max(186,d);
    art.water.material.map.offset.y = -T.t * .02;
  }
  function syncForestTiles(T,d) {
    const shift=T.horseLevel.forestShift;
    art.exitField.visible=shift!==null;
    art.exitField.position.z=-(shift??0);
    const count=art.forestTiles.length,first=Math.max(0,forestCellAt(d)-1);
    for (let index=first;index<first+count;index++) {
      const tile=art.forestTiles[index%count];
      const offset=index*forestLength;
      tile.group.visible=shift===null || offset<shift;
      tile.group.position.z=-offset;
    }
  }
  function renderLogFire(T, d) {
    let nearest = null, reach = 7;
    const onBurningBridge=['eruption','escape','pickup'].includes(T.horseLevel.phase);
    const inFinale=air(T.horseLevel)||['finalFight','finish'].includes(T.horseLevel.phase);
    function renderLogs(logs,shift,activePhase) {
      for (const log of logs) {
        const depth=log.d+shift, distance=depth-d;
        const active = distance > -8 && distance < 30;
        log.mesh.visible=activePhase;
        log.glow.visible = active && activePhase;
        for (const [i, flame] of log.flames.entries()) {
          flame.visible = active && activePhase && (i === 1 || distance < 21);
          if (!flame.visible) continue;
          if (rockFlameAtlas) {
            const { cols, rows } = fireSupplyScene;
            const frame = Math.floor(T.t*21+i*7+depth) % (cols*rows);
            flame.material.map.offset.set(frame%cols/cols,Math.floor(frame/cols)/rows);
          }
          const flicker = Math.sin(T.t*17.1 + depth*.77 + i*3);
          flame.scale.set(1.12 + flicker*.085,1.47 + flicker*.20 + (i===1?.30:0),1);
          flame.material.rotation = .09*flicker - .14;
          flame.material.opacity = (onBurningBridge ? .68 : .75) + .10*flicker;
        }
        if (activePhase && Math.abs(distance) < reach) { nearest = log; reach = Math.abs(distance); }
      }
    }
    renderLogs(art.logs,0,!inFinale);
    renderLogs(art.escapeLogs,T.horseLevel.forestShift??0,onBurningBridge);
    for (const tile of art.forestTiles) if (tile.group.visible) renderLogs(tile.logs,-tile.group.position.z,!inFinale);
    art.fireLight.intensity = nearest ? (1-reach/7)*(14+2.4*Math.sin(T.t*17)) : 0;
    if (nearest) nearest.mesh.getWorldPosition(art.fireLight.position).y += .76;
  }
  function poseMountBow(mount,seated,direction,shot,rig) {
    if (!mount.stance && rig) mount.stance=archerStance(rig,mount.riderRoot,mount.riderBones);
    mount.bow.visible=Boolean(seated && mount.stance && shot.drawing+shot.shooting>.02);
    mount.backBow.visible=!mount.bow.visible;
    if (mount.bow.visible) posePlayerBow(mount.stance,mount.bow,shot,direction,mount.riderHeight/rig.spec.height);
    for (const rein of mount.reins) rein.rein.visible=seated && !mount.bow.visible;
  }

  function poseRefugeBow(T,mount,seated,direction) {
    const C=T.crossing;
    const holdAge=crossingAimActive(C.aim)?clock.now()-C.aim.started:0;
    const shot={...crossingShotMotion(T,holdAge),holdAge,
      brace:C.aim?smoothstep(holdAge,0,.105):1-smoothstep(T.t-C.shotAt,.12,.34)};
    poseMountBow(mount,seated,direction,shot,RIGS.find(r=>r.spec.crossingActor));
  }

  function renderMount(T,view,shot,aimDirection) {
    const {mount,field,shadow}=art;
    shadow.visible=false;
    if (!mount) return;
    const L=T.horseLevel,{run}=L;
    if (mount.actor.parent!==field) field.add(mount.actor);
    const age=L.cut?T.t-L.cut.at:0;
    if (L.cut || !view.riding) {
      const exit=smoothstep(age,1.10,1.38)*(1-smoothstep(age,2.39,2.68));
      const trot=smoothstep(age,horseRunsAt,7.67)*(1-smoothstep(age,9.15,9.49));
      run.elapsed=L.cut ? .38*Math.max(exit,trot) : 0;
      run.phase=(T.t*.64)%mount.gallop.getClip().duration;
      run.jumpTime=null;
    }
    mount.actor.visible=view.riding || view.horseRunning || L.phase==='bridge';
    const seated=view.riding && view.airSeat==null && (view.fallAge===null || view.fallAge<mountedFall.offSaddle);
    mount.riderPivot.visible=seated;
    const rig=art.models?.playerRig;
    run.x=view.mountX; run.distance=view.mountD;
    const floor = courseY(T,view.mountD)+view.mountLift, pitch = pathPitch(view.mountD,exitShift(T));
    const elapsed=view.horseRunning?.65:['eruption','pickup'].includes(L.phase)?0:run.elapsed;
    if (view.horseRunning) run.phase=(T.t*1.4)%mount.gallop.getClip().duration;
    // End the animation at hoof contact so a buffered jump can start there.
    const jumpEnd=mount.jump.getClip().duration*mountedJump.landingPhase;
    const jumpTime=run.jumpTime===null?null:run.jumpTime/mountedJump.duration*jumpEnd;
    if (mount.stance) restoreArcherStance(mount.stance);
    horseMount.renderRider({...run,jumpTime,jumpEnd,elapsed,yaw:view.mountYaw,floor,pitch,collapse:view.fallAge===null?null:view.fallAge*mountedFall.horseSpeed},mount);
    poseMountBow(mount,seated,aimDirection,shot,rig);
    shadow.visible=mount.actor.visible;
    shadow.position.set(view.mountX,floor+.045,-view.mountD);
    shadow.rotation.x = pitch;
    shadow.material.opacity=view.riding?.50:.42;
  }

  function render(T) {
    if (!renderer) return;
    const L=T.horseLevel,C=T.crossing;
    if (!L.preparing) {
      L.preparing=true;
      // Give the loading screen a paint before building the route and its models.
      requestAnimationFrame(()=>setTimeout(()=>{if (state===T) preload();},0));
    }
    if (!art?.mount || !art.finale) return;
    const view=actorsView(T);
    art.models ??= makeActors(art.field);
    drawSceneCamera(T,view);
    renderStorm(T,view);
    const onFoot=!view.riding && !L.cut && view.airSeat==null && view.disembark==null;
    const holdAge=C.aim && (onFoot || crossingAimActive(C.aim))?clock.now()-C.aim.started:0;
    const gait=onFoot?smoothstep(C.walkBlend,.08,.76):0;
    const shot={...crossingShotMotion(T,holdAge,gait),holdAge,
      brace:onFoot ? crossingBowSteer(C.aim,holdAge,T.t-C.shotAt)
        : C.aim?smoothstep(holdAge,0,.105):1-smoothstep(T.t-C.shotAt,.12,.34)};
    let aimDirection=null;
    if (C.death || L.cut) {
      shot.drawing=shot.shooting=shot.draw=shot.brace=0;
    } else {
      if (holdAge>0) {
        const target=crossingAimPoint(T,C.aim);
        playerBowTarget.set(WX(target.lx),target.h,WZ(target.d));
        aimDirection=playerBowDirection.subVectors(playerBowTarget,launchPoint(T,playerBowStart)).normalize();
      } else if (!C.aim && T.t-C.shotAt<.62) aimDirection=C.horseShotDirection;
      if (onFoot && aimDirection) shot.foot={side:C.aimStance,target:C.aim?playerBowTarget:null,gait,
        grounded:1-smoothstep(C.jumpBlend,0,.45)};
    }
    renderMount(T,view,shot,aimDirection);
    renderBridge(T);
    if (art.finale) {
      syncForestTiles(T,view.mountD);
      renderFinaleArt(T);
      renderLogFire(T,view.mountD);
    }
    renderDanger(T);
    if (art.models) {
      if (L.phase!=='bridge') prepareEagles(art.field,art.models);
      renderActors(T,art.models,view,shot,aimDirection);
    }
    renderer.render(art.field,camera);
    L.available=Boolean(art.models);
  }

  function draw(T) {
    const L=T.horseLevel,C=T.crossing;
    drawStormBolt();
    iconButton(BTN.pause.x,BTN.pause.y,'pause');
    iconButton(BTN.mute.x,BTN.mute.y,'mute');
    drawHearts(T);
    if (!L.available) {
      ctx.fillStyle='#151421';
      ctx.fillRect(0,70,W,H-70);
      const failed=art?.mountFailed||art?.courseFailed;
      const message=failed ? languageText('No se pudo cargar el recorrido','Could not load the route')
        : languageText('Cargando el recorrido…','Loading the route…');
      textO(message,CX,H*.48,24,'#ffdfaa');
      return;
    }
    let title, detail;
    if (C.death) title=T.lives?'Volviendo al sendero':'Fin del recorrido';
    else if (L.cut) {
      const age=T.t-L.cut.at;
      title=age<lookForRockAt?'EL CABALLO ES LIBRE':age<collapseAt?'¡UNA ROCA GIGANTE!':'EL PUENTE SE DERRUMBA';
      if (L.destroyed) detail='Sigue el camino de la derecha';
    } else if (L.phase==='bridge') {
      if (!guardsDefeated(L)) {
        const remaining=alive(L.guards).length;
        detail=metres(T)<3.4?'Avanza por el puente hacia la jaula':
          alive(L.guards).some(e=>e.attack&&!e.attack.fired)?'Esquiva las flechas de los orcos':
            `${languageText('Orcos guardianes','Orc guards')} · ${remaining}/${L.guards.length}`;
      } else if (L.unlocked<L.gems.length) detail=languageText(
        `Diamantes · ${L.unlocked}/${L.gems.length} · Rompe los rubíes de la jaula`,
        `Diamonds · ${L.unlocked}/${L.gems.length} · Break the cage rubies`);
      else if (art.mountFailed||art.courseFailed) detail='No se pudo preparar el sendero. Vuelve a entrar al nivel.';
    } else if (L.phase==='forest') {
      title='EL SENDERO DEL BOSQUE';
      const next=obstacles.find(log=>log.d>metres(T));
      detail=next&&next.d-metres(T)<6.1?'¡Salta o esquiva los troncos en llamas!':
        metres(T)<route.descentEnd?'Baja por el sendero de la derecha':'Guía al caballo por el sendero';
    } else if (L.phase==='eagles') {
      title='ÁGUILAS NEGRAS';
      const progress=`${L.birds.length-alive(L.birds).length}/${L.birds.length}`;
      detail=languageText(`${progress} derribadas · Dispara desde la silla`,`${progress} down · Shoot from the saddle`);
    } else if (L.phase==='meteors') {
      const remaining=alive(L.birds).length;
      title='ROCAS EN LLAMAS';
      const progress=`${L.birds.length-remaining}/${L.birds.length}`;
      detail=remaining?languageText(`Águilas · ${progress} · Sigue al galope`,`Eagles · ${progress} · Keep galloping`):
        'Inclina hacia delante para galopar más rápido';
    } else if (L.phase==='return') {
      title='DE VUELTA AL PUENTE';
    } else if (L.phase==='eruption') {
      title='¡EL VOLCÁN HA EXPLOTADO!';
    } else if (L.phase==='escape') {
      title='HUYE DE LA LAVA';
      detail='Salta los troncos y esquiva las rocas';
    } else if (L.phase==='pickup') {
      title='¡VIENE EL ÁGUILA GIGANTE!';
    } else if (L.phase==='flight') {
      title=`${languageText('DIAMANTES DE AGUA','WATER DIAMONDS')} · ${L.finale.quenched}/${waterCrystals.length}`;
      detail='Rompe los diamantes para enfriar la lava';
    } else if (L.phase==='landing') {
      title='EL AGUA APAGÓ LA LAVA';
    } else if (L.phase==='finalFight') {
      const remaining=alive(L.saplings).length;
      title=`${languageText('ÁRBOLES GUARDIANES','GUARDIAN TREES')} · ${remaining}/2`;
      detail='Esquiva las marcas de rocas y flechas de fuego';
    } else title='¡EL PUENTE ESTÁ LIBRE!';
    const hudOffset = hudTopOffset();
    if (title) textO(title,CX,104+hudOffset,23,'#ffe1a6');
    if (detail) textO(T.t<L.noticeUntil?L.notice:detail,CX,(title?137:104)+hudOffset,16.5,'#fff0ce');
    if (!L.cut && L.phase==='bridge') {
      for (const e of alive(L.guards)) {
        const [x,y]=sp(e.x/BWW,e.d/DZ,2.42);
        ctx.fillStyle='#28212b'; ctx.fillRect(x-20,y,40,5);
        ctx.fillStyle='#f09369'; ctx.fillRect(x-20,y,40*e.hp/e.maxHp,5);
      }
    }
    if (L.phase==='eagles'||L.phase==='meteors') for (const bird of alive(L.birds)) {
      drawBlackEagleHealth(bird.x/BWW,bird.d/DZ,bird.h,bird.hp,bird.maxHp);
    }
    if (L.phase==='flight') for (const e of L.finale.crystals.slice(L.finale.quenched,L.finale.quenched+2)) {
      const [x,y]=sp(e.x/BWW,e.d/DZ,e.h+2.5);
      if (x>0&&x<W&&y>154&&y<H) bar(x,y,54,e.hp/e.maxHp,'#82e3ff');
    }
    if (L.phase==='finalFight') for (const e of alive(L.saplings)) {
      if (!Number.isFinite(e.x)) continue;
      const [x,y]=sp(e.x/BWW,e.d/DZ,courseY(T,e.d)+3.75);
      ctx.fillStyle='#28212b';ctx.fillRect(x-24,y,48,5);
      ctx.fillStyle='#ff995f';ctx.fillRect(x-24,y,48*e.hp/e.maxHp,5);
    }
    drawFx();
    drawCrossingAim(C.aim);
  }
  return { initialize, canMove, canShoot, canSkip, skip, update, aim, render, draw, bowHeight,
    mountedJump, controls, footInput, advanceOnFoot, poseRefugeBow, restoreArcherStance, floor:d=>courseY(state,d) };
})();
