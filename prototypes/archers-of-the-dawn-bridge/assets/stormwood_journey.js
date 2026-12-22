const stormwoodJourney = (() => {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const spanStart=48, tileSize=1.70, tileGap=1.25, tilePitch=tileSize+tileGap;
  const route = {
    fire: { x: .6, d: 6 }, frozen: 18, ice: { x: 0, d: 27 }, cage: 39,
    spanStart, spanEnd:spanStart+3*tilePitch+.74, tileSize, trail: 63, trailEnd: 117, return: 135, gate: 167, chaseEnd: 172,
  };
  const throwMotion = { windupStart: .65, releaseAt: 1.16, releaseFrame: .97, throwTime: 2.28, releasePoint: [.02,.71,.55] };
  const holdTime = 21, finalWaveCount = 7;
  const pathWidth = 2.7;
  const iceColor = '#92edff', crystalColor = '#ff515e', cageColor = '#c8ff89';
  const active = T => Boolean(T.refuge?.stormwoodJourney && T.crossing);
  const J = T => T.refuge.stormwoodJourney;
  const depth = T => T.crossing.d * DZ;
  const lane = T => WX(T.px);
  const say = (es,en) => languageText(es,en);
  const pathX = d => -16.6 * smoothstep(d, route.trail, 81) * (1 - smoothstep(d, 107, route.trailEnd));
  const floor = d => -5.6 * smoothstep(d, route.trail, 83) * (1 - smoothstep(d, 109, route.trailEnd));
  const fireSupply = () => ({ lx: route.fire.x / BWW, d: route.fire.d / DZ });
  const controlled = T => !['reveal','gate'].includes(J(T).phase);
  const shootable = T => controlled(T) && ['frozen','cage','trail'].includes(J(T).phase);
  const bowHeight = () => CROSSING_AIM.height;
  const showPlayer = T => !T.crossing.fall||T.crossing.fall.y>-7.5;
  const board = () => false;
  const playerLift = T => T.crossing.lift;
  const finaleAim = () => 0;
  const rayPoint = new THREE.Vector3(), sphere = new THREE.Sphere();
  const target = (x,d,h,radius) => ({x,d,h,radius,hitAt:null});
  const faceTargets = (d, offsets) => offsets.map(([x,y,z])=>target(x,d+z,y,.43));
  function move(T,x,d) { T.px=x/BWW; T.crossing.d=d/DZ; }
  function checkpoint(T,d=depth(T),x=lane(T)) {
    T.crossing.safeD=d/DZ; T.crossing.safeLx=x/BWW;
  }
  function phase(T,name,keepMoving=false) {
    const R=J(T);
    R.phase=name; R.since=T.t;
    T.arrows.length=0;
    if (keepMoving) endCrossingAim();
    else cancelCrossingInput();
    events.push({stormwoodJourney:name,t:T.t,d:depth(T)});
  }
  function initialize(T) {
    const tiles=Array.from({length:6},(_,i)=>({
      x:(i%2?1:-1)*tilePitch*.5,d:spanStart+tileGap+tileSize*.5+Math.floor(i/2)*tilePitch,index:i,fallsAt:null,fell:false,
    }));
    T.refuge.stormwoodJourney={
      phase:'fire',since:0,tiles,
      crystals:faceTargets(route.frozen,[[-1.52,1.14,-1.17],[1.57,1.28,-1.12],[-.79,2.45,-1.19],[.75,3.03,-.84]]),
      flames:faceTargets(route.cage,[[-2.12,.75,-1.41],[2.12,.79,-1.41],[-1.10,1.84,-1.40],[1.12,1.73,-1.40]]),
      frozenAt:null,cageAt:null,iceAt:null,closedAt:null,rocks:[],eagles:[],fallenEagles:[],throwers:[],
      obstacles:[
        {d:81,offset:-1.2,width:1.39,length:.96,yaw:-.21,model:'Roca_del_sendero',scale:1},
        {d:88,offset:1.15,width:1.48,length:.62,yaw:.54,model:'Tronco_caido',scale:1},
        {d:98,offset:-1.22,width:1.29,length:.87,yaw:.32,model:'Roca_del_sendero',scale:.93},
        {d:106,offset:1.23,width:1.37,length:.58,yaw:-.42,model:'Tronco_caido',scale:.94},
      ],grace:0,
    };
    T.crossing.fireSupply=fireSupply();
    T.horseLevel=null;
    move(T,0,2);
    checkpoint(T);
    preload();
  }
  function preload() {
    prepareStormwoodBosses(true);
    prepareStormwoodBear();
    stormwoodRouteArt.preload(route);
  }
  function targets(T) {
    const R=J(T);
    if (R.phase==='frozen') return R.crystals.filter(e=>e.hitAt===null);
    if (R.phase==='cage') return R.flames.filter(e=>e.hitAt===null);
    if (R.phase==='trail') return [...R.eagles,...R.throwers].filter(e=>!e.actor.dead);
    return [];
  }
  function aim(T, ray) {
    let distance=65, result=null;
    for (const e of targets(T)) {
      sphere.center.set(e.x,e.h,-e.d); sphere.radius=e.radius+.18;
      if (!ray.intersectSphere(sphere,rayPoint)) continue;
      const gap=ray.origin.distanceTo(rayPoint);
      if (gap<distance) { result=e; distance=gap; }
    }
    if (result) return {lx:result.x/BWW,d:result.d/DZ,h:result.h};
    ray.at(distance,rayPoint);
    return {lx:rayPoint.x/BWW,d:-rayPoint.z/DZ,h:rayPoint.y};
  }
  function aimHint(T) {
    const d=depth(T), x=lane(T);
    return targets(T).filter(e=>e.d>=d-1 && e.d<=d+30)
      .sort((a,b)=>a.d+.65*Math.abs(a.x-x)-b.d-.65*Math.abs(b.x-x))[0];
  }
  function shoot(T, shot) {
    const C=T.crossing;
    if (!shot||C.aim||T.t-C.shotAt<.32||!shootable(T)) return;
    const hint=shot===true?aimHint(T):null;
    if (hint) shot={lx:hint.x/BWW,d:hint.d/DZ,h:hint.h};
    fireCrossingArrow(T,shot);
    const arrow=T.arrows.at(-1), cold=J(T).iceAt!==null;
    arrow.ice=cold;
    if(cold) arrow.fire=false;
    arrow.expiresAt=T.t+2.8;
  }
  function hit(T,e,arrow) {
    const R=J(T);
    const [x,y]=sp(e.x/BWW,e.d/DZ,e.h);
    if(e.actor) {
      e.actor.hp--; e.actor.flash=.16;
      burst(x,y,9,iceColor,160,.37,2.2,'shard');
      if(e.actor.hp>0)return;
      if(e.actor.kind==='forestEagle') {e.actor.dead=true;e.actor.deathAt=T.t;R.fallenEagles.push(e.actor);}
      else killEnt(e.actor,false);
      events.push({stormwoodTrailDefeated:e.actor.kind==='forestEagle'?'eagle':'faun',t:T.t});
      return;
    }
    const frozen=R.phase==='frozen';
    if(frozen ? !arrow.fire : !arrow.ice)return;
    e.hitAt=T.t;
    burst(x,y,18,frozen?crystalColor:cageColor,181,.54,2.7,'shard');
    sfx(frozen?'fortressGem':'refugeIceShatter');
    if(frozen && R.crystals.every(mark=>mark.hitAt!==null)){
      R.frozenAt=T.t;
      sfx('refugeIceShatter'); shake(4.1,.34);
      events.push({stormwoodRescue:'ice',count:4,t:T.t});
    }
    if(!frozen && R.flames.every(mark=>mark.hitAt!==null)){
      R.cageAt=T.t;
      sfx('woodCreak'); sfx('archersJoin');
      events.push({stormwoodRescue:'fire',count:4,t:T.t});
    }
  }
  function arrows(T,dt) {
    const marks=targets(T);
    for(const a of T.arrows) {
      const x=WX(a.lx), y=a.h,d=a.d*DZ;
      a.lx+=a.vlx*dt;a.h+=a.vh*dt;a.d+=a.vd*dt;
      const dx=WX(a.lx)-x,dy=a.h-y,dz=a.d*DZ-d,span=dx*dx+dy*dy+dz*dz;
      let first=null,u0=Infinity;
      for(const e of marks) {
        if(e.hitAt!==null||e.actor?.dead)continue;
        const u=clamp(((e.x-x)*dx+(e.h-y)*dy+(e.d-d)*dz)/Math.max(span,.00001),0,1);
        if(u<u0&&Math.hypot(e.x-x-u*dx,e.h-y-u*dy,e.d-d-u*dz)<e.radius) {first=e;u0=u;}
      }
      if(first){hit(T,first,a);a.dead=true;}
      if(T.t>=a.expiresAt||a.h<floor(a.d*DZ)-.7)a.dead=true;
    }
    T.arrows=T.arrows.filter(a=>!a.dead);
  }
  function hurt(T,reason) {
    if(T.t>=J(T).grace) loseCrossingLife(T,reason);
  }
  function spawnTrail(T) {
    const R=J(T);
    for(const [index,d] of [93,102].entries()) {
      const x=pathX(d)+(index?7.4:-7.6), h=floor(d)+1.1;
      const actor={type:'boss',kind:'cyclops',refugeBoss:true,refugeSlot:3+index,stormwoodRole:'faun',
        stormwoodOrder:index,stormwoodActorSlot:3+index,smallFaun:true,forestFloor:floor(d)-.55,
        hp:4,max:4,hw:.23,dep:4,flash:0,yaw:Math.atan2(pathX(d)-x,d-79),lx:x/BWW,d:d/DZ,healthHeight:STORMWOOD_FAUN_HEIGHTS[3+index]};
      T.ents.push(actor);
      R.throwers.push({...target(x,d,h+1.45,2.0),actor,next:T.t+3.2+index*1.9,index});
    }
    for(const [index,d] of [87,105].entries()) {
      const x=pathX(d)+4*(index?1:-1), h=floor(d)+6.7;
      const actor={kind:'forestEagle',index,type:'bird',forestFloor:floor(d),h,d:d/DZ,lx:x/BWW,hp:3,max:3,flash:0,yaw:0,pitch:0,bank:0};
      T.ents.push(actor);
      R.eagles.push({...target(x,d,h,1.5),actor,center:d,index});
    }
  }
  function releaseOrigin(e) {
    const [x,y,z]=throwMotion.releasePoint, height=e.healthHeight;
    const sin=Math.sin(e.yaw), cos=Math.cos(e.yaw);
    return {x:WX(e.lx)+(x*cos+z*sin)*height,y:(e.forestFloor??0)+y*height,z:WZ(e.d)+(z*cos-x*sin)*height};
  }
  function launchStone(T,e,x,d,y) {
    const R=J(T);
    R.rocks.push({from:releaseOrigin(e),
      lx:x/BWW,d:d/DZ,targetY:y,age:0,flight:1.42,radius:.69,seed:R.rocks.length+.3,fiery:true});
    playCombat('stoneCrash',.4,0,'wood',.79);
    events.push({stormwoodRock:'trail',t:T.t});
  }
  function trailThreats(T,dt) {
    const R=J(T),d=depth(T);
    for(const prey of R.eagles) {
      const e=prey.actor;
      if(e.dead)continue;
      const angle=T.t*.95+prey.index*2.2;
      prey.d=prey.center+Math.cos(angle)*3.7;
      prey.x=pathX(prey.center)+Math.sin(angle)*5.2;
      prey.h=floor(prey.center)+5.8+1.13*Math.sin(angle*1.9);
      Object.assign(e,{lx:prey.x/BWW,d:prey.d/DZ,h:prey.h,yaw:angle+.25,bank:.36*Math.sin(angle),pitch:0});
      e.flash=Math.max(0,e.flash-dt);
    }
    R.fallenEagles=R.fallenEagles.filter(e=>T.t-e.deathAt<FOREST_EAGLES.fallTime);
    for(const prey of R.throwers) {
      const e=prey.actor;
      if(e.dead)continue;
      e.flash=Math.max(0,e.flash-dt);
      if(e.swing){
        const shot=e.swing, before=shot.age; shot.age+=dt;
        if(before<throwMotion.releaseAt&&shot.age>=throwMotion.releaseAt)launchStone(T,e,shot.x,shot.d,shot.h);
        if(shot.age>=throwMotion.throwTime){e.swing=null;prey.next=T.t+2.8+prey.index*.55;}
      } else if (d>=route.trail+4 && Math.abs(prey.d-d)<29 && T.t>=prey.next) {
        e.yaw=Math.atan2(lane(T)-prey.x,prey.d-d);
        e.swing={age:0,throwFaun:true,x:lane(T),d:d+1.2,h:floor(d+1.2)};
        playCombat('woodCreak',.37,0,'wood',.88);
      }
    }
    for(const rock of R.rocks) {
      rock.age+=dt;
      if(rock.landed||rock.age<rock.flight)continue;
      rock.landed=true;
      const x=WX(rock.lx),z=rock.d*DZ;
      const [sx,sy]=sp(rock.lx,rock.d,rock.targetY+.36);
      burst(sx,sy,22,'#ff6644',248,.57,2.9,'shard');
      playCombat('stoneCrash',.84,0,'ogreFall',.76);
      if(Math.hypot(lane(T)-x,d-z)<1.3&&T.crossing.lift<.85)hurt(T,say('Te alcanzó una roca ardiente','A burning boulder hit you'));
    }
    R.rocks=R.rocks.filter(rock=>rock.age<rock.flight+.72);
  }
  function onTrailObstacle(R,x,d,lift) {
    if(lift>.68)return false;
    return R.obstacles.some(obstacle=>{
      const {d:at,offset,width,length,yaw}=obstacle;
      if(Math.abs(d-at)>2)return false;
      const dx=x-pathX(at)-offset, dz=d-at;
      const sin=Math.sin(yaw),cos=Math.cos(yaw);
      return ((dx*cos+dz*sin)/width)**2+((dz*cos-dx*sin)/length)**2<1;
    });
  }
  function advanceTrail(T,dt,action,side,forward,max) {
    const R=J(T),C=T.crossing,d=depth(T),x=lane(T), motion=FORTRESS_CROSSING;
    ({side,forward}=horseLevel.footInput(T,dt,side,forward));
    const magnitude=Math.hypot(side,forward), steering=Math.max(1,magnitude);
    const desiredRun=smoothstep(magnitude,.48,.99)*lerp(.67,1,smoothstep(Math.abs(forward),.14,.78));
    const ease=1-Math.exp(-dt*14);
    const jump=advanceCrossingJump(T,dt,action,forward>.15&&desiredRun>.43);
    C.lift=jump.lift;
    const speed=lerp(motion.walk,motion.run,desiredRun)*(C.aim ? .72 : 1);
    const travel=jump.takingOff?0:speed*jump.landingPace*dt/steering;
    const incline=(pathX(d+.28)-pathX(d-.28))/.56;
    let nextD=clamp(d+forward*travel/Math.hypot(1,incline),route.trail-1,max);
    let center=pathX(nextD),nextX=center+clamp(x-pathX(d)+side*travel,-pathWidth,pathWidth);
    if(onTrailObstacle(R,nextX,nextD,C.lift)){
      const shift=nextX-center+pathX(d);
      if(!onTrailObstacle(R,shift,d,C.lift)){nextX=shift;nextD=d;}
      else if(!onTrailObstacle(R,x+center-pathX(d),nextD,C.lift))nextX=x+center-pathX(d);
      else {nextX=x;nextD=d;}
    }
    move(T,nextX,nextD);
    const dx=nextX-x,dz=nextD-d,moved=Math.hypot(dx,dz);
    C.walkBlend=lerp(C.walkBlend,clamp(moved/(motion.walk*dt)*1.38,0,1),ease);
    C.runBlend=lerp(C.runBlend,moved>.001?desiredRun:0,ease);
    C.strafeBlend=lerp(C.strafeBlend,0,ease);
    C.diagonalBlend=lerp(C.diagonalBlend,0,ease);
    C.backBlend=lerp(C.backBlend,0,ease);
    C.stride+=moved/lerp(motion.walkStride,motion.runStride,C.runBlend);
    if(moved>.001)T.moved=true;
    const aiming=crossingAimActive(C.aim),releasing=T.t-C.shotAt<.22;
    let yaw=moved>.002?Math.atan2(-dx,dz):C.yaw;
    if(aiming){
      const target=crossingAimPoint(T,C.aim);
      const dx=WX(target.lx)-nextX,dz=target.d*DZ-nextD;
      yaw=Math.atan2(-dx,dz);
      C.bowPitch=Math.atan2(target.h-floor(nextD)-CROSSING_AIM.height-C.lift,Math.hypot(dx,dz));
    } else if(releasing) yaw=C.shotYaw;
    else C.bowPitch=0;
    const angle=yaw-C.yaw;
    C.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*(aiming||releasing?22:12));
    trailThreats(T,dt);
  }
  function bearEntity(d) {
    return {type:'boss',kind:'troll',refugeBoss:true,refugeSlot:0,stormwoodRole:'bear',stormwoodOrder:0,
      hp:1530,max:1530,healthHeight:9.8,lx:0,d:d/DZ,hw:.32,dep:7.8,flash:0,walkPhase:0,yaw:Math.PI,speed:11.8};
  }
  function startBattle(from) {
    const {score,lives}=from;
    const clearedTrail=from.refuge?.stormwoodJourney;
    const kills=clearedTrail ? from.kills+clearedTrail.eagles.filter(e=>e.actor.dead).length : from.kills;
    down.clear(); cancelCrossingInput();
    reset(1);
    const T=state;
    T.lives=lives||LEVEL_LIVES;
    T.score=score; T.kills=kills; T.archers=T.peak=T.shown=5;
    T.hornDuration=0;
    T.refuge={mission:3,chapter:'stormwood',stormwoodFinale:{held:true,bear:null,fauns:0,nextFaun:3.2,waves:0,nextWave:1.7}};
    refugeBridge.initialize(T);
    const bear=bearEntity(65);bear.forestWaiting=true;bear.yaw=0;
    T.refuge.stormwoodFinale.bear=bear;
    T.ents.push(bear);T.trollIn=true;
    scene='play';sceneT=0;startAudio();
    events.push({stormwoodJourney:'battle',t:T.t});
  }
  function advanceBattle(T,makeFaun,announce) {
    const R=T.refuge, battle=R.stormwoodFinale;
    const {bear}=battle;
    if(battle.held&&T.t>=holdTime) {
      battle.held=false; bear.forestWaiting=false;
      bear.roar={age:0}; T.banner={txt:say('¡El grizzly avanza!','The grizzly advances!'),t:2.3,col:'#ffc590'};
      events.push({stormwoodBear:'released',t:T.t});
    }
    if(battle.fauns<5&&T.t>=battle.nextFaun&&R.cyclopes.filter(e=>!e.dead).length<2) {
      const i=battle.fauns++, slot=[3,4,0,1,2][i], height=STORMWOOD_FAUN_HEIGHTS[slot];
      const e=makeFaun(T,slot,i);
      Object.assign(e,{stormwoodRole:'faun',stormwoodActorSlot:slot,stormwoodOrder:i,fireThrow:true,
        smallerFaun:slot>=3,melee:false,longRange:true,firstThrow:true,healthHeight:height,
        d:155+(i%2)*17,stopD:slot>=3?48:59,speed:11.3+slot*.3,nextThrow:T.t,
        hp:slot>=3?360+T.archers*3.3:550+T.archers*4,max:slot>=3?360+T.archers*3.3:550+T.archers*4});
      R.cyclopes.push(e);
      announce(T,e);
      battle.nextFaun=T.t+(i<2?7.1:8.8);
      events.push({stormwoodBoss:'faun-thrower',order:i+1,t:T.t});
    }
    if(battle.waves<finalWaveCount&&T.t>=battle.nextWave) {
      const live=T.ents.filter(e=>e.type==='orc'&&!e.dead).length;
      const number=Math.min(44+(battle.waves%3)*4,158-live);
      for(let i=0;i<number;i++) {
        const x=(i%11-5)*.164+(rng()-.5)*.05;
        const orc=spawnOrc(i%11===6?'thrower':'grunt',x);
        orc.d=95+Math.floor(i/11)*9+rng()*7;
        stormwood.mixOrc(orc,i%2===0);
      }
      battle.nextWave=T.t+6.6;
      battle.waves++;
      events.push({stormwoodOrcWave:number,t:T.t});
    }
    return bear.dead&&battle.fauns===5&&R.cyclopes.every(e=>e.dead)&&battle.waves===finalWaveCount;
  }
  function update(T,dt,action,shot) {
    const R=J(T), C=T.crossing, d=depth(T), age=T.t-R.since;
    if(C.fall){
      const fall=C.fall;
      fall.age+=dt;
      fall.y=fall.start-CROSSING_FALL.speed*fall.age-.5*CROSSING_FALL.gravity*fall.age**2;
      const drift=dt*Math.exp(-fall.age*3.5);
      fall.x+=fall.vx*drift;fall.z+=fall.vz*drift;
      if(fall.age>=1.55){
        C.fall=null;
        for(const tile of R.tiles){tile.fallsAt=null;tile.fell=false;}
        respawnCrossing(T);R.grace=T.t+1.6;
      }
      return;
    }
    if(C.death){
      if(!C.fall&&T.t-C.death.at>=1.08){respawnCrossing(T);R.grace=T.t+1.6;}
      return;
    }
    for(const tile of R.tiles) {
      if(tile.fell||tile.fallsAt===null||T.t<tile.fallsAt)continue;
      tile.fell=true;
      playCombat('stoneCrash',.44,0,'wood',.85);
      events.push({stormwoodFloorFell:tile.index+1,t:T.t});
    }
    const {side,forward}=horseLevel.controls();
    if(R.phase==='reveal'){
      if(age>=.65&&!R.initialRoar){R.initialRoar=true;R.bear.roar={age:0};}
      if(R.bear.roar)advanceBossRoar(R.bear,dt);
      if(age>=3.27)phase(T,'chase');
      return;
    }
    if(R.phase==='chase'){
      // Keep the sprint moving while the reversed camera faces the pursuing bear.
      const stride=6.25*dt;
      move(T,lerp(lane(T),clamp(lane(T)+side*dt*2.2,-2.65,2.65),.95),Math.min(route.chaseEnd,d+stride));
      C.walkBlend=1;C.runBlend=1;C.yaw=-side*.15;C.stride+=stride/2.8;
      R.bear.d=(depth(T)-lerp(15.2,7.8,smoothstep(depth(T),route.return,route.chaseEnd)))/DZ;
      R.bear.lx=lerp(R.bear.lx,T.px*.46,dt*3);
      advanceBossWalk(R.bear,dt*1.12);
      if(depth(T)>=route.chaseEnd) {
        R.closedAt=T.t; R.bear.d=(route.gate-2.85)/DZ;
        C.runBlend=0;C.walkBlend=0;C.yaw=0;
        phase(T,'gate');
      }
      return;
    }
    if(R.phase==='gate'){
      if(age>=.14&&!R.gateSound){R.gateSound=true;sfx('fortressPortcullis');playCombat('stoneCrash',.67,0,'wood',.71);shake(4.3,.36);}
      if(age>=1.63&&!R.secondRoar){R.secondRoar=true;R.bear.roar={age:0};}
      if(R.bear.roar)advanceBossRoar(R.bear,dt);
      if(age>=4.46)startBattle(T);
      return;
    }
    const max={
      fire:route.fire.d+1.5,
      frozen:R.frozenAt===null?route.frozen-3.02:route.cage-3.05,
      ice:route.cage-3.05,
      cage:R.cageAt===null?route.cage-3.05:route.spanStart-1.2,
      span:route.trail+.1,
      trail:R.throwers.concat(R.eagles).some(e=>!e.actor.dead)?112:route.trailEnd+1.2,
      outbound:route.return,
    }[R.phase];
    const previousX=lane(T);
    const track=R.phase==='span' ? {center:()=>0,half:WX(FORTRESS_CROSSING.reach),pillars:[route.spanStart,route.spanEnd]} : null;
    if(R.phase==='trail')advanceTrail(T,dt,action,side,forward,max);
    else horseLevel.advanceOnFoot(T,dt,action,side,forward,1,max,track);
    C.zoom=lerp(C.zoom,crossingZoomGoal,1-Math.exp(-dt*8.5));
    if(R.phase==='cage'){
      const edge=2.88, near=route.cage-1.78, far=route.cage+1.68;
      if(Math.abs(lane(T))<edge && depth(T)>near && depth(T)<far){
        if(Math.abs(previousX)>=edge) T.px=Math.sign(previousX)*edge/BWW;
        else C.d=(d>=far?far:near)/DZ;
        if(T.t>=(R.cageBumpAt??-Infinity)){
          R.cageBumpAt=T.t+.45;
          playCombat('woodCreak',.24,0,'wood',.85);
          events.push({stormwoodCageBlocked:true,t:T.t});
        }
      }
    }
    const now=depth(T);
    const nearby=point=>Math.hypot(lane(T)-point.x,now-point.d)<1.76;
    if(R.phase==='fire'&&nearby(route.fire)){
      C.supplies=true;C.supplyPickupAt=T.t;T.fire=1;
      pop(CX,121,say('FLECHAS DE FUEGO','FIRE ARROWS'),'#ffdf8f',22,1.1);sfx('fortressFirePickup');
      events.push({fortressSupply:true,t:T.t});
      phase(T,'frozen',true);
    } else if(R.phase==='frozen'&&R.frozenAt!==null&&now>route.ice.d-3)phase(T,'ice',true);
    else if(R.phase==='ice'&&Math.abs(now-route.ice.d)<1.10&&Math.abs(lane(T)-route.ice.x)<2.40){
      R.iceAt=T.t;T.fire=0; sfx('runeGood');
      pop(CX,121,say('FLECHAS DE HIELO','ICE ARROWS'),iceColor,22,1.1);
      phase(T,'cage',true);
    } else if(R.phase==='cage'&&R.cageAt!==null&&now>route.spanStart-2){
      checkpoint(T,route.spanStart-1.25,lane(T));
      phase(T,'span');
    } else if(R.phase==='span'){
      if(now>route.spanStart&&now<route.spanEnd&&C.lift<.065){
        const tile=R.tiles.find(e=>!e.fell&&Math.abs(e.d-now)<=tileSize/2&&Math.abs(e.x-lane(T))<=tileSize/2);
        if(!tile){
          C.fall={x:lane(T),y:C.lift,start:C.lift,z:-now,age:0,airTime:1,
            vx:(lane(T)-previousX)*.55/dt,vz:(d-now)*.55/dt,lean:lane(T)<previousX?.47:-.47};
          C.jumpAge=null;C.jumpFrame=clamp(C.jumpFrame,1.27,1.40);C.lift=0;
          sfx('archerFall');
          loseCrossingLife(T,say('Caíste al bosque','You fell into the forest'));
          return;
        }
        if(tile.fallsAt===null){
          tile.fallsAt=T.t+PILLAR_COLLAPSE_DELAY;
          playCombat('stoneCrash',.24,0,'ogreFall',1.12);
        }
      }
      if(now>=route.trail-.55){
        for(const tile of R.tiles)tile.fallsAt??=T.t+.4+tile.index*.20;
        spawnTrail(T); checkpoint(T,route.trail+.5,0);phase(T,'trail');
      }
    } else if(R.phase==='trail'&&now>=route.trailEnd){
      R.rocks.length=0; phase(T,'outbound');checkpoint(T);
    } else if(R.phase==='outbound'&&now>=route.return-.12){
      R.bear=bearEntity(now-18);T.ents.push(R.bear);
      stopStormThunder?.();
      phase(T,'reveal');
    }
    if(!C.death){shoot(T,shot);arrows(T,dt);}
  }
  const eye=new THREE.Vector3(), look=new THREE.Vector3(), trailSubject=new THREE.Vector3();
  function frameTrail(T,d,x,y) {
    const C=T.crossing,offset=x-pathX(d),zoom=clamp(1+C.zoom*.27,.70,1.52);
    const reach=6.5*zoom, back=d-reach, ahead=d+6.55;
    eye.set(pathX(back)+offset*.78,Math.max(y+3.27,floor(back)+3.46),-back);
    trailSubject.set(x,y+1.29+C.lift*.4,-d);
    const obstruction=stormwoodWoodland.cameraObstruction(eye,trailSubject);
    if(obstruction>0){
      const clearBack=back+2.65*obstruction;
      eye.set(pathX(clearBack)+offset*lerp(.78,.52,obstruction),
        Math.max(y+3.27,floor(clearBack)+3.46)+obstruction*1.38,-clearBack);
    }
    const fov=54+obstruction*4.5;
    const range=ahead+eye.z;
    const subjectYaw=Math.atan2(x-eye.x,d+eye.z);
    const trailYaw=Math.atan2(pathX(ahead)+offset*.40-eye.x,range);
    const halfHeight=fov*Math.PI/360;
    const halfView=Math.atan(Math.tan(halfHeight)*camera.aspect);
    const yaw=subjectYaw+clamp(trailYaw-subjectYaw,-halfView*.54,halfView*.54);
    const forward=Math.hypot(range,Math.tan(yaw)*range);
    const subjectPitch=Math.atan2(trailSubject.y-eye.y,Math.hypot(x-eye.x,d+eye.z));
    const trailPitch=Math.atan2(lerp(y,floor(ahead),.62)+1.54+C.lift*.24-eye.y,forward);
    const pitch=subjectPitch+clamp(trailPitch-subjectPitch,-halfHeight*.57,halfHeight*.57);
    camera.position.copy(eye);
    look.set(eye.x+Math.tan(yaw)*range,eye.y+Math.tan(pitch)*forward,-ahead);
    return fov;
  }
  function cameraView(T) {
    const R=J(T),C=T.crossing,d=depth(T),x=lane(T),age=T.t-R.since;
    const tilt=R.phase==='reveal'?Math.PI*smoothstep(age,.05,1.02):R.phase==='chase'?Math.PI:
      R.phase==='gate'?Math.PI*(1-smoothstep(age,2.71,4.32)):0;
    const back=Math.cos(tilt), reverse=(1-back)*.5;
    const distance=(7.4+7.8*reverse)*(1+C.zoom*.42);
    const y=floor(d), shake=T.shakeM*.035;
    eye.set(x+Math.sin(tilt)*distance+(fxr()-.5)*shake,y+4.0+reverse*3.4,-d+distance*back);
    look.set(lerp(x,pathX(d+4),R.phase==='trail'?.35:0),y+1.65+C.lift*.27+reverse*.48,-d-3.9*back);
    camera.position.copy(eye);
    let fov=lerp(49,57,reverse);
    if(R.phase==='trail') fov=frameTrail(T,d,x,y);
    if(R.phase==='span'||R.phase==='cage'&&R.cageAt!==null){
      const approach=smoothstep(d,route.spanStart-7.8,route.spanStart-1.35);
      const overview=C.fall?1:approach*(1-smoothstep(d,route.spanEnd-.42,route.spanEnd+2.25));
      const offset=Math.max(0,route.spanStart-1.35-d);
      const middle=-(route.spanStart+route.spanEnd)*.5+offset*1.28;
      fov=frameCrossingPillars(look,fov,middle,x*.34*(1-overview),overview);
    }
    if(R.phase==='reveal'){
      const focus=smoothstep(age,.40,1.14)*(1-smoothstep(age,2.18,3.27));
      fov=frameBossArrival(R.bear,look,fov,focus,smoothstep(age,.50,2.32));
    }
    camera.lookAt(look);
    camera.fov=fov;camera.zoom=1;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function draw(T) {
    const R=J(T),C=T.crossing;
    iconButton(BTN.pause.x,BTN.pause.y,'pause');iconButton(BTN.mute.x,BTN.mute.y,'mute');drawHearts(T);
    const label={
      fire:['Recoge las flechas de fuego','Pick up the fire arrows'],
      frozen:R.frozenAt===null?['Derrite los cristales con fuego','Melt the crystals with fire']:['Libertad para las elfas','The elves are free'],
      ice:['Recoge las flechas de hielo','Pick up the ice arrows'],
      cage:R.cageAt===null?['Apaga las llamas de la jaula','Put out the cage fires']:['Las elfas están a salvo','The elves are safe'],
      span:['Salta entre las seis plataformas','Jump across the six platforms'],
      trail:['Derriba a las águilas y a los faunos','Take down the eagles and fauns'],
      outbound:['Vuelve al puente','Return to the bridge'],
      chase:['¡Corre hacia el portón!','Run for the gate!'],
      gate:['El portón se cierra','The gate is closing'],
    }[R.phase];
    const collecting=C.supplyPickupAt!==null&&T.t-C.supplyPickupAt<1 || R.iceAt!==null&&T.t-R.iceAt<1;
    const hintAt=R.phase==='frozen' ? R.frozenAt??R.since : R.phase==='cage' ? R.cageAt??R.since : R.since;
    const age=T.t-hintAt;
    if(C.death||label&&!collecting&&age<2.7){
      ctx.save();
      if(!C.death)ctx.globalAlpha=1-smoothstep(age,2.25,2.7);
      const caption=C.death?say('Volviendo al último punto seguro','Returning to the last checkpoint'):say(...label);
      textO(caption,CX,hudTextFloor()+27,19,'#ffeab0');
      ctx.restore();
    }
    for(const e of [...R.eagles,...R.throwers]){
      if(e.actor.dead||Math.abs(e.d-depth(T))>27)continue;
      const [x,y]=sp(e.x/BWW,e.d/DZ,e.h+1.0);
      if(x>20&&x<W-20&&y>hudTextFloor()+45&&y<H-90) bar(x,y,41,e.actor.hp/e.actor.max,'#ffce94');
    }
    drawFx();drawCrossingAim(C.aim);
  }
  return {active, initialize, preload, controlled, shootable, aim, aimHint, update, cameraView, draw,
    renderPeople:(T,n)=>stormwoodRouteArt.renderPeople(T,J(T),route,n),
    renderScenery:T=>stormwoodRouteArt.render(T,active(T)?J(T):null,route,pathX,floor),showPlayer,board,playerLift,finaleAim,bowHeight,
    floor, pathX, throwMotion, releaseOrigin, advanceBattle, restartBattle:startBattle};
})();
