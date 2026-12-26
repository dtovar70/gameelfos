const refugeJourney = (() => {
  const { clamp, lerp, smoothstep, euclideanModulo } = THREE.MathUtils;
  const active = T => Boolean(T.refuge?.journey);
  const J = T => T.refuge.journey;
  const metres = T => T.crossing.d * DZ;
  const lane = T => WX(T.px);
  const moveTo = (T, x, d) => { T.px = x / BWW; T.crossing.d = d / DZ; };
  const say = (es, en) => languageText(es, en);
  const alive = a => a.filter(e => !e.dead);
  const isRide = R => R.phase === 'ride';
  const controlled = T => ['rescue','riders','approach','ride','gate','beyond','chase','roots'].includes(J(T).phase);
  const shootable = T => controlled(T) && J(T).phase !== 'chase' && J(T).phase !== 'beyond';
  const ridePace = 8.6, chasePace = 8.1, chaseTime = 40, hurdleStep = 8.6;
  const boardHeight = .60, chaseLead = 20;
  const logJumpHeight = 2.64, barricadeClearance = 1.79;
  const mountStart = .70, mountEnd = 2.62, dismountEnd = 2.68;
  const giantEntries = [1.12,1.55];
  const logTrigger = 9, logLead = 6.15, logRunAt = 6.13;
  const logTakeoffAt = logRunAt+1.32, logLandAt = logTakeoffAt+.68, revealTime = logLandAt+.36;
  const gateRushAt=4.13, gateKickAt=4.98, gateKickContact=.48, gateKickTime=1.02;
  const horseRevealTime = 2.64, chaseRespawn = 2.0;
  const riderEntries = [[-3.8,57],[3.7,62],[-1.52,68],[1.73,72]];
  const horseJumpTime=1.27, horseJumpHeight=1.48, horseClearance=1.35;
  const chaseRockFlight=1.29, chaseRockImpact=1.42;
  const chaseDebrisTime=.92, chaseFragmentsPerRock=9;
  const bridgeTileLength=24, chaseBackRows=6;
  const reunionBowStart=2.23, reunionStagger=[.16,.40,.02,.55], reunionWalkEnd=3.08;
  const reunionWalkSpan=reunionWalkEnd+Math.max(...reunionStagger);
  const logDepth = gate => gate.d + logTrigger + logLead;
  function chaseDistance(age) {
    const ramp = .72, takeoff = Math.min(age,ramp);
    return chasePace*(Math.max(0,age-ramp)+takeoff*takeoff/(2*ramp));
  }
  const cageClearance = .44;
  const warningYellow = 0xffcc33, strikeRed = 0xff4a42;
  const biteAt = 1.24;
  const labels = {
    rescue: ['Libera a las cuatro arqueras', 'Free the four archers'],
    riders: ['Derrota a los jinetes de hiena', 'Defeat the hyena riders'],
    horseReveal: ['Rodeando al caballo', 'Circling the horse'],
    approach: ['Acércate al caballo', 'Approach the horse'],
    ride: ['Esquiva las barricadas', 'Dodge the barricades'],
    gate: ['Rompe los diamantes rojos', 'Break the red diamonds'],
    beyond: ['Cruza el portón', 'Go through the gate'],
    chase: ['Salta las barricadas sobre el tronco', 'Jump over the barricades on the log'],
    roots: ['Activa los tres sellos del puente de raíces', 'Activate the three seals of the root bridge'],
  };
  const rayHit = new THREE.Vector3(), probe = new THREE.Sphere();
  const logFootprint=new THREE.Vector3(.54,0,.22);
  const logBarricadeBounds=new THREE.Box3(new THREE.Vector3(-2.24,-.1,-.79),new THREE.Vector3(2.16,1.49,.79)).expandByVector(logFootprint);
  const barricadeRay=new THREE.Ray(), barricadeEnd=new THREE.Vector3();
  const cameraTarget = new THREE.Vector3(), aimDirection = new THREE.Vector3();
  const groundHip = new THREE.Vector3(), saddleHip = new THREE.Vector3();
  const transferRotation = new THREE.Quaternion();
  const stirrupTarget = new THREE.Vector3(), liftKnee = new THREE.Vector3();
  const swingFoot = new THREE.Vector3();
  let art, artLoading, piecesLoading, mount, mountLoading;
  let chaseMusic, playingChase, refugeAudioLoading, preparedRiders=0, preparedHorse;
  const riderVoices=new Map();

  function gems(parent, offsets, size, front) {
    return crossingDiamonds(parent.d / DZ, parent.x / BWW, offsets, size, front)
      .map(gem => ({ ...gem, d: gem.d * DZ, x: WX(gem.lx), kind:'gem', parent, radius: size * 1.13 }));
  }
  function initialize(T) {
    moveTo(T, 0, 2);
    const cages = [[-3.18,12],[3.18,17],[-3.18,25],[3.18,30]].map(([x,d], index) => {
      const cage = { x, d, index, type:'cage', reward:'elves', prisoners:1, lx:x/BWW, openedAt:null, flash:0 };
      cage.locks = gems(cage, [[-.85,1.99],[.85,1.99],[-.85,.66],[.85,.66]], .26, 1.82);
      cage.diamonds = cage.locks;
      return cage;
    });
    T.refuge.rocks = [];
    T.refuge.journey = {
      phase:'rescue', phaseAt:0, cages, riders:[], fallenEagles:[], bird:null, birds:0, birdAt:118,
      horseAt:76, horseRun:{ x:0, distance:76, yaw:0, elapsed:0, phase:0, fromPhase:0, jumpTime:null, jumpQueuedUntil:-Infinity },
      rideStart:77, barriers:[], fieldIndex:0, bounce:[], grace:0, gate:null, prisms:[],
      seals:[], rootsAt:null, gap:null, rootStart:null, onLog:false, chaseAge:0,
    };
    checkpoint(T, 0, 2);
    prepareRefugeBosses();
    preload();
  }
  function preload() {
    if (!renderer) return;
    rescuedElves.preload();
    mountLoading ??= horseMount.getModels().then(async asset=>{
      await renderer.compileAsync(asset.actor,camera,world);
      mount=asset;
    }).catch(error=>{
      mountLoading=null;
      console.warn('Refuge horse', error);
    });
    if (!art) art = makeArt();
    artLoading ??= new THREE.GLTFLoader().parseAsync(glbBuffer(window.REFUGE_JOURNEY_GLB),'').then(({scene})=>{
      const source = name => {
        const node = scene.getObjectByName(name);
        if (!node) throw Error('Missing Blender asset '+name);
        return node;
      };
      const barricade=source('Barricada');
      logBarricadeBounds.setFromObject(barricade).expandByVector(logFootprint);
      for (const group of art.barricades) group.add(barricade.clone());
      art.log.add(source('Tronco').clone());
      art.roots.add(source('Raices').clone());
      art.fracture.add(source('Derrumbe').clone());
      art.lip.add(source('Borde').clone());
      art.nearLip.add(source('Borde').clone());
      for (const pedestal of art.pedestals) pedestal.add(source('Pedestal_del_prisma').clone());
      art.meeting.add(source('Arco_de_las_guardianas').clone());
      for (const beam of art.fracture.children[0].children) {
        if (!beam.name.startsWith('Dovela_')) continue;
        art.slabs.push({ beam, position:beam.position.clone() });
      }
      for (const group of [...art.barricades, ...art.pedestals, art.log, art.roots, art.fracture, art.lip, art.nearLip, art.meeting])
        group.traverse(o=>{if(o.isMesh) o.receiveShadow=true;});
    }).catch(error=>{artLoading=null; console.warn('Refuge route art',error);});
    piecesLoading ??= new THREE.GLTFLoader().parseAsync(glbBuffer(window.REFUGE_BROKEN_LOG_GLB),'').then(({scene})=>{
      art.logPieces.add(scene);
      art.pieces = ['Mitad_delantera','Mitad_trasera'].map(name=>scene.getObjectByName(name));
      if (art.pieces.some(piece=>!piece)) throw Error('Missing fractured log pieces');
      return renderer.compileAsync(scene,camera,world);
    }).catch(error=>{piecesLoading=null; console.warn('Refuge broken log',error);});
  }
  function preloadAudio() {
    if (!audio) return;
    if (!chaseMusic) {
      chaseMusic=new Audio('assets/audio/refuge_chase.wav');
      chaseMusic.loop=true;
      chaseMusic.preload='auto';
    }
    refugeAudioLoading ??= fetch('assets/audio/refuge_rider_growl.wav').then(response=>response.arrayBuffer())
      .then(bytes=>audio.ac.decodeAudioData(bytes)).then(clip=>{audio.clips.refugeRiderGrowl=clip;})
      .catch(error=>{refugeAudioLoading=null;console.warn('Refuge rider growl',error);});
  }
  function updateAudio(T) {
    if (!chaseMusic) return;
    const playing=active(T)&&scene==='crossing'&&!T.end&&!muted&&!document.hidden;
    const riders=playing&&J(T).phase==='riders'&&!T.crossing.death ? J(T).riders : [];
    for(const [rider,stop] of riderVoices) {
      if(!rider.dead&&riders.includes(rider)) continue;
      stop();
      riderVoices.delete(rider);
      rider.nextGrowl=0;
    }
    const chasing=playing&&J(T).phase==='chase';
    if (!chasing || muted || document.hidden) {
      if (playingChase) chaseMusic.pause();
      playingChase=false;
      return;
    }
    chaseMusic.volume=tune.volume*(T.crossing.death ? .20 : .44);
    if (playingChase) return;
    playingChase=true;
    chaseMusic.currentTime=J(T).chaseAge%16;
    chaseMusic.play().catch(error=>{
      if (error.name!=='AbortError' && error.name!=='NotAllowedError') console.warn('Refuge chase music',error);
    });
  }
  function prepareRiders(T) {
    if (!active(T) || J(T).phase!=='rescue') return [];
    if (mount && preparedHorse!==mount) {
      preparedHorse=mount;
      art.field.add(mount.actor);
      mount.actor.position.set(0,-40,-24);
      mount.riderPivot.visible=true;
      mount.actor.visible=true;
      return [mount.actor];
    }
    if (!animalMovePoses.run || !animalMovePoses.bite || !IM.hyenaRider.userData.rider) return [];
    const run=animalMovePoses.run, bite=animalMovePoses.bite;
    if (preparedRiders>run.length+bite.length) return [];
    const index=preparedRiders++;
    const meshes=index===0 ? [IM.hyenaRider] :
      index<=run.length ? run[index-1].meshes : bite[index-run.length-1].meshes;
    for(const mesh of meshes) {
      if (index<=1 || index===run.length+1) prepareOpeningMaterial(mesh);
      mesh.setMatrixAt(0,hiddenOpeningInstance);
      uploadActiveRange(mesh.instanceMatrix,1);
      mesh.count=1;
      mesh.visible=true;
    }
    return meshes;
  }
  function phase(T, name) {
    const R = J(T);
    R.phase=name;
    R.phaseAt=T.t;
    T.arrows.length=0;
    R.bounce.length=0;
    events.push({ refugeJourney:name, d:metres(T), t:T.t });
  }
  function checkpoint(T, x=lane(T), d=metres(T)) {
    J(T).safe={ x,d,chaseAge:J(T).chaseAge };
  }
  function hurt(T, message) {
    if (T.t < J(T).grace || T.crossing.death || T.end) return;
    loseCrossingLife(T, message);
    const R=J(T);
    if (R.phase==='chase' && T.crossing.death) {
      R.logBreak={x:lane(T),d:metres(T),lift:T.crossing.lift*.90,at:T.t};
      playCombat('splinter',.98,0,'splinter',.62);
      playCombat('woodCreak',.81,.04,'wood',.66);
      const [x,y]=sp(T.px,T.crossing.d,R.logBreak.lift+.42);
      burst(x,y,29,'#dec29c',224,.65,2.9,'shard');
      events.push({refugeLogBroken:true,t:T.t});
    }
  }
  function respawn(T) {
    const C=T.crossing, R=J(T), { x,d,chaseAge }=R.safe;
    const exhausted = T.lives === 0;
    if (exhausted) T.lives=LEVEL_LIVES;
    refugeChapter.spend(T);
    C.safeD=d/DZ;
    C.safeLx=x/BWW;
    respawnCrossing(T);
    R.chaseAge=chaseAge;
    if (R.phase==='chase') {
      C.yaw=0;
      R.logBreak=null;
      T.refuge.rocks.length=0;
      R.nextThrow=R.chaseAge+2.1;
      for(const [i,e] of R.giants.entries()) {
        e.swing=null;
        e.d=(R.chaseAge===0 ? R.chaseFormation[i] : d-20.5-i*2.6)/DZ;
      }
    }
    R.grace=T.t+1.55;
    R.horseRun.jumpTime=null;
    R.horseRun.jumpQueuedUntil=-Infinity;
    if (R.phase==='ride' || R.phase==='chase') {
      const first=R.phase==='ride'?R.rideStart+13:R.chaseStart+chaseLead;
      R.fieldIndex=Math.max(0,Math.ceil((d-first)/hurdleStep));
      R.barriers.length=0;
    }
    R.bounce.length=0;
    for (const e of R.riders) { e.attack=null; e.next=T.t+1.9+e.index*.67; }
    if (R.bird) { R.bird.dive=null; R.bird.next=T.t+2.1; }
    events.push({ refugeCheckpoint:R.phase, lives:T.lives, exhausted, t:T.t });
  }
  const targetDepth = e => e.zDepth ?? e.d;
  function intact(e) { return e.hitAt === null; }
  function targets(T) {
    const R=J(T);
    switch (R.phase) {
      case 'rescue': return R.cages.flatMap(e=>e.locks.filter(intact));
      case 'riders': return alive(R.riders);
      case 'ride': return R.bird && !R.bird.dead ? [R.bird] : [];
      case 'gate': return R.prisms.every(e=>e.dead) ? R.gate.locks.filter(intact) : alive(R.prisms);
      case 'roots': return R.seals.filter(intact);
      default: return [];
    }
  }
  function aim(T, ray) {
    let closest=57, target=null;
    for (const e of targets(T)) {
      probe.center.set(e.x, e.h, -targetDepth(e));
      probe.radius=e.radius+.11;
      if (!ray.intersectSphere(probe,rayHit)) continue;
      const distance=ray.origin.distanceTo(rayHit);
      if (distance>=closest) continue;
      closest=distance; target=e;
    }
    if (target) return {lx:target.x/BWW,d:targetDepth(target)/DZ,h:target.h,refugeTarget:target};
    ray.at(closest,rayHit);
    return {lx:rayHit.x/BWW,d:-rayHit.z/DZ,h:rayHit.y};
  }
  function shoot(T, requested) {
    const C=T.crossing, depth=metres(T);
    if (!requested || !shootable(T) || C.aim || T.t-C.shotAt<.30 || T.arrows.length>=18) return;
    if (requested!==true && requested.d*DZ<depth-.3) return;
    fireCrossingArrow(T,requested);
    const arrow=T.arrows.at(-1);
    arrow.expiresAt=T.t+clamp(arrow.remaining+.12,1.25,2.7);
  }
  function hit(T,e,arrow) {
    const R=J(T), { x,h }=e, d=targetDepth(e), [sx,sy]=sp(x/BWW,d/DZ,h);
    if (e.kind==='prism' && isYellow(e,T.t)) {
      const x0=lane(T), d0=metres(T);
      const distance=Math.hypot(x0-x,d0-d);
      const duration=clamp(distance/20,.77,1.60);
      const reflected={ x,d,h,x0,d0,at:T.t,until:T.t+duration,duration,arrow };
      R.bounce.push(reflected);
      arrow.reflected=true;
      arrow.target=null;
      sfx('runeBad');
      events.push({ refugePrism:'reflected', index:e.index, t:T.t });
      return;
    }
    burst(sx,sy, e.kind==='gem'?12:8, e.kind==='prism'?'#ff9474':'#ffcf89',178,.38,2.65,'shard');
    if (e.refugeRider || e.kind==='forestEagle') {
      e.hp--;
      e.flash=.125;
      playCombat('wood',.43,0,'splinter',.95);
      if (e.hp>0) return;
      if (e.refugeRider) {
        killEnt(e,false);
        events.push({refugeRiderDefeated:e.index+1,t:T.t});
      } else {
        e.dead=true; e.deathAt=T.t;
        R.fallenEagles.push(e);
        R.birds++;
        if (R.birds===1) {
          R.birdAt=Math.max(163,metres(T)+52);
          checkpoint(T,0,metres(T)+2);
        }
        events.push({refugeEagleDefeated:R.birds,t:T.t});
      }
      return;
    }
    if (e.kind==='prism') {
      e.dead=true;
      if (R.prisms.every(prism=>prism.dead)) R.gate.prismsClearedAt=T.t;
      sfx('fortressGem');
      events.push({ refugePrism:'broken', index:e.index, t:T.t });
      return;
    }
    e.hitAt=T.t;
    sfx('fortressGem');
    const parent=e.parent;
    if (!parent || parent.locks.some(intact)) return;
    parent.openedAt=T.t;
    if (parent.type==='cage') {
      sfx('archersJoin');
      events.push({refugeArcherFreed:parent.index+1,t:T.t});
    } else {
      sfx('fortressPortcullis');
      shake(3,.36);
      events.push({refugeGateOpened:6,t:T.t});
    }
  }
  function arrows(T,dt) {
    const R=J(T), candidates=targets(T);
    for (const a of T.arrows) {
      if (a.reflected || a.dead) continue;
      const px=WX(a.lx), y=a.h, pz=a.d*DZ;
      a.lx+=a.vlx*dt; a.h+=a.vh*dt; a.d+=a.vd*dt;
      const dx=WX(a.lx)-px, dy=a.h-y, dz=a.d*DZ-pz, length=dx*dx+dy*dy+dz*dz;
      let first=null, before=Infinity;
      for (const e of candidates) {
        if (!a.target || e.dead || e.hitAt!=null) continue;
        if ((e.kind==='gem' || e.kind==='prism') && a.target.refugeTarget!==e) continue;
        const { x,h }=e, d=targetDepth(e);
        const u=clamp(((x-px)*dx+(h-y)*dy+(d-pz)*dz)/Math.max(.00001,length),0,1);
        if (u>=before || Math.hypot(x-px-dx*u,h-y-dy*u,d-pz-dz*u)>e.radius) continue;
        before=u; first=e;
      }
      if (first) {
        hit(T,first,a);
        if (!a.reflected) a.dead=true;
      } else if (T.t>=a.expiresAt || a.h<-.30) a.dead=true;
    }
    R.bounce=R.bounce.filter(reflected=>{
      const {x,d,h,x0,d0,at,until,duration,arrow}=reflected, p=clamp((T.t-at)/duration,0,1);
      arrow.lx=lerp(x,x0,p)/BWW; arrow.d=lerp(d,d0,p)/DZ;
      arrow.h=lerp(h,.10,p)+2.12*4*p*(1-p);
      arrow.vlx=(x0-x)/(BWW*duration); arrow.vd=(d0-d)/(DZ*duration);
      arrow.vh=(.10-h+8.48*(1-2*p))/duration;
      if (T.t<until) return true;
      arrow.dead=true;
      const [sx,sy]=sp(x0/BWW,d0/DZ,.18);
      burst(sx,sy,10,'#ffe17d',160,.29,2.15,'shard');
      if (Math.hypot(x0-lane(T),d0-metres(T))<1.05 && T.crossing.lift<.64)
        hurt(T,say('Te alcanzó tu flecha reflejada','Your reflected arrow hit you'));
      events.push({refugeReflectedArrowLanded:true,t:T.t});
      return false;
    });
    T.arrows=T.arrows.filter(a=>!a.dead);
  }

  function riders(T,dt) {
    const R=J(T), depth=metres(T);
    const index=R.riders.length;
    if (index<riderEntries.length && T.t-R.phaseAt>=index*.50) {
      const [x,d]=riderEntries[index], e=spawnOrc('wolf',x/BWW);
      const entryX=clamp(x*1.36,-BWW+.36,BWW-.36), entryD=d+7.5;
      R.riders.push(Object.assign(e,{lx:entryX/BWW,x:entryX,d:entryD/DZ,zDepth:entryD,h:1.73,radius:1.18,refugeRider:true,
        hp:3,max:3,lane:x,index,runMoving:true,next:T.t+1.65+index*.85,nextGrowl:T.t+.23,attack:null,yaw:0}));
    }
    for (const e of alive(R.riders)) {
      e.flash=Math.max(0,e.flash-dt);
      const retreat=e.zDepth>depth+12;
      if (!e.attack && T.t>=e.next && e.zDepth-depth<21 && !R.riders.some(r=>r.attack))
        e.attack={ at:T.t,x:lane(T),d:depth,fromX:e.x,fromD:e.zDepth,struck:false };
      const attack=e.attack;
      if(T.t>=e.nextGrowl && audio?.clips.refugeRiderGrowl && soundAllowed('refugeHyena'+e.index,0)) {
        const range=Math.hypot(e.x-lane(T),e.zDepth-depth);
        const volume=(attack ? .86 : .72)*lerp(1,.55,smoothstep(range,7,32))/Math.sqrt(1+index*.28);
        riderVoices.get(e)?.();
        riderVoices.set(e,playSample(audio.clips.refugeRiderGrowl,volume,0,[.78,.86,.73,.93][e.index],1.94));
        e.nextGrowl=T.t+1.98+e.index*.14;
        events.push({refugeHyenaGrowl:e.index,attacking:Boolean(attack),t:T.t});
      }
      let x,d;
      if (attack) {
        const age=T.t-attack.at, sprint=smoothstep(age,.61,1.25), loop=smoothstep(age,1.32,2.65);
        x=lerp(lerp(attack.fromX,attack.x,sprint),e.lane,loop);
        d=lerp(lerp(attack.fromD,attack.d+.10,sprint),depth+14.5,loop);
        if (!attack.struck && age>=biteAt) {
          attack.struck=true;
          if (soundAllowed('refugeHyenaBite',.15)) {
            playCombat('body',.34,0,'body',1.39);
            playCombat('splinter',.23,.016,'splinter',1.45);
          }
          events.push({refugeHyenaBite:e.index,t:T.t});
          if (Math.hypot(lane(T)-attack.x,depth-attack.d)<1.37 && T.crossing.lift<.81)
            hurt(T,say('Un jinete alcanzó a la arquera','A rider hit the archer'));
        }
        if (age>=2.65) { e.attack=null; e.next=T.t+2.1+e.index*.47; }
      } else {
        x=lerp(e.x,e.lane+.45*Math.sin(T.t*1.48+e.index),Math.min(dt*2,1));
        d=retreat ? Math.max(depth+12,e.zDepth-3.74*dt) : lerp(e.zDepth,depth+12,Math.min(dt*1.4,1));
      }
      const travelled=Math.hypot(x-e.x,d-e.zDepth);
      const yaw=clamp(Math.atan2(lane(T)-x,Math.max(2.7,d-depth)),-.93,.93);
      e.yaw=lerp(e.yaw,yaw,1-Math.exp(-dt*9));
      e.runDistance+=travelled;
      e.ph+=dt*1.16;
      Object.assign(e,{x,zDepth:d,lx:x/BWW,d:d/DZ});
    }
  }
  function spawnBird(T) {
    const R=J(T), d=metres(T)+14;
    const e={kind:'forestEagle',type:'eagle',index:R.birds,x:R.birds?2.2:-2.2,lx:0,d:d/DZ,zDepth:d,h:3.25,
      hp:3,max:3,flash:0,radius:1.06,spawnedAt:T.t,next:T.t+2.55,dive:null,bank:0,pitch:0,yaw:0};
    T.ents.push(e);
    R.bird=e;
    events.push({refugeBlackEagle:R.birds+1,t:T.t});
  }
  function eagle(T,dt) {
    const R=J(T), e=R.bird, depth=metres(T);
    if (!e || e.dead) return;
    e.flash=Math.max(0,e.flash-dt);
    if (!e.dive && T.t>=Math.max(e.next,R.grace)) {
      e.dive={ at:T.t,x:lane(T),d:depth+ridePace*1.26,fx:e.x,fd:e.zDepth,fh:e.h,hit:false };
      sfx('eagleCry');
    }
    const a=e.dive;
    if (a) {
      const age=T.t-a.at, dive=smoothstep(age,.43,1.26), climb=smoothstep(age,1.28,2.12);
      e.x=lerp(a.fx,a.x,dive)+climb*(e.index?2:-2);
      e.zDepth=lerp(a.fd,a.d,dive)+climb*20;
      e.h=lerp(a.fh,2.15,dive)+climb*2.12;
      e.pitch=.57*(smoothstep(age,.35,.73)-smoothstep(age,1.23,1.37))-.57*(smoothstep(age,1.33,1.47)-climb);
      if (!a.hit && age>=1.26) {
        a.hit=true;
        if (Math.hypot(lane(T)-a.x,depth-a.d)<1.50)
          hurt(T,say('El águila alcanzó al caballo','The eagle hit the horse'));
      }
      if (age>=2.12) {e.dive=null;e.next=T.t+3.1;}
    } else {
      const p=Math.min(1,dt*3.9), wave=T.t*1.45+e.index*2.05;
      e.x=lerp(e.x,Math.sin(wave)*2.61,p);
      e.zDepth=lerp(e.zDepth,depth+13+2*Math.cos(wave),p);
      e.h=lerp(e.h,3.68+.49*Math.sin(wave),p);
      e.pitch=lerp(e.pitch,0,p);
    }
    e.lx=e.x/BWW; e.d=e.zDepth/DZ; e.bank=Math.cos(T.t*2.2)*.25;
  }
  function nextBarricades(T,d,start,finish) {
    const R=J(T);
    const pattern=[-1,1,-1,0,1,-1,1,0,1,-1,1,-1];
    let next=start+R.fieldIndex*hurdleStep;
    while (next<Math.min(d+46,finish)) {
      const i=R.fieldIndex++, side=pattern[i%pattern.length];
      const railInset=R.phase==='ride'?1.96:2.12;
      const x=side ? side*(BWW-railInset+(i%3)*.10) : .23*Math.sin(i);
      R.barriers.push({x,d:next,angle:side*.14+Math.sin(i)*.11,hit:false});
      next=start+R.fieldIndex*hurdleStep;
    }
    R.barriers=R.barriers.filter(b=>b.d>d-34);
  }
  function checkBarricades(T,prior,d,jump) {
    for (const hurdle of J(T).barriers) {
      if (prior>hurdle.d || d<hurdle.d || hurdle.hit) continue;
      hurdle.hit=true;
      if (Math.abs(lane(T)-hurdle.x)>2.03) continue;
      if (jump) { events.push({ refugeBarricadeJump:true,t:T.t }); continue; }
      if (T.t<J(T).grace) continue;
      hurt(T,say('Chocaste contra una barricada','You hit a barricade'));
      return;
    }
  }
  function checkLogBarricades(T,oldX,oldDepth,jump) {
    const R=J(T),x=lane(T),d=metres(T);
    for(const hurdle of R.barriers) {
      if(hurdle.hit || d<hurdle.d-1.8 || oldDepth>hurdle.d+1.8) continue;
      const sin=Math.sin(hurdle.angle??0),cos=Math.cos(hurdle.angle??0);
      function local(point,x,d) {
        const dx=x-hurdle.x, dz=hurdle.d-d;
        point.set(dx*cos-dz*sin,0,dx*sin+dz*cos);
      }
      local(barricadeRay.origin,oldX,oldDepth);
      local(barricadeEnd,x,d);
      barricadeRay.direction.subVectors(barricadeEnd,barricadeRay.origin);
      const travel=barricadeRay.direction.length();
      if(!logBarricadeBounds.containsPoint(barricadeRay.origin)) {
        if(travel<.00001) continue;
        barricadeRay.direction.divideScalar(travel);
        const contact=barricadeRay.intersectBox(logBarricadeBounds,rayHit);
        if(!contact || contact.distanceTo(barricadeRay.origin)>travel) continue;
      }
      if(jump) {
        if(!hurdle.jumping) events.push({refugeBarricadeJump:true,t:T.t});
        hurdle.jumping=true;
      } else if(T.t>=R.grace) {
        hurdle.hit=true;
        hurt(T,say('Chocaste contra una barricada','You hit a barricade'));
        return;
      }
    }
  }
  function gallop(T,dt,action,side,forward) {
    const C=T.crossing,R=J(T), run=R.horseRun, d=metres(T), x=lane(T);
    const n=d+dt*(ridePace+Math.max(forward,0)*.85);
    const steer=clamp(x+side*dt*5.75,-BWW+.65,BWW-.65);
    moveTo(T,steer,n);
    const { landingPhase, buffer }=horseLevel.mountedJump;
    if (R.exitRide && n>=R.exitRide) run.jumpQueuedUntil=-Infinity;
    else if (action) run.jumpQueuedUntil=T.t+buffer;
    if (run.jumpTime!==null) {
      run.jumpTime+=dt;
      if (run.jumpTime>=horseJumpTime) {
        run.jumpTime=null;
        run.phase=(mount?.gallop.getClip().duration??1)*.36;
      }
    }
    if (run.jumpTime===null && T.t<=run.jumpQueuedUntil) {
      run.jumpTime=0;
      run.fromPhase=run.phase;
      run.jumpQueuedUntil=-Infinity;
    }
    const p=run.jumpTime===null?0:run.jumpTime/horseJumpTime*landingPhase;
    C.lift=horseJumpHeight*smoothstep(p,.10,.25)*(1-smoothstep(p,.62,landingPhase));
    run.phase=(run.phase+(n-d)/4.45)%(mount?.gallop.getClip().duration??1);
    run.elapsed=Math.min(.65,run.elapsed+dt);
    run.yaw=lerp(run.yaw,clamp(-Math.atan2(steer-x,n-d),-.70,.70),Math.min(1,dt*7));
    C.yaw=run.yaw;
    nextBarricades(T,n,R.rideStart+13,Infinity);
    checkBarricades(T,d,n,C.lift>=horseClearance);
    if (C.death) return;
    if ((!R.bird || R.bird.dead) && R.birds<2 && n>=R.birdAt) spawnBird(T);
    if (R.bird) eagle(T,dt);
    if (C.death) return;
    if (R.birds===2 && !R.exitRide) {
      R.exitRide=Math.max(n+19,190);
      planGate(T,R.exitRide);
      checkpoint(T,0,n+2);
    }
    if (R.exitRide && n>=R.exitRide && run.jumpTime===null) {
      const stepSide=steer < .25 ? 1 : -1;
      R.cut={d:n,x:steer,yaw:run.yaw,side:stepSide};
      R.horseExit={...R.cut,at:T.t};
      R.horseAt=n;
      moveTo(T,steer,n);
      phase(T,'dismount');
    }
  }
  function isYellow(e,t) { return euclideanModulo(t-e.started+e.index*.61,3.1)<1.62; }
  function planGate(T,d) {
    const R=J(T);
    R.prisms=[[-3.06,23],[2.96,30],[0,37]].map(([x,along],index)=>({
      kind:'prism',x,d:d+along,h:1.96,radius:.50,index,started:T.t,dead:false,
    }));
    const gate={type:'gate',x:0,d:d+45,openedAt:null};
    const sockets=[[-3.00,1.17],[-3.00,2.57],[3.00,1.17],[3.00,2.57],[0,.60],[0,3.27]];
    gate.locks=gems(gate,sockets,.32,.72);
    R.gate=gate;
  }
  function startChase(T) {
    const R=J(T), C=T.crossing, d=metres(T);
    R.chaseStart=logDepth(R.gate);
    R.gap=R.chaseStart+chaseDistance(chaseTime)+3.1;
    R.rootStart=R.gap+26;
    R.chaseAge=0;
    R.fieldIndex=0;
    R.barriers.length=0;
    R.giants=[];
    R.thrower=0;
    R.nextThrow=2.05;
    R.cut={x:lane(T),d,yaw:C.yaw};
    Object.assign(C,{walkBlend:0,runBlend:0,backBlend:0,strafeBlend:0,diagonalBlend:0,lift:0,
      jumpAge:null,jumpBlend:0,jumpRunning:false,lean:0});
    phase(T,'turn');
    checkpoint(T,0,R.chaseStart);
  }
  function callGiants(T, index, distant) {
    playCyclopsRoar(distant ? .59 : .87);
    events.push({refugeGiantCall:index+1,distant,t:T.t});
  }
  function revealGiants(T,dt,age) {
    const R=J(T);
    for (const [i,entry] of giantEntries.entries()) {
      if (age<entry) continue;
      if (!R.giants[i]) {
        const stride=i*1.53;
        const e={type:'boss',kind:'cyclops',refugeBoss:true,refugeSlot:i+1,
          lx:((i?2.43:-2.43)+.64*Math.sin(stride*.69))/BWW,
          d:(R.cut.d-20.5-i*2.6+2.1*Math.sin(stride*.66))/DZ,
          yaw:Math.PI,walkPhase:i*.27,healthHeight:CYCLOPS_HEIGHTS[i+1],hp:1,max:1,hw:.29,dep:8,flash:0,roar:{age:0}};
        e.revealD=e.d*DZ;
        T.ents.push(e);
        R.giants.push(e);
        events.push({refugeGiantAppeared:i+1,t:T.t});
      }
      const e=R.giants[i];
      if (!e.roar) continue;
      if (e.roar.age<BOSS_ROAR.sound && e.roar.age+dt>=BOSS_ROAR.sound) callGiants(T,i,false);
      e.roar.age+=dt;
      if (e.roar.age>=BOSS_ROAR.finish) e.roar=null;
    }
    if(age>=gateRushAt) advanceGateBreak(T,age);
    animateLogMount(T,dt,age);
  }
  function advanceGateBreak(T,age) {
    const R=J(T),gate=R.gate,[first,second]=R.giants;
    const [footX,,footZ]=CYCLOPS_MOTION.kickPoint;
    const setDepth=(actor,depth)=>{
      actor.walkPhase+=Math.max(0,depth-actor.d*DZ)/(CYCLOPS_MOTION.walkStride*actor.healthHeight);
      actor.d=depth/DZ;
    };
    const advance=smoothstep(age,gateRushAt,gateKickAt);
    const plant=gate.d-footZ*first.healthHeight-.12;
    const strike=age-gateKickAt;
    const pursuit=Math.max(0,strike-gateKickTime)*4.25;
    setDepth(first,lerp(first.revealD,plant,advance)+pursuit);
    setDepth(second,lerp(second.revealD,gate.d-5.64,advance)+pursuit*.93);
    if(strike>=0 && strike<gateKickTime) {
      first.meleeKick={age:strike,contact:gateKickContact,duration:gateKickTime};
    } else first.meleeKick=null;
    if(strike>=gateKickContact && gate.brokenAt===undefined) {
      gate.brokenAt=T.t;
      const impact=first.lx-footX*first.healthHeight/BWW;
      const [x,y]=sp(impact,gate.d/DZ,CYCLOPS_MOTION.kickPoint[1]*first.healthHeight);
      burst(x,y,33,'#d5c2aa',295,.68,2.6,'shard');
      const [topX,topY]=sp(impact,gate.d/DZ,3.82);
      burst(topX,topY,26,'#a79da1',258,.73,2.45,'shard');
      kickDust(impact,gate.d/DZ,2.95);
      playCombat('stoneCrash',1.07,0,'ogreFall',.76);
      playCombat('splinter',.72,.035,'armour',.76);
      shake(7.6,.49);
      events.push({refugeGateBroken:'kick',supports:true,slot:first.refugeSlot,t:T.t});
    }
  }
  function animateLogMount(T,dt,age) {
    const R=J(T), C=T.crossing, cut=R.cut;
    const runway=R.chaseStart-1.62;
    const run=clamp((age-logRunAt)/(logTakeoffAt-logRunAt),0,1);
    const progress=run*run*(2-run);
    const leap=clamp((age-logTakeoffAt)/(logLandAt-logTakeoffAt),0,1);
    const x=lerp(cut.x,0,progress), d=lerp(cut.d,runway,progress)+leap*(R.chaseStart-runway);
    if(age<logTakeoffAt)C.stride+=Math.hypot(x-lane(T),d-metres(T))/FORTRESS_CROSSING.runStride;
    moveTo(T,x,d);
    const glance=lerp(cut.yaw,cut.x<0?-Math.PI:Math.PI,smoothstep(age,.22,1.36));
    const heading=Math.atan2(cut.x,runway-cut.d);
    C.yaw=lerp(glance,heading,smoothstep(age,logRunAt-.55,logRunAt+.16))*(1-smoothstep(age,logTakeoffAt-.19,logLandAt));
    C.walkBlend=smoothstep(age,logRunAt,logRunAt+.24)*(1-smoothstep(leap,0,.18));
    C.runBlend=smoothstep(age,logRunAt,logRunAt+.30);
    const preparing=smoothstep(age,logTakeoffAt-.13,logTakeoffAt);
    C.jumpBlend=smoothstep(age,logTakeoffAt-.13,logTakeoffAt+.08);
    C.jumpRunning=C.jumpBlend>0;
    C.jumpAge=C.jumpRunning ? .14*preparing+.66*leap : null;
    C.lift=age<logLandAt ? boardHeight*leap+4*leap*(1-leap)*1.04 : 0;
    if(age>=logTakeoffAt && age-dt<logTakeoffAt)sfx('crossingJump');
    if(age>=logLandAt && !R.onLog) {
      R.onLog=true;
      playCombat('footfall',.52,0,'wood',.89);
      playCombat('woodCreak',.48,.02,'splinter',.85);
      shake(2.8,.22);
      events.push({refugeLogMounted:true,t:T.t,d});
    }
    if (age>=revealTime) {
      Object.assign(C,{walkBlend:0,runBlend:0,jumpAge:null,jumpBlend:0,jumpRunning:false});
      R.chaseFormation=R.giants.map(e=>e.d*DZ);
      phase(T,'chase');
    }
  }
  function chase(T,dt,action,side) {
    const C=T.crossing,R=J(T),d=metres(T),x=lane(T);
    R.chaseAge=Math.min(chaseTime,R.chaseAge+dt);
    const n=R.chaseStart+chaseDistance(R.chaseAge);
    moveTo(T,clamp(x-side*dt*6.0,-BWW+.61,BWW-.61),n);
    C.lean=lerp(C.lean,side,Math.min(dt*10,1));
    const jump=advanceCrossingJump(T,dt,action);
    C.lift=jump.lift*logJumpHeight/.91;
    nextBarricades(T,n,R.chaseStart+chaseLead,R.gap-6);
    checkLogBarricades(T,x,d,C.lift>=barricadeClearance);
    if (C.death) return;
    advancePursuers(T,dt,n);
    if (C.death) return;
    if (Math.floor((R.chaseAge+.001)/10)>Math.floor((R.safe.chaseAge+.001)/10))
      checkpoint(T,0,n);
    if (R.chaseAge>=chaseTime-1e-6) {
      R.chaseAge=chaseTime;
      R.logBreak={x:lane(T),d:n,lift:C.lift*.90,at:T.t};
      R.onLog=false;
      C.shieldBreak={...R.logBreak,d:C.d,floor:0,explode:true,wood:true};
      const landing=R.gap+8.8;
      startBoardDismount(T,C.d,landing-n,boardHeight+R.logBreak.lift);
      sfx('shieldBurst');
      playCombat('splinter',.86,.035,'wood',.75);
      T.refuge.rocks.length=0;
      for(const e of R.giants)e.swing=null;
      phase(T,'collapse');
      events.push({refugeLogLaunch:true,t:T.t});
    }
  }
  function advancePursuers(T,dt,depth) {
    const R=J(T), rocks=T.refuge.rocks;
    const {releaseAt,throwTime,releasePoint}=CYCLOPS_MOTION;
    for(const [i,e] of R.giants.entries()) {
      const attack=e.swing;
      if(attack) {
        const before=attack.age;
        attack.age+=dt;
        if(before<releaseAt && attack.age>=releaseAt) {
          const [x,y,z]=releasePoint.map(offset=>offset*e.healthHeight);
          rocks.push({from:{x:WX(e.lx)-x,y,z:WZ(e.d)-z},lx:attack.lx,d:attack.d,
            age:0,flight:chaseRockFlight,radius:.83,seed:i+.24,chase:true,slot:e.refugeSlot});
          playRockThrow(.94,1+i*.065);
          events.push({refugeChaseRock:'launched',slot:e.refugeSlot,t:T.t});
        }
        if(attack.age>=throwTime) {
          e.swing=null;
          R.thrower=1-i;
          R.nextThrow=R.chaseAge+.36;
        }
        continue;
      }
      const pace=R.chaseAge*2.24+i*1.53;
      const join=smoothstep(R.chaseAge,0,5.75);
      const target=depth+lerp(R.chaseFormation[i]-R.chaseStart,-20.5-i*2.6,join)+join*2.1*Math.sin(pace*.66);
      const travel=clamp(target-e.d*DZ,0,dt*15.6);
      e.d+=travel/DZ;
      e.lx=((i?2.43:-2.43)+.64*Math.sin(pace*.69))/BWW;
      e.walkPhase+=travel/(CYCLOPS_MOTION.walkStride*e.healthHeight);
      if(i!==R.thrower || R.chaseAge<R.nextThrow || R.chaseAge>chaseTime-3.0 || depth-e.d*DZ>32) continue;
      const impactAge=Math.min(chaseTime,R.chaseAge+releaseAt+chaseRockFlight);
      e.swing={cyclops:true,age:0,lx:lane(T)/BWW,d:(R.chaseStart+chaseDistance(impactAge))/DZ};
      events.push({refugeChaseRock:'winding',slot:e.refugeSlot,lx:e.swing.lx,d:e.swing.d,t:T.t});
    }
    for(const rock of rocks) {
      rock.age+=dt;
      if(rock.landed || rock.age<rock.flight) continue;
      rock.landed=true;
      const [x,y]=sp(rock.lx,rock.d,.40);
      burst(x,y,11,'#d4c0aa',191,.48,1.85,'shard');
      kickDust(rock.lx,rock.d,.95);
      playCombat('stoneCrash',1.03,0,'ogreFall',.87);
      playCombat('stoneCrash',.36,.065,'latch',1.38);
      events.push({refugeChaseRock:'landed',slot:rock.slot,t:T.t});
      if(Math.hypot(lane(T)-WX(rock.lx),depth-rock.d*DZ)<chaseRockImpact && T.crossing.lift<1.10)
        hurt(T,say('Una roca alcanzó el tronco','A boulder hit the log'));
    }
    T.refuge.rocks=rocks.filter(rock=>rock.age<rock.flight+chaseDebrisTime);
  }
  function setRootSeals(T) {
    const R=J(T);
    R.seals=[[-2.05,R.rootStart-1.1,1.36],[2.05,R.rootStart-1.1,1.36],[0,R.rootStart+7.5,2.50]]
      .map(([x,d,h])=>({x,d,h,kind:'gem',hitAt:null,radius:.43,parent:null}));
    T.crossing.lift=0; T.crossing.lean=0; T.crossing.jumpBlend=0;
    R.onLog=false;
    checkpoint(T);
    phase(T,'roots');
  }
  function cinematics(T,dt) {
    const R=J(T),C=T.crossing,age=T.t-R.phaseAt;
    if (R.phase==='horseReveal') {
      if (age>=horseRevealTime) { phase(T,'approach'); checkpoint(T); }
    } else if (R.phase==='mount') {
      const approach=smoothstep(age,0,mountStart);
      moveTo(T,lerp(R.cut.x,R.cut.side*.91,approach),lerp(R.cut.d,R.horseAt-.13,approach));
      C.yaw=lerp(R.cut.yaw,R.cut.side*.82,approach);
      C.walkBlend=smoothstep(age,0,.13)*(1-smoothstep(age,.48,mountStart));
      C.stride+=dt*C.walkBlend*1.6;
      if (age>=mountEnd) {
        moveTo(T,0,R.horseAt); C.yaw=0; C.walkBlend=0;
        phase(T,'ride'); checkpoint(T,0,77);
      }
    } else if (R.phase==='dismount') {
      const foot=R.cut.x+R.cut.side*1.04;
      const forward=smoothstep(age,1.47,dismountEnd);
      moveTo(T,lerp(foot,foot-R.cut.side*.19,forward),R.cut.d+.12+1.60*forward);
      C.yaw=R.cut.side*-.60*(1-forward);
      if (age>=1.60 && !R.cut.landed) {
        R.cut.landed=true;
        if (soundAllowed('refugeDismount',0)) playCombat('footfall',.37,0,'footfall',1.02);
      }
      if (age>=1.94 && !R.cut.departed) {R.cut.departed=true;neigh();}
      if (age>=dismountEnd) {
        C.walkBlend=0;
        R.barriers.length=0;
        checkpoint(T);
        phase(T,'gate');
      }
    } else if (R.phase==='turn') {
      revealGiants(T,dt,age);
    } else if (R.phase==='collapse') {
      const {gap}=R;
      if (C.shieldExit) {
        const exit=C.shieldExit, landed=exit.landed;
        advanceBoardDismount(T);
        if (!landed&&exit.landed) events.push({refugeLogLanded:true,t:T.t});
      }
      for (const e of R.giants) {
        const target=(gap-5.5-e.refugeSlot*.95)/DZ;
        if (e.d>=target) continue;
        e.d=Math.min(target,e.d+dt*8.0/DZ);
        e.walkPhase+=dt*1.28;
      }
      if (R.breakAt==null && age>=.24) {
        R.breakAt=T.t;
        playCombat('stoneCrash',1.15,0,'ogreFall',.61);
        playCombat('splinter',.83,.15,'splinter',.72);
        shake(8.7,.68);
        kickDust(0,gap/DZ,3.1);
        events.push({refugeBridgeCollapse:true,t:T.t});
      }
      if (!R.roared && age>=2.5) {
        R.roared=true;
        R.giants.forEach((e,i)=>{e.roar={age:0}; e.roarDelay=i*.35;});
        events.push({refugeCyclopsRoars:2,t:T.t});
      }
      for (const e of R.giants) if (e.roar) {
        e.roarDelay-=dt;
        if (e.roarDelay>0) continue;
        if (e.roar.age<BOSS_ROAR.sound && e.roar.age+dt>=BOSS_ROAR.sound) callGiants(T,e.refugeSlot-1,false);
        e.roar.age+=dt;
        if (e.roar.age>=BOSS_ROAR.finish) e.roar=null;
      }
      if (age>=5.05) setRootSeals(T);
    } else if (R.phase==='reunion') {
      const {cut}=R, duration=2.45, progress=clamp(age/duration,0,1);
      const ease=smoothstep(progress,0,1), carry=progress*(1-progress)**2*duration;
      const edge=BWW-.52, destination=R.rootStart+18.0;
      const x=clamp(lerp(cut.x,0,ease)+cut.vx*carry,-edge,edge);
      const forward=Math.min(cut.vd,3*(destination-cut.d)/duration);
      const depth=lerp(cut.d,destination,ease)+forward*carry;
      const dx=x-lane(T), dz=depth-metres(T);
      moveTo(T,x,depth);
      const stride=Math.hypot(dx,dz);
      const easeMotion=1-Math.exp(-dt*11);
      const toward=stride>.001?Math.atan2(-dx,dz):0;
      const turn=toward-C.yaw;
      C.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*easeMotion;
      C.bowPitch=lerp(C.bowPitch,.065,easeMotion);
      C.runBlend=lerp(C.runBlend,0,easeMotion);
      C.walkBlend=lerp(C.walkBlend,clamp(stride/(dt*FORTRESS_CROSSING.walk),0,1),easeMotion);
      C.backBlend=lerp(C.backBlend,0,easeMotion);
      C.strafeBlend=lerp(C.strafeBlend,0,easeMotion);
      C.diagonalBlend=lerp(C.diagonalBlend,0,easeMotion);
      C.stride+=stride/lerp(FORTRESS_CROSSING.walkStride,FORTRESS_CROSSING.runStride,C.runBlend);
      C.lift=C.jumpAge===null?0:advanceCrossingJump(T,dt,false).lift;
      if (age>=7.4 && !T.end) win();
    }
  }
  function neigh() {
    if (audio?.clips.horseNeigh) playCombat('horseNeigh',.93,0,'horseNeigh',1.01);
  }
  function slideAroundCages(T,oldX,oldD) {
    let x=lane(T),d=metres(T);
    const geometry=(IM.fortressCage?.geometry.attributes.position?.count?IM.fortressCage:IM.cage).geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    function outside(before,after,low,high) {
      if (before<=low && after>low) return low;
      if (before>=high && after<high) return high;
      return after;
    }
    function slide(left,right,front,back) {
      if (oldD>front && oldD<back) x=outside(oldX,x,left,right);
      if (x>left && x<right) d=outside(oldD,d,front,back);
    }
    for (const cage of J(T).cages) {
      slide(cage.x+min.x*CAGE_SCALE-cageClearance,cage.x+max.x*CAGE_SCALE+cageClearance,
        cage.d-max.z*CAGE_SCALE-cageClearance,cage.d-min.z*CAGE_SCALE+cageClearance);
      if (cage.openedAt===null) continue;
      const age=T.t-cage.openedAt;
      const angle=1.85*(1-(1-clamp(age/CAGE_SWING,0,1))**3);
      const hinge=cage.x+CAGE_DOOR.x*CAGE_SCALE, front=cage.d-CAGE_DOOR.z*CAGE_SCALE;
      const tip=hinge+CAGE_DOOR.width*CAGE_SCALE*Math.cos(angle);
      slide(Math.min(hinge,tip)-cageClearance,Math.max(hinge,tip)+cageClearance,
        front-CAGE_DOOR.width*CAGE_SCALE*Math.sin(angle)-cageClearance,front+cageClearance);
    }
    moveTo(T,x,d);
  }
  function update(T,dt,action,requested) {
    const R=J(T), C=T.crossing, d=metres(T);
    C.zoom=lerp(C.zoom,crossingZoomGoal,1-Math.exp(-dt*8.5));
    R.fallenEagles=R.fallenEagles.filter(e=>T.t-e.deathAt<FOREST_EAGLES.fallTime);
    if (C.death) {
      if (T.t-C.death.at>=(R.phase==='chase'?chaseRespawn:1.04)) respawn(T);
      return;
    }
    if (!controlled(T)) { cinematics(T,dt); return; }
    const {side,forward}=horseLevel.controls();
    if (isRide(R)) gallop(T,dt,action,side,forward);
    else if (R.phase==='chase') chase(T,dt,action,side);
    else {
      const nextPrism=R.prisms.find(e=>!e.dead);
      const max=R.phase==='rescue'?35 : R.phase==='riders'?61 : R.phase==='approach'?75 :
        R.phase==='gate'?Math.min(R.gate.d-1.38,(nextPrism?.d??Infinity)-2.55) : R.phase==='beyond'?R.gate.d+11 :
        R.rootsAt===null?R.rootStart-1.22:R.rootStart+16;
      const min=R.phase==='gate'||R.phase==='beyond'?R.safe.d-2 : R.phase==='roots'?R.gap+8:1;
      const oldX=lane(T);
      horseLevel.advanceOnFoot(T,dt,action,side,forward,min,max);
      if (R.phase==='rescue') slideAroundCages(T,oldX,d);
      if (R.phase==='rescue' && R.cages.every(c=>c.openedAt!==null) && metres(T)>=33.0) {
        phase(T,'riders'); checkpoint(T);
      } else if (R.phase==='riders') {
        riders(T,dt);
        if (R.riders.length===riderEntries.length && R.riders.every(e=>e.dead)) {
          neigh();
          phase(T,'horseReveal');
        }
      } else if (R.phase==='approach' && metres(T)>=73.15 && mount) {
        const x=lane(T);
        R.cut={d:metres(T),x,yaw:C.yaw,side:x>.28?1:-1};
        Object.assign(C,{jumpAge:null,jumpBlend:0,jumpFrame:0,lift:0,runBlend:0,strafeBlend:0,backBlend:0,diagonalBlend:0});
        neigh();
        phase(T,'mount');
      } else if (R.phase==='gate' && R.gate.openedAt!==null && T.t-R.gate.openedAt>.72) {
        phase(T,'beyond'); checkpoint(T);
      } else if (R.phase==='beyond') {
        if (R.gate.closedAt===undefined && metres(T)>=R.gate.d+3.35) {
          R.gate.closedAt=T.t;
          sfx('fortressPortcullis');
        }
        if (metres(T)>=R.gate.d+logTrigger) startChase(T);
      } else if (R.phase==='roots') {
        if (R.rootsAt===null && R.seals.every(e=>e.hitAt!==null)) {
          R.rootsAt=T.t;
          sfx('runeGood');
          playCombat('woodCreak',.65,0,'splinter',.71);
          events.push({refugeRootsBridge:true,t:T.t});
        }
        if (R.rootsAt!==null && metres(T)>R.rootStart-.8 && metres(T)<R.rootStart+7.75) {
          const oldX=lane(T), end=R.rootStart+7.75, start=R.rootStart-.8;
          if (T.t-R.rootsAt<1.62) moveTo(T,oldX,start);
          else if (d<=start && Math.abs(oldX)>1.40) moveTo(T,oldX,start);
          else moveTo(T,clamp(oldX,-1.34,1.34),Math.min(metres(T),end));
        }
        if (R.rootsAt!==null && metres(T)>=R.rootStart+13) {
          R.cut={d:metres(T),x:lane(T),vx:(lane(T)-oldX)/dt,vd:clamp((metres(T)-d)/dt,0,FORTRESS_CROSSING.run)};
          phase(T,'reunion');
          R.victoryMusicOffset=0;
          events.push({refugeReunion:R.cages.filter(c=>c.openedAt!==null).length,t:T.t});
        }
      }
    }
    if (!C.death) { shoot(T,requested); arrows(T,dt); }
  }

  function cameraView(T) {
    const R=J(T), C=T.crossing, d=metres(T), x=lane(T), age=T.t-R.phaseAt;
    const tilt=R.phase==='turn'?Math.PI*smoothstep(age,.17,1.63):R.phase==='chase'?Math.PI:
      R.phase==='collapse' ? Math.PI*(1-smoothstep(age,0,1.04)):0;
    const mountView=R.phase==='mount'?smoothstep(age,0,mountEnd):R.phase==='dismount'?1-smoothstep(age,.14,dismountEnd):Number(isRide(R));
    const transfer=R.phase==='mount'?smoothstep(age,.05,.64)*(1-smoothstep(age,2.02,mountEnd)):
      R.phase==='dismount'?smoothstep(age,0,.40)*(1-smoothstep(age,1.67,dismountEnd)):0;
    const cinema=R.phase==='collapse';
    const zoom=1+C.zoom*.40;
    const flipped=smoothstep(tilt,0,Math.PI);
    const reunion=R.phase==='reunion'?smoothstep(age,.12,2.6):0;
    const reach=cinema ? 10.4 : 7.3+flipped*12.0+mountView*1.1+reunion*3.1;
    const behind=reach*Math.cos(tilt);
    const orbit=reach*Math.sin(tilt)+(R.phase==='collapse'?2.3*smoothstep(age,1.1,2.0):0);
    const riverShot=R.phase==='collapse'?smoothstep(age,.38,1.48)*(1-smoothstep(age,3.15,4.75)):0;
    const shakeX=T.shakeM*(fxr()-.5)*.036, shakeY=T.shakeM*(fxr()-.5)*.033;
    const viewX=lerp(R.phase==='dismount'?lerp(x,R.cut.x,mountView):x,0,flipped*.54);
    const viewD=R.phase==='mount'||R.phase==='dismount'?lerp(d,R.horseAt,mountView):d;
    camera.position.set(viewX+orbit*zoom+shakeX*(1-riverShot),
      (cinema?4.51:3.76+mountView*.42+flipped*5.14)+reunion*.70+riverShot*.65+shakeY,
      -viewD+behind*zoom+reunion*1.6);
    cameraTarget.set(lerp(viewX,0,riverShot*.36+reunion*.60), 1.32+C.lift*.32+mountView*.68+riverShot*.30+flipped*.63,
      -viewD-(2.9-flipped*2.15)*Math.cos(tilt)-reunion*3.6);
    if (transfer>0) {
      const {side,x}=R.cut, horseX=R.phase==='mount'?0:x;
      const centre=lerp(horseX,lane(T),.44);
      const mounting=R.phase==='mount';
      camera.position.lerp(cutawayEye.set(centre+side*(mounting?5.82:3.65),3.26,-R.horseAt+(mounting?4.43:6.55)),transfer);
      cameraTarget.lerp(cutawayTarget.set(centre,1.24,-R.horseAt-(mounting?.14:2.9)),transfer);
    }
    const logView=R.phase==='turn' ? smoothstep(age,logRunAt-.58,logRunAt+.20)*(1-smoothstep(age,logLandAt+.06,revealTime)) : 0;
    if (logView>0) {
      const side=R.cut.x>0?-1:1;
      const middle=lerp(d,R.chaseStart,.52);
      camera.position.lerp(cutawayEye.set(side*4.05,3.15,-middle-7.58*zoom),logView);
      cameraTarget.lerp(cutawayTarget.set(x*.40,1.04+C.lift*.46,-middle),logView);
    }
    if (R.phase==='collapse') {
      const sweep=smoothstep(age,.04,.57)*(1-smoothstep(age,4.00,5.00));
      const aftermath=smoothstep(age,SHIELD_EXIT.flight,SHIELD_EXIT.flight+1.15);
      const middle=lerp(d,R.gap-8.2,.47*aftermath);
      const side=x>0?-1:1;
      camera.position.lerp(cutawayEye.set(x*.53+side*8.15,8.64,-middle-17.80),sweep);
      cameraTarget.lerp(cutawayTarget.set(lerp(x,0,.27*aftermath),2.48+C.lift*.32,-middle),sweep);
    }
    if (R.phase==='reunion') {
      camera.position.x+=reunion*.52;
      camera.position.z+=reunion*1.20;
    }
    let fov=cinema?50:lerp(lerp(49,59,flipped),50,logView)+reunion*2;
    if (R.phase==='horseReveal') {
      const focus=smoothstep(age,0,.58)*(1-smoothstep(age,1.96,horseRevealTime));
      const orbit=lerp(.70,-.64,smoothstep(age,.33,2.14));
      camera.position.lerp(cutawayEye.set(Math.sin(orbit)*6.85,2.65+focus*.42,-R.horseAt+Math.cos(orbit)*6.85),focus);
      cameraTarget.lerp(cutawayTarget.set(0,1.25,-R.horseAt),focus);
      fov=lerp(fov,52,focus);
    }
    if(R.phase==='turn'&&R.giants.length) {
      const [first,second]=R.giants;
      const middle=WZ((first.d+(second?.d??first.d))*.5);
      const reach=Math.max(15.7,5.65/(camera.aspect*Math.tan(34*Math.PI/180)));
      const roarEnd=giantEntries[1]+BOSS_ROAR.finish;
      const focus=smoothstep(age,1.12,1.65)*(1-smoothstep(age,roarEnd+.06,logRunAt+.22));
      const sweep=lerp(1.52,-1.08,smoothstep(age,1.57,roarEnd));
      camera.position.lerp(cutawayEye.set(sweep,9.10,middle-reach),focus);
      cameraTarget.lerp(cutawayTarget.set(0,5.68,middle),focus);
      fov=lerp(fov,68,focus);
      const strike=smoothstep(age,roarEnd+.02,gateKickAt-.14)*(1-smoothstep(age,gateKickAt+.83,logRunAt+.32));
      camera.position.lerp(cutawayEye.set(-14.0,6.25,-R.gate.d+2.85),strike);
      cameraTarget.lerp(cutawayTarget.set(-2.0,4.97,-R.gate.d+2.48),strike);
      fov=lerp(fov,65,strike);
    }
    camera.lookAt(cameraTarget);
    camera.fov=fov;
    camera.zoom=1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function makeArt() {
    const field=new THREE.Group();
    field.name='Camino del Refugio';
    field.visible=false;
    world.add(field);
    function host(name) {
      const group=new THREE.Group(); group.name=name; group.visible=false; field.add(group); return group;
    }
    const stoneMap=dawnPavingTex.clone();
    stoneMap.wrapS=stoneMap.wrapT=THREE.RepeatWrapping;
    stoneMap.needsUpdate=true;
    const stone=finishMattePaving(new THREE.MeshStandardMaterial({map:stoneMap,color:0xa9abb5}));
    stone.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 refugePaving;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 refugePoint=(modelMatrix*vec4(transformed,1.0)).xyz;
        refugePaving=vec2(refugePoint.x/${BR_WIDTH.toFixed(4)}+0.5,refugePoint.z/${BR_LEN.toFixed(4)}+0.17);
        #ifdef USE_BUMPMAP
          vBumpMapUv=refugePaving;
        #endif
      `);
      shader.fragmentShader='varying vec2 refugePaving;\n'+shader.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor *= texture2D(map, refugePaving);');
    };
    const water=new THREE.Mesh(new THREE.PlaneGeometry(184,175),riverMaterial);
    water.rotation.x=-Math.PI/2; water.position.y=RIVER_Y; field.add(water);
    const railMaterial=new THREE.MeshStandardMaterial({color:0x85818a,roughness:.88});
    const floor=new THREE.BoxGeometry(1,1,1);
    const railing=new THREE.Group();
    if (dawnBridgeEdge) dawnBridgeEdge.addSpans(railing,dawnEdgeSpans(BR_WIDTH/2-.20,[[0,24]]));
    else {
      const parts=M();
      for(const side of [-1,1]) add(parts,G.box,'#66636f',0,side*(BR_WIDTH/2-.19),.38,12,.59,.77,24);
      railing.add(new THREE.Mesh(build(parts),MAT));
    }
    const tiles=Array.from({length:9+chaseBackRows},(_,i)=>{
      const bed=new THREE.Mesh(floor,stone);
      const border=railing.clone();
      bed.name='Pavimento '+i;bed.receiveShadow=true;
      field.add(bed,border);
      return {bed,border};
    });
    const walls=Array.from({length:8},(_,i)=>{
      const wall=new THREE.Mesh(floor,railMaterial);
      wall.name='Contrafuerte '+i;
      field.add(wall);
      return wall;
    });
    const rockPieces=new THREE.InstancedMesh(meteorRock,meteorStone,3*chaseFragmentsPerRock);
    rockPieces.name='Fragmentos de roca de los cíclopes';
    rockPieces.count=0;
    rockPieces.frustumCulled=false;
    rockPieces.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    field.add(rockPieces);
    const barricades=Array.from({length:9},(_,i)=>host('Barricada '+i));
    const log=host('Tronco de la huida'), logPieces=host('Tronco partido');
    const roots=host('Pasarela de raíces'), fracture=host('Dovelas del puente');
    const logAura=host('Difuminación púrpura del tronco');
    const [logMist,logFloor,logRibbons]=[shieldPickupHalo,shieldReflection,supplySwirl].map(source=>{
      const copy=source.clone();
      copy.material=source.material.clone();
      copy.visible=true;
      logAura.add(copy);
      return copy;
    });
    logMist.position.set(0,.38,0); logMist.scale.set(3.8,1.8,1);
    logFloor.position.set(0,.032,0); logFloor.rotation.set(0,0,0); logFloor.scale.set(2.8,1,4.6);
    logRibbons.scale.set(.88,.55,1.45);
    logRibbons.material.uniforms.violet.value=1;
    const lip=host('Borde opuesto'), nearLip=host('Borde del derrumbe');
    const minerals=Array.from({length:26},()=>{
      const group=host('Sello de cristal');
      const shape=new THREE.OctahedronGeometry(1);
      const gem=new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color:0xfa525b,emissive:0xbb193f,
        emissiveIntensity:.68,roughness:.24,metalness:.16}));
      const bands=new THREE.Mesh(new THREE.TorusGeometry(.89,.044,4,8),new THREE.MeshStandardMaterial({
        color:0xb58c67,metalness:.64,roughness:.45}));
      group.add(bands,gem);
      return {group,gem,bands};
    });
    const bars=M();
    const gate=host('Portón de los seis diamantes');
    const supports=new THREE.Group(), gateSupports=[];
    supports.name='Marco y soportes del portón';
    gate.add(supports);
    function gateSupport(parts,x,y,post) {
      const piece=new THREE.Mesh(build(parts),MAT);
      piece.receiveShadow=true;
      supports.add(piece);
      gateSupports.push({piece,x,y,post});
    }
    for(const side of [-1,1]) {
      const post=M();
      add(post,G.box,'#817b88',0,0,0,0,.84,3.8,.90);
      add(post,G.box,'#a0989f',0,0,1.64,.11,1.05,.34,1.04);
      add(post,G.box,'#78717d',0,0,-1.68,.11,1.12,.40,1.04);
      gateSupport(post,side*(BWW-.35),1.90,true);
    }
    const lintelWidth=(BR_WIDTH-.45)/4;
    for(let i=0;i<4;i++){
      const lintel=M();
      add(lintel,G.box,'#827888',0,0,0,0,lintelWidth,.48,.95);
      gateSupport(lintel,(i-1.5)*lintelWidth,3.83,false);
    }
    for(let x=-BWW+.55;x<=BWW-.53;x+=.55) {
      add(bars,G.box,'#3e404a',1,x,1.73,0,.10,3.50,.12);
      add(bars,G.cone,'#b2865e',1,x,.08,.05,.12,.26,.12,0,0,Math.PI);
    }
    for(const y of [.54,1.89,3.44]) add(bars,G.box,'#534d62',1,0,y,0,BR_WIDTH-1.1,.15,.14);
    const gateLift=new THREE.Mesh(build(bars),MAT);
    gate.add(gateLift);
    const gateDebris=new THREE.Group();
    gateDebris.name='Reja del portón partida';
    gate.add(gateDebris);
    const panelWidth=(BR_WIDTH-1.1)/3;
    const gatePanels=Array.from({length:6},(_,i)=>{
      const parts=M(), column=i%3-1, top=i>=3;
      for(let x=-panelWidth*.44;x<=panelWidth*.45;x+=.54) {
        const length=1.56+.16*Math.cos(x*3+i);
        add(parts,G.box,'#454553',1,x,0,0,.10,length,.12);
        add(parts,G.cone,'#a6947b',1,x,length*.50,0,.09,.20,.11);
      }
      add(parts,G.box,'#534d62',1,0,.24,0,panelWidth*.94,.15,.14);
      const piece=new THREE.Mesh(build(parts),MAT);
      piece.receiveShadow=true;
      gateDebris.add(piece);
      return {piece,x:column*panelWidth,y:top?2.70:.91};
    });
    const pedestals=Array.from({length:3},(_,i)=>host('Pedestal del prisma '+(i+1)));
    const meeting=host('Mirador de las guardianas');
    meeting.add(glow(0,5.9,-.62,8,0xffd791,.28));
    return {field,water,tiles,walls,rockPieces,rockPiecePose:new THREE.Object3D(),barricades,log,logPieces,logAura,logMist,logFloor,logRibbons,roots,fracture,lip,nearLip,
      minerals,gate,gateLift,gateDebris,gatePanels,gateSupports,pedestals,meeting,slabs:[],reunion:[]};
  }

  function spans(T) {
    const R=J(T),d=metres(T);
    const split=R.breakAt==null?[]:[[R.gap-1.46,R.gap+5.55]];
    if (R.rootStart!==null) split.push([R.rootStart,R.rootStart+7.72]);
    // The camera looks back during the chase. Recycle those tiles beyond the fog.
    const rearView=R.phase==='turn'||R.phase==='chase'||R.phase==='collapse';
    const backRows=rearView?chaseBackRows:0;
    const start=(Math.floor(d/bridgeTileLength)-backRows)*bridgeTileLength-26;
    let used=0;
    for(let row=0;row<6+backRows;row++) {
      const a=start+row*bridgeTileLength,b=a+bridgeTileLength;
      let pieces=[[a,b]];
      for(const [g0,g1] of split) pieces=pieces.flatMap(([u,v])=>
        v<=g0||u>=g1?[[u,v]]:[[u,Math.min(v,g0)],[Math.max(u,g1),v]].filter(([x,z])=>z-x>.015));
      for (const [u,v] of pieces) {
        const {bed,border}=art.tiles[used++];
        bed.visible=true;
        bed.scale.set(BR_WIDTH,1.17,v-u);
        bed.position.set(0,-.585,-(u+v)*.5);
        border.visible=pieces.length===1 && v-u>bridgeTileLength-.01;
        border.position.z=-v;
      }
    }
    for(const {bed,border} of art.tiles.slice(used)) bed.visible=border.visible=false;
    art.water.position.z=-d-(rearView?0:24);
    art.water.scale.y=rearView?2.4:1;
    const column=Math.floor(d/37)*37;
    for(let i=0;i<art.walls.length;i++) {
      const support=art.walls[i], depth=column+(i-(rearView?5:1))*37;
      support.visible=(rearView||i<4)&&split.every(([a,b])=>depth+2.0<a||depth-2.0>b);
      support.position.set(0,(RIVER_Y-1.10)/2,-depth);
      support.scale.set(BR_WIDTH*.72,-RIVER_Y-.86,3.85);
    }
  }
  function renderChaseRockPieces(T) {
    const {rockPieces,rockPiecePose:pose}=art;
    let count=0;
    for(const rock of T.refuge.rocks) {
      if(!rock.chase||!rock.landed) continue;
      const time=rock.age-rock.flight;
      for(let i=0;i<chaseFragmentsPerRock;i++) {
        const angle=rock.seed+i*2.39996;
        const size=.11+.19*(1-i/chaseFragmentsPerRock);
        const speed=1.3+(i%4)*.66;
        const rise=1.38+(i%3)*.94;
        const airTime=rise/5.7;
        const bounceTime=Math.max(0,time-airTime);
        const lift=Math.max(0,time*(rise-5.7*time),bounceTime*(rise*.32-5.7*bounceTime));
        const travel=.16+speed*(1-Math.exp(-2.2*time))/1.58;
        const settle=smoothstep(time,chaseDebrisTime-.19,chaseDebrisTime);
        pose.position.set(WX(rock.lx)+Math.cos(angle)*travel,
          size*.60+lift-settle*size*1.6,WZ(rock.d)+Math.sin(angle)*travel);
        const spin=Math.min(time,airTime+.15)*((i%2?1:-1)*(2.7+i*.42));
        pose.rotation.set(angle*.4+spin,angle+spin*.65,-spin*.8);
        pose.scale.set(size/.73,size/.86,size/.68);
        pose.updateMatrix();
        rockPieces.setMatrixAt(count++,pose.matrix);
      }
      if(count>=rockPieces.instanceMatrix.count) break;
    }
    rockPieces.count=count;
    if(count) rockPieces.instanceMatrix.needsUpdate=true;
  }
  function drawGem(prop,e,t,shade,scale, pulse=true) {
    prop.group.visible=true;
    prop.group.position.set(e.x,e.h,-e.d);
    prop.group.scale.setScalar(scale);
    prop.group.rotation.y=Math.sin(t*2.9+e.d)*.24;
    prop.gem.material.color.setHex(shade);
    prop.gem.material.emissive.setHex(shade);
    prop.gem.material.emissiveIntensity=pulse?.58+.20*Math.sin(t*5.2+e.x):.19;
  }
  function renderScenery(T) {
    if (!art) return;
    art.field.visible=active(T);
    if (!active(T)) return;
    const R=J(T), C=T.crossing, d=metres(T), age=T.t-R.phaseAt;
    renderImpactMarks(T,R);
    spans(T);
    renderChaseRockPieces(T);
    const morning=R.phase==='reunion'?smoothstep(age,1.4,3.9):0;
    SUN.color.setHex(morning>.45?0xffd19e:0xb6cbfa);
    SUN.intensity=lerp(.91,1.79,morning);
    RIM.color.setHex(morning>.45?0xffb67f:0x9cb4fa);
    RIM.intensity=lerp(.87,1.25,morning);
    bridgeLight.color.setHex(morning>.45?0xf5dab8:0xb4c9eb);
    bridgeLight.intensity=lerp(.83,1.09,morning);
    world.fog.color.setHex(morning>.45?0x85727b:0x3a4969);
    world.fog.near=42;world.fog.far=138;
    world.background=celestialSky.blend(fortressSky,dawnSky,Math.round(morning*24)/24);
    sunGlow.material.opacity=0;
    renderRain(T,rainStreaks,rainRings,.70*(1-morning));
    for (const m of art.minerals){m.group.visible=false;m.bands.visible=true;}
    let used=0;
    for(const cage of R.cages) if (Math.abs(cage.d-d)<38) for(const e of cage.locks) if (intact(e))
      drawGem(art.minerals[used++],e,T.t,0xf74f66,e.size);
    const gate=R.gate;
    const gateNear=gate && Math.abs(gate.d-d)<79;
    const ready=R.prisms.every(e=>e.dead);
    art.gate.visible=Boolean(gateNear);
    art.gateDebris.visible=Boolean(gateNear && gate.brokenAt!==undefined);
    if(gateNear) {
      art.gate.position.z=-gate.d;
      const rise=gate.openedAt===null?0:smoothstep(T.t-gate.openedAt,.05,1.03);
      const close=gate.closedAt===undefined?0:smoothstep(T.t-gate.closedAt,0,.65);
      art.gateLift.position.y=4.07*rise*(1-close);
      art.gateLift.visible=!art.gateDebris.visible;
      const time=art.gateDebris.visible?Math.min(1.32,T.t-gate.brokenAt):0;
      for(const {piece,x,y,post} of art.gateSupports) {
        const side=Math.sign(x), drift=time*(1.23-.17*time);
        piece.position.set(x+side*(post?3.6:6.25)*drift,Math.max(post?.34:.19,y+1.02*time-5.6*time*time),
          -time*(post?1.72:3.65));
        piece.rotation.set(time*(post?.66:1.9),side*time*.46,-side*time*(post?1.42:.91));
      }
      if(art.gateDebris.visible) {
        const time=Math.min(1.08,T.t-gate.brokenAt);
        for(const [i,{piece,x,y}] of art.gatePanels.entries()) {
          const side=x===0?(i<3?-1:1):Math.sign(x);
          piece.position.set(x+side*time*(1.16+i*.13),Math.max(.19,y+1.40*time-4.8*time*time),-time*(2.45+i*.38));
          piece.rotation.set(Math.min(1.40,time*(1.15+i*.17)),side*time*(.40+i*.14),side*time*(.58+i*.13));
        }
      }
      for (const e of gate.locks) if(intact(e))
        drawGem(art.minerals[used++],e,T.t,ready?0xff7664:0x657081,e.size,ready);
    }
    for(const [i,e] of R.prisms.entries()) {
      const near=Math.abs(e.d-d)<70;
      art.pedestals[i].visible=near;
      if (near) art.pedestals[i].position.set(e.x,0,-e.d);
      if (!near || e.dead) continue;
      const p=art.minerals[used++];
      p.bands.visible=false;
      drawGem(p,e,T.t,isYellow(e,T.t)?warningYellow:strikeRed,.46);
    }
    for(const e of R.seals) if(intact(e))
      drawGem(art.minerals[used++],e,T.t,0xfed285,.40);
    const nearby=R.barriers.filter(b=>b.d>d-12&&b.d<d+45);
    for(const [i,group] of art.barricades.entries()) {
      const b=nearby[i]; group.visible=!!b;
      if (!b) continue;
      group.position.set(b.x,0,-b.d);
      group.rotation.y=b.angle;
    }
    const waiting=R.phase==='beyond'||R.phase==='turn';
    const broken=R.logBreak;
    art.log.visible=(waiting||R.onLog)&&!broken;
    art.logPieces.visible=Boolean(broken&&art.pieces&&T.t-broken.at<2.2);
    if(art.logPieces.visible) {
      const elapsed=T.t-broken.at;
      art.logPieces.position.set(broken.x,broken.lift,-broken.d);
      for(const [i,piece] of art.pieces.entries()) {
        const side=i===0?-1:1;
        piece.position.set(side*elapsed*.93,Math.max(-broken.lift-.12,.72*elapsed-1.74*elapsed*elapsed),side*elapsed*2.24);
        piece.rotation.set(side*elapsed*.29,side*elapsed*.72,side*elapsed*.38);
      }
    }
    if (art.log.visible) {
      if (waiting) {
        art.log.position.set(0,0,-logDepth(R.gate));
        art.log.rotation.set(0,0,0);
      } else {
        art.log.position.set(lane(T),C.lift*.90,-d);
        art.log.rotation.set(-.052*C.lift,0,-C.lean*.20,'YXZ');
      }
    }
    const glowAmount=R.phase==='beyond' ? smoothstep(d,R.gate.d+1.6,R.gate.d+5)*.58 :
      R.phase==='turn' ? lerp(.58,1,smoothstep(age,logRunAt-.7,logRunAt+.16))*(1-smoothstep(age,logLandAt-.02,revealTime)) : 0;
    art.logAura.visible=glowAmount>.005;
    if (art.logAura.visible) {
      const pulse=.50+.50*Math.sin(T.t*4.6);
      art.logAura.position.copy(art.log.position);
      art.logMist.material.opacity=glowAmount*lerp(.55,.90,pulse);
      art.logFloor.material.opacity=glowAmount*lerp(.57,.90,pulse);
      const ribbonAge=(age-logRunAt+.23)/1.85;
      art.logRibbons.visible=R.phase==='turn'&&ribbonAge>0&&ribbonAge<1;
      if (art.logRibbons.visible) art.logRibbons.material.uniforms.time.value=ribbonAge;
    }
    const nearBreak=R.breakAt!=null && Math.abs(R.gap-d)<35;
    art.fracture.visible=art.lip.visible=art.nearLip.visible=nearBreak;
    if(nearBreak) {
      art.fracture.position.z=-R.gap+.035;
      art.fracture.scale.x=BR_WIDTH/11.12;
      art.lip.position.z=-(R.gap+4.39);
      art.lip.scale.x=BR_WIDTH/11.12;
      art.nearLip.position.z=-(R.gap-.25);
      art.nearLip.rotation.y=Math.PI;
      art.nearLip.scale.x=BR_WIDTH/11.12;
      for(const [i,{beam,position}] of art.slabs.entries()){
        const drop=Math.max(0,T.t-R.breakAt-(i%4)*.16);
        beam.visible=drop<2.42;
        beam.position.set(position.x+(i-3.5)*.095*drop,position.y-5.3*drop*drop,position.z+drop*(.62+i*.19));
        beam.rotation.set(drop*(.66+i*.11),drop*.24,drop*(i-3.5)*.23);
      }
    }
    art.roots.visible=R.rootsAt!==null;
    if (art.roots.visible) {
      const rise=smoothstep(T.t-R.rootsAt,0,1.62);
      art.roots.position.set(0,-(1-rise)*3.35,-(R.rootStart+3.86));
      art.roots.scale.set(.83+.17*rise,1,1.02);
    }
    const archDepth=R.rootStart===null?Infinity:R.rootStart+19.6;
    art.meeting.visible=Number.isFinite(archDepth);
    if(art.meeting.visible) art.meeting.position.z=-archDepth;
    renderReunion(T);
    renderMount(T);
  }
  function renderReunion(T) {
    const R=J(T), together=R.phase==='reunion';
    const visible=(together || R.phase==='roots') && R.cages.every(c=>c.openedAt!==null);
    if ((R.phase==='collapse'||visible) && art.reunion.length<4) {
      const rig=RIGS.find(r=>r.spec.crossingActor);
      if (rig) {
        const group=new THREE.Group();
        group.name='Arquera rescatada '+(art.reunion.length+1);
        group.scale.setScalar(MS);
        art.field.add(group);
        const {actor,bones}=cloneVolcanicMount(rig,group);
        const mixer=new THREE.AnimationMixer(actor);
        const idle=mixer.clipAction(rig.act.crossingIdle.getClip()).play();
        const walk=mixer.clipAction(rig.act.crossingWalk.getClip()).play();
        art.reunion.push({group,bones,mixer,idle,walk});
      }
    }
    const age=together?T.t-R.phaseAt:0;
    const poseAge=Math.min(age,reunionBowStart);
    const holding=together && age>=reunionBowStart;
    for (const [i,archer] of art.reunion.entries()) {
      const {group,bones,mixer,idle,walk}=archer;
      group.visible=visible;
      if (!visible || holding && archer.heldPoseFor===R) continue;
      const t=together?poseAge/reunionBowStart*reunionWalkSpan-reunionStagger[i]:0;
      const arrive=smoothstep(t,.51,2.81), forward=smoothstep(t,.60,reunionWalkEnd);
      const walking=smoothstep(t,.50,.89)*(1-smoothstep(t,2.63,reunionWalkEnd));
      const turn=smoothstep(t,.88,2.96);
      const x=[-2.26,-1.13,1.13,2.26][i];
      const side=Math.sign(x);
      group.position.set(x+side*.97*(1-arrive),0,-R.rootStart-lerp(17.25,18.0,forward));
      group.rotation.y=-side*lerp(.28,Math.PI,turn);
      idle.setEffectiveWeight(1-walking);
      walk.setEffectiveWeight(walking);
      idle.time=euclideanModulo(T.t-age+poseAge+i*.67,idle.getClip().duration);
      walk.time=euclideanModulo((t+.08*i)*(1.12+i*.045),walk.getClip().duration);
      mixer.update(0);
      if (bones.Head) {
        bones.Head.rotateY(side*.22*smoothstep(t,.49,.96)*(1-smoothstep(t,1.58,2.86)));
        bones.Head.rotateX(-.084*turn+.025*Math.sin(t*2.4+i)*(1-walking));
      }
      archer.heldPoseFor=holding?R:null;
    }
  }
  function renderMount(T) {
    if(!mount) return;
    const R=J(T),C=T.crossing,d=metres(T),age=T.t-R.phaseAt, riding=isRide(R);
    const waiting=['riders','horseReveal','approach','mount'].includes(R.phase);
    const exiting=R.horseExit && T.t-R.horseExit.at<7.6;
    const departing=R.phase==='dismount';
    if(!waiting && !riding && !exiting) {
      if(mount.actor.parent===art.field) mount.actor.visible=false;
      return;
    }
    if(mount.actor.parent!==art.field) art.field.add(mount.actor);
    mount.actor.visible=true;
    const run=R.horseRun, profile=horseLevel.mountedJump;
    const deathAge=C.death?T.t-C.death.at:null;
    const boarding=R.phase==='mount'&&age>=mountStart;
    const seated=riding && (deathAge===null||deathAge<.12);
    const pivot=mount.riderPivot;
    pivot.visible=seated||boarding||departing;
    const jumpEnd=mount.jump.getClip().duration*profile.landingPhase;
    const jumpTime=!riding||run.jumpTime===null?null:run.jumpTime/horseJumpTime*jumpEnd;
    const exit=R.horseExit, exitAge=exiting?T.t-exit.at:0;
    const braking=exiting?1-smoothstep(exitAge,0,.53):0;
    const release=exiting?Math.max(0,exitAge-1.86):0;
    const roll=exiting?.87*smoothstep(exitAge,0,.53):0;
    const turnTime=1.29, turnRadius=1.02;
    const turn=Math.PI*smoothstep(release,0,turnTime);
    const departure=Math.max(0,release-turnTime)*7.1*smoothstep(release,turnTime,turnTime+.50);
    const turnSide=exiting?(Math.abs(exit.x)>BWW-2.5?-Math.sign(exit.x):-exit.side):0;
    const drift=exiting?Math.sin(exit.yaw)*roll:0;
    const reveal=R.phase==='horseReveal' ? Math.sin(Math.PI*clamp(age/horseRevealTime,0,1)) : 0;
    const quiet=waiting && R.phase!=='mount' ? .064+.10*reveal : 0;
    const elapsed=exiting?Math.max(run.elapsed*braking,smoothstep(release,0,.42)):riding?run.elapsed:quiet;
    pivot.position.set(0,horseMount.saddleSeatHeight,.03);
    pivot.rotation.y=pivot.rotation.z=0;
    pivot.scale.setScalar(1);
    if (mount.stance) horseLevel.restoreArcherStance(mount.stance);
    for (const pose of mount.transferPose??[]) pose.bone.quaternion.copy(pose.seated);
    horseMount.renderRider({...run, x:riding?lane(T):exiting?exit.x-drift+turnSide*turnRadius*(1-Math.cos(turn)):.45*reveal,
      distance:riding?d:R.horseAt+roll+turnRadius*Math.sin(turn)-departure,
      phase:waiting&&R.phase!=='mount' ? (T.t*.41)%mount.gallop.getClip().duration :
        exiting?(run.phase+roll*.17+release*.9)%mount.gallop.getClip().duration:run.phase,
      elapsed,jumpTime,jumpEnd,floor:riding ? C.lift*(1-smoothstep(deathAge??0,0,.40)) : 0,
      yaw:riding?run.yaw:exiting?exit.yaw*braking-turnSide*turn:-.21*reveal,
      collapse:deathAge===null?null:deathAge*2.1},mount);
    let direction=null;
    if (seated && crossingAimActive(C.aim)) {
      const target=crossingAimPoint(T,C.aim);
      direction=aimDirection.set(WX(target.lx)-lane(T),target.h-crossingBowHeight(C),d-target.d*DZ).normalize();
    } else if (seated && T.t-C.shotAt<.30) {
      direction=aimDirection.set(-Math.sin(C.shotYaw)*Math.cos(C.bowPitch),Math.sin(C.bowPitch),
        -Math.cos(C.shotYaw)*Math.cos(C.bowPitch));
    }
    horseLevel.poseRefugeBow(T,mount,seated,direction);
    if (boarding||departing) poseSaddleTransfer(T,R,age,boarding);
  }
  function poseSaddleTransfer(T,R,age,boarding) {
    const rig=RIGS.find(r=>r.spec.crossingActor);
    if (!rig) return;
    const {riderPivot:pivot,riderBones:bones,actor}=mount;
    const idle=rig.act.crossingIdle.getClip(), walk=rig.act.crossingWalk.getClip();
    mount.transferPose??=Object.entries(bones).map(([name,bone])=>{
      const track=clip=>clip.tracks.find(t=>t.name===rig.bones[name]?.name+'.quaternion')?.createInterpolant();
      return {name,bone,seated:bone.quaternion.clone(),idle:track(idle),walk:track(walk)};
    });
    const side=R.cut.side;
    const lift=boarding?smoothstep(age,1.00,1.74):1-smoothstep(age,.59,1.57);
    const across=boarding?smoothstep(age,1.43,2.26):1-smoothstep(age,.65,1.41);
    const turn=boarding?smoothstep(age,1.38,2.37):1-smoothstep(age,.48,1.28);
    const saddle=boarding?smoothstep(age,1.32,mountEnd-.10):1-smoothstep(age,.37,1.50);
    const brace=boarding?smoothstep(age,.72,.98)*(1-smoothstep(age,1.92,2.41)):
      smoothstep(age,.43,.79)*(1-smoothstep(age,1.17,1.61));
    const walking=boarding?0:smoothstep(age,1.51,1.80)*(1-smoothstep(age,2.43,dismountEnd));
    const wave=boarding?smoothstep(age,1.34,1.70)*(1-smoothstep(age,1.92,2.38)):
      smoothstep(age,.40,.68)*(1-smoothstep(age,.97,1.34));
    const nearLeg=side>0?'Right':'Left';
    const farLeg=side>0?'Left':'Right';
    const stirrup=mount.reins.find(gear=>gear.foot===bones[nearLeg+'Foot'])?.stirrup;
    if (stirrup) stirrup.getWorldPosition(stirrupTarget).y+=.073;
    if (boarding && bones[farLeg+'Foot']) bones[farLeg+'Foot'].getWorldPosition(swingFoot);
    for (const pose of mount.transferPose) {
      const {name,bone,idle:idleTrack,walk:walkTrack,seated}=pose;
      if (idleTrack) bone.quaternion.fromArray(idleTrack.evaluate(idle.duration*.31));
      if (walkTrack && walking>0) bone.quaternion.slerp(transferRotation.fromArray(walkTrack.evaluate(euclideanModulo((age-1.52)*1.45,walk.duration))),walking);
      bone.quaternion.slerp(seated,saddle);
      if (name!==nearLeg+'UpLeg' && /UpLeg$/.test(name)) {bone.rotateX(-.28*wave);bone.rotateZ(-side*.26*wave);}
      if (name==='Spine') bone.rotateX(.26*brace);
      if (name==='Head') bone.rotateX(-.12*brace);
    }
    pivot.getWorldPosition(saddleHip);
    const seatHeight=saddleHip.y;
    const footX=boarding?side*.91:lane(T), footD=boarding?R.horseAt-.13:metres(T);
    const standingScale=1+(1-saddle)*(rig.spec.height*MS/mount.riderHeight-1);
    groundHip.set(footX,.94-.07*brace,-footD).lerp(saddleHip,across);
    groundHip.y=lerp(.94-.09*brace,seatHeight,lift)+.23*wave;
    groundHip.z+=.11*wave;
    pivot.position.copy(pivot.parent.worldToLocal(groundHip));
    pivot.scale.setScalar(standingScale);
    pivot.rotation.x*=saddle;
    pivot.rotation.y=side*(boarding?.82:-.60)*(1-turn);
    pivot.rotation.z=-side*(boarding?.22:.15)*brace;
    pivot.updateMatrixWorld(true);
    const grounded=boarding?1-smoothstep(age,.94,1.13):smoothstep(age,1.43,1.63);
    if (grounded>0 && bones.LeftToeBase && bones.RightToeBase) {
      const toe=Math.min(bones.LeftToeBase.getWorldPosition(groundHip).y,bones.RightToeBase.getWorldPosition(saddleHip).y);
      const correction=grounded*clamp(.052-toe,-.17,.22);
      pivot.getWorldPosition(groundHip).y+=correction;
      pivot.position.copy(pivot.parent.worldToLocal(groundHip));
      pivot.updateMatrixWorld(true);
    }
    const hand=bones[nearLeg+'Hand'], arm=bones[nearLeg+'Arm'], forearm=bones[nearLeg+'ForeArm'];
    if (hand && brace>.01) {
      const grip=actor.localToWorld(groundHip.set(side*.27,seatHeight-.12,-.05));
      const upper=arm.quaternion.clone(), lower=forearm.quaternion.clone();
      aimVolcanicRiderArm(bones,nearLeg,side,grip);
      arm.quaternion.slerp(upper,1-brace*.86);
      forearm.quaternion.slerp(lower,1-brace*.86);
    }
    const plant=boarding?smoothstep(age,.77,1.02)*(1-smoothstep(age,1.67,2.14)):
      smoothstep(age,.30,.62)*(1-smoothstep(age,.91,1.32));
    if (stirrup && plant>.01) reachStirrup(bones,nearLeg,stirrupTarget,side,plant);
    if (boarding && age>1.14&&age<2.48&&bones[farLeg+'Foot']) {
      const over=smoothstep(age,1.39,2.34);
      const arc=smoothstep(over,.10,.44)*(1-smoothstep(over,.68,1));
      swingFoot.set(lerp(footX+side*.16,swingFoot.x,over),lerp(lerp(.18,swingFoot.y,over),seatHeight+.10,arc),
        lerp(-footD+.15,swingFoot.z,over)+.29*arc);
      const weight=smoothstep(age,1.14,1.43)*(1-smoothstep(age,2.20,2.48));
      reachStirrup(bones,farLeg,swingFoot,-side,weight);
    }
    pivot.updateMatrixWorld(true);
  }
  function reachStirrup(bones,leg,target,side,weight) {
    const thigh=bones[leg+'UpLeg'], shin=bones[leg+'Leg'], foot=bones[leg+'Foot'];
    if (!thigh||!shin||!foot) return;
    const upper=thigh.quaternion.clone(), lower=shin.quaternion.clone();
    const a=thigh.getWorldPosition(groundHip).distanceTo(shin.getWorldPosition(liftKnee));
    const b=liftKnee.distanceTo(foot.getWorldPosition(saddleHip));
    const axis=aimDirection.subVectors(target,groundHip);
    const distance=clamp(axis.length(),Math.abs(a-b)+.001,a+b-.001);
    axis.normalize();
    liftKnee.set(side*.36,.08,-1).addScaledVector(axis,-liftKnee.dot(axis)).normalize();
    const along=(distance*distance+a*a-b*b)/(2*distance);
    liftKnee.multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along);
    aimBone(thigh,shin,liftKnee.x,liftKnee.y,liftKnee.z);
    axis.multiplyScalar(distance).sub(liftKnee);
    aimBone(shin,foot,axis.x,axis.y,axis.z);
    thigh.quaternion.slerp(upper,1-weight);
    shin.quaternion.slerp(lower,1-weight);
  }
  function renderPeople(T,n) {
    const R=J(T),d=metres(T);
    for (const cage of R.cages) {
      if(Math.abs(cage.d-d)>37) continue;
      const age=cage.openedAt===null?undefined:T.t-cage.openedAt;
      const prop={...cage,d:cage.d/DZ};
      const rendered=renderRewardProp(prop,T.t,n,age);
      if (age===undefined || !rendered) continue;
      const start=cagePrisoner(prop,0);
      const stepOff=WZ(prop.d)+(CAGE_DOOR.z+.14)*CAGE_SCALE;
      const exit={...start,stepOff,doorZ:start.doorZ-.05};
      rescuedElves.render(cage.index,exit,-Math.sign(cage.x)*2.2,3.35,age-CAGE_SWING-.42,n);
    }
  }
  function mark(T,point,radius,progress,color) {
    renderGroundImpactMark(T,point.x/BWW,point.d/DZ,radius,progress,color);
  }
  function renderImpactMarks(T,R) {
    for(const e of R.riders) {
      if(!e.dead && e.attack && !e.attack.struck && T.t-e.attack.at>.20)
        mark(T,e.attack,1.27,(T.t-e.attack.at)/1.25,'#ff9b61');
    }
    const dive=R.bird?.dive;
    if(R.bird && !R.bird.dead && dive && !dive.hit)
      mark(T,dive,1.38,(T.t-dive.at)/1.26,'#ffd469');
    for(const p of R.bounce) mark(T,{x:p.x0,d:p.d0},1.05,(T.t-p.at)/p.duration,'#f0a263');
    if(R.phase!=='chase' || T.crossing.death) return;
    const {releaseAt}=CYCLOPS_MOTION;
    for(const giant of R.giants) {
      const shot=giant.swing;
      if(!shot || shot.age>=releaseAt || shot.d*DZ+chaseRockImpact>=-camera.position.z) continue;
      renderGroundImpactMark(T,shot.lx,shot.d,chaseRockImpact,shot.age/(releaseAt+chaseRockFlight),'#ffae5a',true);
    }
    for(const rock of T.refuge.rocks) {
      if(!rock.landed)
        renderGroundImpactMark(T,rock.lx,rock.d,chaseRockImpact,(releaseAt+rock.age)/(releaseAt+rock.flight),'#ff8a46',true);
    }
  }
  function draw(T) {
    const R=J(T),C=T.crossing,d=metres(T),age=T.t-R.phaseAt;
    iconButton(BTN.pause.x,BTN.pause.y,'pause');iconButton(BTN.mute.x,BTN.mute.y,'mute');drawHearts(T);
    const y=hudTextFloor()+28;
    let title=labels[R.phase] ? say(...labels[R.phase]) : '', detail='', hintAge=age;
    let rescueHint=false;
    if (R.phase==='rescue') {
      const opened=R.cages.filter(c=>c.openedAt!==null).length;
      rescueHint=opened===0;
      if (rescueHint) detail=say('Mantén Disparar y apunta a cada diamante','Hold Shoot and aim at each diamond');
      else detail=say(`${opened}/4 arqueras · Cuatro diamantes por jaula`,`${opened}/4 archers · Four diamonds per cage`);
    }
    if (R.phase==='riders') {
      const remaining=riderEntries.length-R.riders.filter(e=>e.dead).length;
      detail=say(`Jinetes restantes · ${remaining}/4`,`Riders left · ${remaining}/4`);
    }
    if (R.phase==='ride' && R.bird && !R.bird.dead) {
      title=say('¡Dispara al águila negra!','Shoot the black eagle!');
      hintAge=T.t-R.bird.spawnedAt;
    }
    if (R.phase==='gate') {
      if (R.prisms.some(e=>!e.dead)) detail=say('Los amarillos te devuelven la flecha','Yellow diamonds reflect your arrow');
      else {
        title=say('Abre el portón','Open the gate');detail=say(
          `${R.gate.locks.filter(e=>!intact(e)).length}/6 diamantes`,`${R.gate.locks.filter(e=>!intact(e)).length}/6 diamonds`);
        hintAge=T.t-(R.gate.prismsClearedAt??R.phaseAt);
      }
    }
    if (R.phase==='chase') {
      const seconds=Math.ceil(chaseTime-R.chaseAge);
      detail=say(`Resiste ${seconds} s más`,`Hold on for ${seconds} more seconds`);
    }
    if (R.phase==='roots' && R.rootsAt!==null) {
      title=say('Cruza el puente de raíces','Cross the root bridge');
      hintAge=T.t-R.rootsAt;
    }
    if (C.death) {
      title=say('Volviendo al punto seguro','Returning to the checkpoint');
      const seconds=Math.max(1,Math.ceil((R.phase==='chase'?chaseRespawn:1.04)-(T.t-C.death.at)));
      detail=say(`Reintento en ${seconds} s`,`Retry in ${seconds} s`);
    }
    const persistent=rescueHint||R.phase==='gate'||R.phase==='chase';
    if (C.death || persistent || hintAge<2.7) {
      ctx.save();
      if(!C.death&&!persistent)ctx.globalAlpha=1-smoothstep(hintAge,2.25,2.7);
      if(title) textO(title,CX,y,20,'#ffe0a4');
      if(detail) textO(detail,CX,y+25,16,'#fff2d5');
      ctx.restore();
    }
    for(const e of alive(R.riders)) {
      const [x0,y0]=sp(e.lx,e.d,2.84);
      if(x0>20&&x0<W-20&&y0>y+46&&y0<H-76) bar(x0,y0,47,e.hp/e.max,'#eb9567');
    }
    if(R.bird&&!R.bird.dead){
      const e=R.bird;
      drawBlackEagleHealth(e.lx,e.d,e.h,e.hp,e.max);
    }
    drawFx();
    drawCrossingAim(C.aim);
  }
  const board = T => J(T).onLog;
  const boardLift = T => {
    const C=T.crossing, broken=J(T).logBreak;
    return (boardHeight+C.lift*.90)*(broken?1-smoothstep(T.t-broken.at,.05,.56):1);
  };
  const logLandingBlend = T => J(T).phase==='turn' ? smoothstep(T.t-J(T).phaseAt,logLandAt,logLandAt+.22) : null;
  const logTransform = () => art?.log;
  const showPlayer = T => {
    const R=J(T);
    if (R.phase==='dismount' || R.phase==='mount' && T.t-R.phaseAt>=mountStart) return false;
    return !isRide(R) || Boolean(T.crossing.death && T.t-T.crossing.death.at>=.12);
  };
  const playerLift = T => J(T).phase==='turn' ? T.crossing.lift : 0;
  const finaleAim = T => J(T).phase==='reunion' ? smoothstep(T.t-J(T).phaseAt,reunionBowStart,3.48)*.91 : 0;
  const riderBite = (e,t) => e.refugeRider && e.attack ? (t-e.attack.at-biteAt+HYENA_BITE.impact)/HYENA_BITE.duration : -1;
  const bowHeight = T => isRide(J(T)) ? 2.72+T.crossing.lift*.34 : CROSSING_AIM.height;
  return { active, initialize, preload, preloadAudio, updateAudio, prepareRiders, controlled, shootable, aim, update, cameraView, renderScenery,
    renderPeople, draw, board, boardLift, logLandingBlend, logTransform, showPlayer, playerLift, finaleAim, riderBite, bowHeight };
})();
