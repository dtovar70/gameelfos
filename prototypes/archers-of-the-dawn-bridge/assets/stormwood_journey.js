const stormwoodJourney = (() => {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const spanStart=48, tileSize=1.70, tileGap=1.25, tilePitch=tileSize+tileGap;
  const route = {
    fire: { x: .6, d: 6 }, frozen: 18, ice: { x: 0, d: 27 }, cage: 39, rescueHits:7,
    spanStart, spanEnd:spanStart+3*tilePitch+.74, tileSize, trail: 63, trailEnd: 117, return: 133, bridgeEnd: 218,
    faunStations:[{d:92,shoulder:2.25},{d:105,shoulder:-4.25}],
  };
  const throwMotion = { windupStart:.48, releaseAt:.79, releaseFrame:.97, throwTime:1.66, reset:.15, releasePoint:[.02,.71,.55] };
  const bearVariants=[
    {id:'grizzly',name:['Grizzly','Grizzly'],hp:2130,lane:0},
    {id:'black',name:['Oso negro','Black bear'],hp:2390,lane:-.42},
    {id:'white',name:['Oso blanco','White bear'],hp:2650,lane:.39},
    {id:'brown',name:['Oso marrón','Brown bear'],hp:2910,lane:-.29},
    {id:'red',name:['Oso rojizo','Red bear'],hp:3300,lane:.20},
  ];
  const arrivalTime=4.86,arrivalRoarAt=1.56,aftermathTime=3.48,horseShotTime=5,victoryTime=10.14;
  const openingRoars={count:4,firstAt:.95,interval:4.4,releasePause:.33};
  const bearAttack={depth:36,windup:1.32,duration:2.48,landing:2.87,followThrough:1.01,retreatDepth:52,retreatSpeed:4.85};
  const trailFlattenAt=126;
  let victoryMount,victoryScenery,sunsetSky,settingSun;
  const pathWidth = 2.7;
  const iceColor = '#92edff';
  const active = T => Boolean(T.refuge?.stormwoodJourney && T.crossing);
  const J = T => T.refuge.stormwoodJourney;
  const depth = T => T.crossing.d * DZ;
  const lane = T => WX(T.px);
  const say = (es,en) => languageText(es,en);
  const pathX = d => -16.6 * smoothstep(d, route.trail, 81) * (1 - smoothstep(d, 101, route.trailEnd));
  const floor = d => -5.6 * smoothstep(d, route.trail, 83) * (1 - smoothstep(d, 104, route.trailEnd));
  const bridgeStorm = T => active(T) ?
    (J(T).phase==='reveal'?1:J(T).phase==='outbound'?smoothstep(depth(T),route.trailEnd-1,route.trailEnd+8):0)
    : Number(Boolean(T.refuge?.stormwoodFinale));
  const fireSupply = () => ({ lx: route.fire.x / BWW, d: route.fire.d / DZ });
  const controlled = T => !J(T).loading && !['reveal','victory'].includes(J(T).phase);
  const shootable = T => controlled(T) && ['frozen','cage','trail'].includes(J(T).phase);
  const bowHeight = () => CROSSING_AIM.height;
  const showPlayer = T => !T.crossing.fall||T.crossing.fall.y>-7.5;
  const board = () => false;
  const playerLift = T => T.crossing.lift;
  const finaleAim=T=>J(T).phase==='victory'?smoothstep(T.t-J(T).since,7.52,9.40)*.96:0;
  const victoryMusic=T=>active(T)&&J(T).victory?.horizonStarted?J(T).victory:null;
  const rayPoint = new THREE.Vector3(), sphere = new THREE.Sphere();
  const arrowRay=new THREE.Ray();
  const target = (x,d,h,radius) => ({x,d,h,radius,hitAt:null});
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
      iceHits:0,cageHits:0,impacts:[],
      frozenAt:null,iceBroken:false,cageAt:null,iceAt:null,rocks:[],eagles:[],fallenEagles:[],throwers:[],
      obstacles:[
        {d:81,offset:-1.62,width:1.39,length:.96,yaw:-.21,model:'Roca_del_sendero',scale:1},
        {d:88,offset:1.63,width:1.48,length:.62,yaw:.54,model:'Tronco_caido',scale:1},
        {d:98,offset:-1.56,width:1.29,length:.87,yaw:.32,model:'Roca_del_sendero',scale:.93},
        {d:106,offset:2.33,width:1.37,length:.58,yaw:-.42,model:'Tronco_caido',scale:.94},
      ],grace:0,
    };
    T.crossing.fireSupply=fireSupply();
    T.horseLevel=null;
    move(T,0,2);
    checkpoint(T);
    const R=J(T);
    if (LOW_RESOURCE) {
      R.loading=true;
      requestAnimationFrame(()=>setTimeout(()=>{
        if(state===T) preload().then(()=>{R.loading=false;});
      },0));
    } else preload();
    horseMount.getModels().then(asset=>{victoryMount=asset;}).catch(error=>console.warn('Caballo del Bosque',error));
  }
  function preload() {
    prepareStormwoodBosses(true);
    prepareStormwoodBear();
    return stormwoodRouteArt.preload(route);
  }
  function targets(T) {
    const R=J(T);
    if (R.phase==='trail') return [...R.eagles,...R.throwers].filter(e=>!e.actor.dead);
    return [];
  }
  function rescueTarget(R) {
    if(R.phase==='frozen' && R.frozenAt===null) return 'ice';
    if(R.phase==='cage' && R.cageAt===null) return 'cage';
    return null;
  }
  function aim(T, ray) {
    let distance=65, result=null;
    const rescue=rescueTarget(J(T));
    const surface=rescue && stormwoodRouteArt.rescueHit(rescue,ray,distance);
    if(surface) return {lx:surface.point.x/BWW,d:-surface.point.z/DZ,h:surface.point.y,rescue};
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
  function shoot(T, shot) {
    const C=T.crossing;
    if (!shot||C.aim||T.t-C.shotAt<.32||!shootable(T)) return;
    fireCrossingArrow(T,shot);
    const arrow=T.arrows.at(-1), cold=J(T).iceAt!==null;
    arrow.ice=cold;
    arrow.fire=!cold&&C.supplies;
    arrow.expiresAt=T.t+2.8;
  }
  function hitThreat(T,e) {
    const R=J(T);
    const [x,y]=sp(e.x/BWW,e.d/DZ,e.h);
    e.actor.hp--; e.actor.flash=.16;
    burst(x,y,9,iceColor,160,.37,2.2,'shard');
    if(e.actor.hp>0)return;
    if(e.actor.kind==='forestEagle') {e.actor.dead=true;e.actor.deathAt=T.t;R.fallenEagles.push(e.actor);}
    else killEnt(e.actor,false);
    events.push({stormwoodTrailDefeated:e.actor.kind==='forestEagle'?'eagle':'faun',t:T.t});
  }
  function hitRescue(T,rescue,surface,arrow) {
    const R=J(T), frozen=rescue==='ice';
    if(frozen ? !arrow.fire : !arrow.ice) return;
    const {point,normal}=surface;
    const [x,y]=sp(point.x/BWW,-point.z/DZ,point.y);
    R.impacts.push({fire:frozen,point,normal,at:T.t});
    const hits=frozen?++R.iceHits:++R.cageHits;
    events.push({stormwoodRescueImpact:rescue,hits,x:point.x,y:point.y,d:-point.z,t:T.t});
    burst(x,y,7,frozen?'#ffba63':'#bfefff',142,.42,1.54,'shard');
    if(frozen) playCombat('wing',.45,0,'wing',.88);
    else playCombat('waterSplash',.60,0,'waterSplash',1.11);
    if(frozen && hits===route.rescueHits){
      R.frozenAt=T.t;
      events.push({stormwoodRescue:'ice',count:4,t:T.t});
    }
    if(!frozen && hits===route.rescueHits){
      R.cageAt=T.t;
      sfx('woodCreak'); sfx('archersJoin');
      events.push({stormwoodRescue:'fire',count:4,t:T.t});
    }
  }
  function arrows(T,dt) {
    const R=J(T), marks=targets(T);
    R.impacts=R.impacts.filter(impact=>T.t-impact.at<stormwoodRouteArt.impactLife);
    for(const a of T.arrows) {
      const x=WX(a.lx), y=a.h,d=a.d*DZ;
      a.lx+=a.vlx*dt;a.h+=a.vh*dt;a.d+=a.vd*dt;
      const dx=WX(a.lx)-x,dy=a.h-y,dz=a.d*DZ-d,span=dx*dx+dy*dy+dz*dz;
      const rescue=rescueTarget(R);
      if(rescue && span>.00001) {
        arrowRay.origin.set(x,y,-d);
        arrowRay.direction.set(dx,dy,-dz).normalize();
        const surface=stormwoodRouteArt.rescueHit(rescue,arrowRay,Math.sqrt(span));
        if(surface) {
          if(a.target?.rescue===rescue) hitRescue(T,rescue,surface,a);
          a.dead=true;
          continue;
        }
      }
      let first=null,u0=Infinity;
      for(const e of marks) {
        if(!a.target||e.hitAt!==null||e.actor?.dead)continue;
        const u=clamp(((e.x-x)*dx+(e.h-y)*dy+(e.d-d)*dz)/Math.max(span,.00001),0,1);
        if(u<u0&&Math.hypot(e.x-x-u*dx,e.h-y-u*dy,e.d-d-u*dz)<e.radius) {first=e;u0=u;}
      }
      if(first){hitThreat(T,first);a.dead=true;}
      if(T.t>=a.expiresAt||a.h<floor(a.d*DZ)-.7)a.dead=true;
    }
    T.arrows=T.arrows.filter(a=>!a.dead);
  }
  function hurt(T,reason) {
    if(T.t>=J(T).grace) loseCrossingLife(T,reason);
  }
  function spawnTrail(T) {
    const R=J(T);
    for(const [index,{d,shoulder}] of route.faunStations.entries()) {
      const x=pathX(d)+shoulder, ground=stormwoodWoodland.groundHeight(x,d,route,pathX,floor);
      const actor={type:'boss',kind:'cyclops',refugeBoss:true,refugeSlot:3+index,stormwoodRole:'faun',
        stormwoodOrder:index,stormwoodActorSlot:3+index,smallFaun:true,forestFloor:ground,
        hp:4,max:4,hw:.23,dep:4,flash:0,yaw:Math.atan2(pathX(d)-x,d-79),lx:x/BWW,d:d/DZ,healthHeight:STORMWOOD_FAUN_HEIGHTS[3+index]};
      T.ents.push(actor);
      R.throwers.push({...target(x,d,ground+2.6,2.05),actor,next:T.t+3.2+index*1.9,index,shoulder,
        onBlenderTerrain:stormwoodWoodland.ready()});
    }
    for(const [index,d] of [87,105].entries()) {
      const x=pathX(d)+4*(index?1:-1), h=floor(d)+6.7;
      const actor={kind:'forestEagle',index,type:'bird',forestFloor:floor(d),h,d:d/DZ,lx:x/BWW,hp:3,max:3,flash:0,yaw:0,pitch:0,bank:0};
      T.ents.push(actor);
      R.eagles.push({...target(x,d,h,1.62),actor,center:d,flightD:d,index});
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
    playRockThrow(.82,.99);
    events.push({stormwoodRock:'trail',slot:e.stormwoodActorSlot,t:T.t});
  }
  function trailThreats(T,dt) {
    const R=J(T),d=depth(T);
    for(const prey of R.eagles) {
      const e=prey.actor;
      if(e.dead)continue;
      const angle=T.t*.95+prey.index*2.2;
      const flightD=Math.max(prey.center,Math.min(route.trailEnd+5.7,d+8.4));
      prey.flightD=lerp(prey.flightD,flightD,Math.min(1,dt*4));
      prey.d=prey.flightD+Math.cos(angle)*3.7;
      prey.x=pathX(prey.flightD)+Math.sin(angle)*4.35;
      prey.h=floor(prey.flightD)+5.8+1.13*Math.sin(angle*1.9);
      Object.assign(e,{lx:prey.x/BWW,d:prey.d/DZ,h:prey.h,yaw:angle+.25,bank:.36*Math.sin(angle),pitch:0});
      e.flash=Math.max(0,e.flash-dt);
    }
    R.fallenEagles=R.fallenEagles.filter(e=>T.t-e.deathAt<FOREST_EAGLES.fallTime);
    for(const prey of R.throwers) {
      const e=prey.actor;
      if(e.dead)continue;
      e.flash=Math.max(0,e.flash-dt);
      let moved=false;
      const spacing=prey.index===0?8.25:6.15;
      const closing=prey.d-d<spacing;
      if(prey.d-d<2.35&&e.swing?.age<throwMotion.releaseAt)e.swing=null;
      if(e.swing){
        const shot=e.swing, before=shot.age; shot.age+=dt;
        if(before<throwMotion.releaseAt&&shot.age>=throwMotion.releaseAt)launchStone(T,e,shot.x,shot.d,shot.h);
        if(shot.age>=throwMotion.throwTime){e.swing=null;prey.next=T.t+throwMotion.reset+prey.index*.12;}
      } else if(closing) {
        const previous=prey.d;
        prey.d=Math.min(d+spacing+1.5,prey.d+dt*5.7);
        moved=prey.d!==previous;
        const shoulder=lerp(prey.shoulder,Math.sign(prey.shoulder)*1.75,smoothstep(prey.d,route.trailEnd-5,route.trailEnd+3));
        const nextX=pathX(prey.d)+shoulder;
        e.yaw=Math.atan2(prey.x-nextX,prey.d-previous)+Math.PI;
        e.walkPhase=(e.walkPhase??0)+Math.hypot(nextX-prey.x,prey.d-previous)/(STORMWOOD_MOTION.faun.walkStride*e.healthHeight);
        prey.x=nextX;
        Object.assign(e,{lx:prey.x/BWW,d:prey.d/DZ});
      } else if (d>=route.trail+4 && prey.d-d<27 && T.t>=prey.next) {
        e.yaw=Math.atan2(lane(T)-prey.x,prey.d-d);
        e.swing={age:0,throwFaun:true,x:lane(T),d:d+1.2,h:floor(d+1.2)};
      }
      if(moved||prey.onBlenderTerrain!==stormwoodWoodland.ready()) {
        prey.onBlenderTerrain=stormwoodWoodland.ready();
        e.forestFloor=stormwoodWoodland.groundHeight(prey.x,prey.d,route,pathX,floor);
        prey.h=e.forestFloor+2.6;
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
    const running=lerp(C.runBlend,desiredRun,ease);
    const jump=advanceCrossingJump(T,dt,action,forward>.15&&desiredRun>.43);
    C.lift=jump.lift;
    const speed=lerp(motion.walk,motion.run,running);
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
    C.runBlend=moved>.001?running:lerp(C.runBlend,0,ease);
    C.strafeBlend=lerp(C.strafeBlend,0,ease);
    C.diagonalBlend=lerp(C.diagonalBlend,0,ease);
    if(moved>.001)T.moved=true;
    const aiming=crossingAimActive(C.aim),releasing=T.t-C.shotAt<.22;
    const travelYaw=moved>.002?Math.atan2(-dx,dz):C.yaw;
    let yaw=travelYaw;
    if(aiming){
      const target=crossingAimPoint(T,C.aim);
      const dx=WX(target.lx)-nextX,dz=target.d*DZ-nextD;
      yaw=Math.atan2(-dx,dz);
      C.bowPitch=Math.atan2(target.h-floor(nextD)-CROSSING_AIM.height-C.lift,Math.hypot(dx,dz));
    } else if(releasing) yaw=C.shotYaw;
    else C.bowPitch=0;
    const backing=(aiming||releasing)&&moved>.002?smoothstep(-Math.cos(yaw-travelYaw),.12,.68):0;
    C.backBlend=lerp(C.backBlend,backing,ease);
    C.stride+=moved/lerp(lerp(motion.walkStride,motion.runStride,C.runBlend),motion.backStride,C.backBlend);
    C.yaw+=crossingHeadingDelta(C.yaw,yaw)*Math.min(1,dt*(aiming||releasing?22:12));
    trailThreats(T,dt);
  }
  function bearEntity(d,order=0) {
    const variant=bearVariants[order];
    return {type:'boss',kind:'troll',refugeBoss:true,refugeSlot:0,stormwoodRole:'bear',stormwoodOrder:order,
      forestWaiting:true,hp:variant.hp,max:variant.hp,healthHeight:9.8,lx:variant.lane,d:d/DZ,
      hw:.32,dep:7.8,flash:0,walkPhase:0,yaw:0,speed:12.0+order*.56};
  }
  function spawnArmy(count,front,cinema=false) {
    return Array.from({length:count},(_,i)=>{
      const row=Math.floor(i/12), column=i%12;
      const lane=(column-5.5)*.143+(rng()-.5)*.085;
      const orc=spawnOrc(!cinema&&column%5===2?'thrower':'grunt',lane);
      orc.d=front+row*8.4+rng()*6;
      if(i%2===0){
        orc.finaleRush=true;
        orc.speed*=1.12;
      }
      return orc;
    });
  }
  function recordBear(T,bear) {
    const variant=bearVariants[bear.stormwoodOrder];
    events.push({stormwoodBear:'arrived',order:bear.stormwoodOrder+1,coat:variant.id,hp:bear.max,t:T.t});
  }
  function stageApproach(T) {
    const R=J(T);
    if(R.approach)return;
    const bear=bearEntity(route.return+56);
    bear.refugeIntro=true;
    T.ents.push(bear);
    R.approach={bear,army:spawnArmy(56,(route.return+43)/DZ,true),roared:false};
  }
  function advanceApproachArmy(army,pace) {
    for(const orc of army) {
      const stride=orc.speed*pace;
      orc.d-=stride;orc.ph+=pace*3.38;
    }
  }
  function advanceApproach(T,R,C,age,dt) {
    const {bear,army}=R.approach;
    const coast=1-smoothstep(age,.77,1.37), walk=coast*dt;
    if(coast>.001){
      bear.d-=walk*14.3;
      advanceBossWalk(bear,walk);
    }
    advanceApproachArmy(army,dt*.57);
    if(age>=arrivalRoarAt&&!R.approach.roared) {
      R.approach.roared=true;
      bear.roar={age:0};
    }
    if(bear.roar)advanceBossRoar(bear,dt);
    const ease=1-Math.exp(-dt*12);
    C.runBlend=lerp(C.runBlend,0,ease);
    C.walkBlend=lerp(C.walkBlend,0,ease);
    C.yaw=lerp(C.yaw,0,ease);
    C.lift=lerp(C.lift,0,ease);
    if(age>=arrivalTime)startBattle(T);
  }
  function startBattle(from) {
    const {score,lives}=from, previous=from.refuge?.stormwoodFinale;
    const journey=from.refuge?.stormwoodJourney??previous.routeState;
    const crossing=from.crossing??previous.crossing;
    const kills=previous?from.kills:from.kills+journey.eagles.filter(e=>e.actor.dead).length;
    const finishLane=from.crossing?lane(from):previous.finishLane;
    down.clear();cancelCrossingInput();
    reset(1);
    const T=state;
    T.lives=lives||LEVEL_LIVES;T.maxLives=from.maxLives;
    T.score=score;T.kills=kills;T.archers=T.peak=T.shown=1;T.hornDuration=0;
    T.refuge={mission:3,chapter:'stormwood',stormwoodFinale:{
      routeState:journey,crossing,finishLane,bears:[],fauns:0,nextFaun:2.38,waves:1,nextWave:4.8,
      fadeIn:!previous,victoryAt:null,
    }};
    refugeBridge.initialize(T);
    const battle=T.refuge.stormwoodFinale;
    const bear=bearEntity(46);
    const roarAlreadyPlayed=!previous&&journey.approach?.roared;
    bear.openingRoars={started:roarAlreadyPlayed?1:0,nextAt:roarAlreadyPlayed?2.23:openingRoars.firstAt};
    battle.bears.push(bear);
    T.ents.push(bear);T.trollIn=true;
    prepareStormwoodBear(1);
    spawnArmy(49,129);
    scene='play';sceneT=0;startAudio();preloadSeaAudio();
    recordBear(T,bear);
    events.push({stormwoodOrcWave:49,t:0},{stormwoodJourney:'battle',t:0});
  }
  function advanceOpeningBear(T,bear,dt) {
    if(bear.roar){
      advanceBossRoar(bear,dt);
      return;
    }
    const sequence=bear.openingRoars;
    if(T.t<sequence.nextAt){
      bear.d-=10.2*dt;
      advanceBossWalk(bear,dt);
      return;
    }
    if(sequence.started===openingRoars.count){
      bear.forestWaiting=false;
      events.push({stormwoodBear:'released',order:bear.stormwoodOrder+1,t:T.t});
      return;
    }
    bear.roar={age:0};
    sequence.started++;
    const last=sequence.started===openingRoars.count;
    sequence.nextAt=T.t+(last?BOSS_ROAR.finish+openingRoars.releasePause:openingRoars.interval);
  }
  function advanceBattle(T,dt,makeFaun,announce) {
    const R=T.refuge,battle=R.stormwoodFinale;
    if(battle.lastOrc){
      if(battle.lastOrc.dead)beginAftermath(T,battle);
      return true;
    }
    let bear=battle.bears.at(-1);
    if(bear.dead) {
      if(bear.defeatedAt===undefined){
        bear.defeatedAt=T.t;
        events.push({stormwoodBear:'defeated',order:battle.bears.length,t:T.t});
        if(battle.bears.length===bearVariants.length){startLastOrc(T,battle);return true;}
      }
      if(T.t>=bear.defeatedAt+1.65) {
        const order=battle.bears.length;
        bear=bearEntity(53.8+order*.95,order);
        bear.forestWaiting=false;
        prepareStormwoodBear(order+1);
        T.ents.push(bear);battle.bears.push(bear);
        recordBear(T,bear);
        events.push({stormwoodBear:'released',order:order+1,t:T.t});
      }
    } else if(bear.forestWaiting) {
      advanceOpeningBear(T,bear,dt);
    }
    if(battle.fauns<10&&T.t>=battle.nextFaun&&R.cyclopes.filter(e=>!e.dead).length<2) {
      const i=battle.fauns++,slots=[3,4,0,1,2];
      const slot=slots.map((_,offset)=>slots[(offset+i)%slots.length])
        .find(candidate=>R.cyclopes.every(faun=>faun.dead||faun.stormwoodActorSlot!==candidate));
      const height=STORMWOOD_FAUN_HEIGHTS[slot];
      const e=makeFaun(T,slot,i%5);
      const hp=slot>=3?380+T.archers*3.5:580+T.archers*4;
      Object.assign(e,{stormwoodRole:'faun',stormwoodActorSlot:slot,stormwoodOrder:i,fireThrow:true,
        smallFaun:slot>=3,melee:false,longRange:true,firstThrow:true,healthHeight:height,
        d:178+(i%2)*17,stopD:slot>=3?52:65,speed:11.3+slot*.3,nextThrow:T.t,hp,max:hp});
      R.cyclopes.push(e);
      announce(T,e,'silent');
      battle.nextFaun=T.t+(i<2?6.1:7.8);
      events.push({stormwoodBoss:'faun-thrower',order:i+1,t:T.t});
    }
    if(T.t>=battle.nextWave) {
      const live=T.ents.filter(e=>e.type==='orc'&&!e.dead).length;
      const number=Math.min(46+(battle.waves%3)*5,(MOBILE?142:172)-live);
      if(number>0){
        spawnArmy(number,165);
        battle.waves++;
        events.push({stormwoodOrcWave:number,t:T.t});
      }
      battle.nextWave=T.t+5.6;
    }
    return false;
  }
  function startLastOrc(T,battle) {
    let last=null;
    for(const orc of T.ents){
      if(orc.type!=='orc'||orc.kind!=='grunt'||orc.dead||orc.retreating||orc.d<18||orc.d>110)continue;
      const reach=orc.d+Math.abs(orc.lx-T.px)*18;
      if(!last||reach<last.d+Math.abs(last.lx-T.px)*18)last=orc;
    }
    if(!last){last=spawnOrc('grunt',clamp(T.px,-.78,.78));last.d=48;}
    battle.lastOrc=last;
    T.axes.length=0;T.refuge.rocks.length=0;T.refuge.flights.length=0;
    for(const enemy of T.ents){
      if(enemy===last||enemy.dead||!(enemy.type==='orc'||enemy.type==='boss'))continue;
      enemy.retreating=true;enemy.forestWaiting=true;enemy.atk=false;enemy.swing=null;enemy.roar=null;
    }
    events.push({stormwoodJourney:'lastOrc',t:T.t});
  }
  function beginAftermath(T,battle) {
    battle.victoryAt=T.t;
    battle.finishLane=WX(T.px);
    T.stop=0;T.arrows.length=0;T.axes.length=0;T.refuge.rocks.length=0;T.refuge.flights.length=0;
    cancelBannerAim();down.clear();drag.dx=0;drag.on=false;
    sfx('win');
    events.push({stormwoodTrumpet:true,t:T.t});
    events.push({stormwoodJourney:'aftermath',t:T.t});
  }
  function advanceAftermath(T,dt) {
    const battle=T.refuge?.stormwoodFinale;
    if(battle?.victoryAt==null||T.crossing)return false;
    T.t+=dt;
    const age=T.t-battle.victoryAt;
    for(const e of T.ents)if(!e.dead&&(e.type==='orc'||e.kind==='cyclops')){
      e.yaw=Math.PI*smoothstep(age,.06,.54);
      e.d+=dt*e.speed*1.46*smoothstep(age,.20,.62);
      e.ph=(e.ph??0)+dt*3.7;
      if(e.kind==='cyclops')advanceBossWalk(e,dt);
    }
    updateFx(dt);
    if(age>=aftermathTime){
      const R=battle.routeState,C=battle.crossing;
      const stay=clamp(battle.finishLane,-1.6,1.55);
      T.refuge.stormwoodJourney=R;T.crossing=C;
      T.ents.length=0;T.enemyFalls.length=0;
      Object.assign(C,{aim:null,death:null,fall:null,footInput:null,lift:0,jumpAge:null,jumpBlend:0,
        runBlend:0,walkBlend:0,yaw:0,bowPitch:0,shotAt:-Infinity});
      R.victory={fromX:stay,fromD:route.return+6.5,horizonStarted:false,victoryMusicOffset:0};
      move(T,stay,R.victory.fromD);
      phase(T,'victory');
      stopStormAudio();
      scene='crossing';sceneT=0;
    }
    return true;
  }
  function advanceVictory(T,R,C,age,dt) {
    const {fromX,fromD}=R.victory, progress=smoothstep(age,.26,2.68);
    const x=lerp(fromX,-.42,progress),d=fromD+progress*2.67;
    const travel=Math.hypot(x-lane(T),d-depth(T));
    const ease=1-Math.exp(-dt*13);
    move(T,x,d);
    C.stride+=travel/FORTRESS_CROSSING.walkStride;
    C.walkBlend=lerp(C.walkBlend,clamp(travel/Math.max(.001,dt)*.76,0,.91),ease);
    const heading=Math.atan2(fromX+.42,2.67);
    const towardHorse=lerp(heading,-1.38,smoothstep(age,1.13,3.19));
    C.yaw=lerp(towardHorse,-.065,smoothstep(age,5.72,7.86));
    C.bowPitch=.35*smoothstep(age,7.45,9.37);
    if(age>=3.0&&!R.victory.celebrated){
      R.victory.celebrated=true;
      if(audio?.clips.horseNeigh)playCombat('horseNeigh',.57);
      events.push({stormwoodForestSaved:true,t:T.t});
    }
    if(age>=horseShotTime&&!R.victory.horizonStarted){
      R.victory.horizonStarted=true;
      events.push({stormwoodHorizon:true,t:T.t});
    }
    if(age>=victoryTime)win();
  }
  function update(T,dt,action,shot) {
    const R=J(T), C=T.crossing, d=depth(T), age=T.t-R.since;
    if (R.loading) return;
    if(!R.iceBroken&&R.frozenAt!==null&&T.t-R.frozenAt>=stormwoodRouteArt.iceFractureDelay){
      R.iceBroken=true;
      sfx('refugeIceShatter');shake(4.1,.34);
    }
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
    if(R.phase==='reveal'){advanceApproach(T,R,C,age,dt);return;}
    if(R.phase==='victory'){advanceVictory(T,R,C,age,dt);return;}
    const max={
      fire:route.fire.d+1.5,
      frozen:R.frozenAt===null?route.frozen-3.02:route.cage-3.05,
      ice:route.cage-3.05,
      cage:R.cageAt===null?route.cage-3.05:route.spanStart-1.2,
      span:route.trail+.1,
      trail:route.trailEnd+1.2,
      outbound:route.return,
    }[R.phase];
    const previousX=lane(T);
    const track=R.phase==='span' ? {center:()=>0,half:WX(FORTRESS_CROSSING.reach),pillars:[route.spanStart,route.spanEnd]} : null;
    if(R.phase==='trail'||R.phase==='outbound')advanceTrail(T,dt,action,side,forward,max);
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
      phase(T,'span',true);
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
        spawnTrail(T); checkpoint(T,route.trail+.5,0);phase(T,'trail',true);
      }
    } else if(R.phase==='trail'&&now>=route.trailEnd&&targets(T).length===0){
      R.rocks.length=0; stageApproach(T);phase(T,'outbound',true);checkpoint(T);
    } else if(R.phase==='outbound'){
      stageApproach(T);
      const {army,bear}=R.approach;
      if(now>=route.return-.12)phase(T,'reveal');
      else if(bear.d*DZ>route.return+51){
        const pace=dt*.49;
        bear.d-=pace*10.6;
        advanceBossWalk(bear,pace);
        advanceApproachArmy(army,pace);
      }
    }
    if(!C.death){shoot(T,shot);arrows(T,dt);}
  }
  const eye=new THREE.Vector3(), look=new THREE.Vector3(), trailSubject=new THREE.Vector3();
  const bridgeEye=new THREE.Vector3(), bridgeLook=new THREE.Vector3();
  function trailFocus(T,d) {
    return targets(T).filter(e=>e.d>d+1.8&&e.d<d+26).reduce((best,e)=>{
      const priority=e.d-(e.actor.kind==='cyclops'?5.5:0);
      return !best||priority<best.d-(best.actor.kind==='cyclops'?5.5:0)?e:best;
    },null);
  }
  function frameTrail(T,d,x,y) {
    const C=T.crossing,offset=x-pathX(d),zoom=clamp(1+C.zoom*.27,.70,1.52);
    const threat=trailFocus(T,d), distance=threat?threat.d-d:0;
    const focus=threat?smoothstep(distance,1.8,4.5)*(1-smoothstep(distance,17,26)):0;
    const reach=(6.5+.82*focus)*zoom, back=d-reach, ahead=d+6.55;
    const bend=smoothstep(Math.abs(pathX(d)-pathX(back)),1.3,5.8);
    const follow=lerp(.20,.65,bend);
    eye.set(lerp(pathX(back)+offset*.78,x,follow),Math.max(y+3.27,floor(back)+3.46),-back);
    trailSubject.set(x,y+1.29+C.lift*.4,-d);
    const obstruction=stormwoodWoodland.cameraObstruction(eye,trailSubject);
    if(obstruction>0){
      const clearBack=back+2.65*obstruction;
      eye.set(lerp(pathX(clearBack)+offset*lerp(.78,.52,obstruction),x,follow),
        Math.max(y+3.27,floor(clearBack)+3.46)+obstruction*1.38,-clearBack);
    }
    const fov=54+obstruction*4.5+focus*(6+bend*4);
    const range=ahead+eye.z;
    const subjectYaw=Math.atan2(x-eye.x,d+eye.z);
    let trailYaw=Math.atan2(pathX(ahead)+offset*.40-eye.x,range);
    if(threat) trailYaw=lerp(trailYaw,Math.atan2(threat.x-eye.x,threat.d+eye.z),focus*.76);
    const halfHeight=fov*Math.PI/360;
    const halfView=Math.atan(Math.tan(halfHeight)*camera.aspect);
    const yaw=subjectYaw+clamp(trailYaw-subjectYaw,-halfView*.59,halfView*.59);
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
    const distance=7.4*(1+C.zoom*.42);
    const y=floor(d),shake=T.shakeM*.035;
    eye.set(x+(fxr()-.5)*shake,y+4.0,-d+distance);
    look.set(x,y+1.65+C.lift*.27,-d-3.9);
    camera.position.copy(eye);
    let fov=49;
    if(R.phase==='trail'||R.phase==='outbound') {
      bridgeEye.copy(eye);bridgeLook.copy(look);
      const trailFov=frameTrail(T,d,x,y);
      const entry=smoothstep(d,route.trail-.55,route.trail+4.1);
      const blend=entry*(1-smoothstep(d,route.trailEnd-3,trailFlattenAt));
      camera.position.lerp(bridgeEye,1-blend);
      look.lerp(bridgeLook,1-blend);
      fov=lerp(fov,trailFov,blend);
    }
    if(R.phase==='outbound') {
      const caravan=smoothstep(d,route.trailEnd,route.return-1);
      look.y+=1.02*caravan;
      look.z-=12.0*caravan;
      camera.position.y+=.78*caravan;
    }
    if(R.phase==='span'||R.phase==='cage'&&R.cageAt!==null){
      const approach=smoothstep(d,route.spanStart-7.8,route.spanStart-1.35);
      const overview=C.fall?1:approach*(1-smoothstep(d,route.spanEnd-.42,route.spanEnd+2.25));
      const offset=Math.max(0,route.spanStart-1.35-d);
      const middle=-(route.spanStart+route.spanEnd)*.5+offset*1.28;
      fov=frameCrossingPillars(look,fov,middle,x*.34*(1-overview),overview);
    }
    if(R.phase==='reveal'){
      const bear=R.approach.bear,z=WZ(bear.d);
      const focus=smoothstep(age,.04,1.46);
      camera.position.set(lerp(x,-4.20,focus),lerp(y+4.78,8.66,focus),lerp(-d+distance,z+25.1,focus));
      look.set(lerp(x,0,focus),lerp(y+2.67,4.22,focus),lerp(-d-15.9,z+1.85,focus));
      fov=lerp(fov,51.5,focus);
    }
    if(R.phase==='victory') {
      const drift=smoothstep(age,.2,4.92),z=-R.victory.fromD;
      const pull=smoothstep(age,horseShotTime,victoryTime-.24);
      camera.position.set(lerp(-5.65,-5.12,drift),lerp(3.66,4.07,drift),z+lerp(5.35,1.17,drift));
      look.set(lerp(.69,.38,drift),1.38,z-lerp(4.08,3.85,drift));
      camera.position.lerp(bridgeEye.set(-2.36,10.85,z+17.6),pull);
      look.lerp(bridgeLook.set(2.0,3.75,z-25.45),pull);
      fov=lerp(lerp(55,48,drift),54,pull);
    }
    camera.lookAt(look);
    camera.fov=fov;camera.zoom=1;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function forestSunset() {
    return canvasTex(224,512,(paint,w,h)=>{
      const sky=paint.createLinearGradient(0,0,0,h);
      for(const [at,color] of [[0,'#19182f'],[.25,'#3b2a51'],[.46,'#975264'],[.61,'#e38a60'],
        [.75,'#ffc38a'],[.90,'#ffdcaa'],[1,'#eaa481']])sky.addColorStop(at,color);
      paint.fillStyle=sky;paint.fillRect(0,0,w,h);
      for(const [x,y,rx,ry,shade] of [[48,232,140,7,'#815181'],[161,276,129,10,'#eb996b'],
        [61,322,110,5,'#f3b88a'],[179,352,143,7,'#955163'],[119,378,98,5,'#ffd39e']]){
        paint.save();
        paint.translate(x,y);paint.scale(rx,ry);
        const cloud=paint.createRadialGradient(0,0,.06,0,0,1);
        cloud.addColorStop(0,shade+'9d');cloud.addColorStop(1,shade+'00');
        paint.fillStyle=cloud;paint.fillRect(-1,-1,2,2);
        paint.restore();
      }
    });
  }
  function horizonTrees() {
    return canvasTex(768,144,(paint,w,h)=>{
      for(const [row,color] of [[0,'#8c655f'],[1,'#6a514b']]){
        const ridge=x=>h*(.53+row*.17)+12*Math.sin(x*.014+row)+9*Math.sin(x*.034-row);
        paint.fillStyle=color;paint.beginPath();paint.moveTo(0,h);
        for(let x=0;x<=w;x+=4)paint.lineTo(x,ridge(x));
        paint.lineTo(w,h);paint.closePath();paint.fill();
        for(let i=0;i<64;i++){
          const x=i*12.2+Math.sin(i*2.39+row)*4.1;
          const y=ridge(x)+3.2,width=(5+3.4*Math.cos(i*2.1)**2)*(1+row*.17);
          const height=(9+10.6*Math.sin(i*1.71)**2)*(1+row*.20);
          paint.fillRect(x-1,y-height*.79,2,height*.85);
          for(const [dx,dy,scale] of [[0,-.68,1],[.67,-.44,.78],[-.70,-.42,.72]]){
            paint.beginPath();
            paint.ellipse(x+dx*width,y+dy*height,width*scale,height*.48*scale,dx*.33,0,Math.PI*2);
            paint.fill();
          }
        }
      }
    });
  }
  function renderScenery(T) {
    const R=active(T)?J(T):null;
    stormwoodRouteArt.render(T,R,route,pathX,floor);
    const victory=R?.phase==='victory';
    if(victoryScenery)victoryScenery.visible=victory;
    if(!victory)return;
    const age=T.t-R.since, z=-R.victory.fromD;
    sunsetSky??=forestSunset();
    world.background=sunsetSky;
    world.environmentIntensity=.60;
    world.fog.color.setHex(0xc69481);world.fog.near=27;world.fog.far=149;
    SUN.color.setHex(0xffcea1);SUN.intensity=2.15;
    RIM.color.setHex(0xffb47a);RIM.intensity=1.45;
    bridgeLight.color.setHex(0xf2ceae);bridgeLight.intensity=1.13;
    renderRain(T,rainStreaks,rainRings,0);
    stormFlash=0;stormBolt=-1;sunGlow.material.opacity=0;
    if(!victoryScenery){
      victoryScenery=new THREE.Group();victoryScenery.name='Atardecer del bosque';world.add(victoryScenery);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(43*3),3).setUsage(THREE.DynamicDrawUsage));
      const motes=new THREE.Points(geometry,new THREE.PointsMaterial({color:0xffcc80,size:.13,map:glowTex,transparent:true,
        opacity:.68,depthWrite:false,blending:THREE.AdditiveBlending}));
      motes.name='Polen dorado';motes.frustumCulled=false;
      victoryScenery.add(motes);
      settingSun=new THREE.Sprite(new THREE.SpriteMaterial({map:celestialSky.sunDisc(),
        transparent:true,fog:false,toneMapped:false,depthWrite:false}));
      settingSun.scale.set(39,39,1);
      settingSun.renderOrder=-1;
      settingSun.name='Sol poniente';
      victoryScenery.add(settingSun);
      const clearing=new THREE.Mesh(new THREE.BoxGeometry(80,.36,31),new THREE.MeshStandardMaterial({color:0x74604b,roughness:.91}));
      clearing.position.set(0,-.19,-route.bridgeEnd-15.5);
      const ridge=new THREE.Mesh(new THREE.PlaneGeometry(118,17),new THREE.MeshBasicMaterial({map:horizonTrees(),
        transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));
      ridge.position.set(0,5.7,-route.bridgeEnd-16.5);
      victoryScenery.add(clearing,ridge);
    }
    const sunset=smoothstep(age,horseShotTime+1.2,victoryTime-.20);
    settingSun.position.set(lerp(12.4,7.65,sunset),lerp(13.8,7.0,sunset),-route.bridgeEnd-21);
    settingSun.material.color.setRGB(1,lerp(1,.84,sunset),lerp(1,.68,sunset));
    const motes=victoryScenery.getObjectByName('Polen dorado'), points=motes.geometry.attributes.position;
    for(let i=0;i<points.count;i++) {
      const spin=i*2.39996+age*.37;
      points.setXYZ(i,Math.sin(spin)*(2+i%7*.83)+age*.09,.55+(i*.77+age*.32)%4.3,z-2.2-(i*.61)%17.2);
    }
    points.needsUpdate=true;
    if(!victoryMount)return;
    const {actor,riderPivot,gallop}=victoryMount;
    if(actor.parent!==victoryScenery)victoryScenery.add(actor);
    actor.visible=true;actor.name='Caballo del rescate';riderPivot.visible=false;
    const standAt=2.74;
    const travel=smoothstep(age,.08,2.68), stop=smoothstep(age,2.03,standAt);
    horseMount.renderRider({riderless:true,x:lerp(2.6,1.05,travel),distance:-z+lerp(12.75,3.35,travel),
      yaw:lerp(Math.PI-.05,Math.PI-.66,stop),elapsed:smoothstep(age,0,.35)*(1-stop)*.47,
      phase:(Math.min(age,standAt)*1.78)%gallop.getClip().duration,jumpTime:null},victoryMount);
  }
  function renderPeople(T,n) {
    const R=J(T);
    if(R.phase!=='victory'){stormwoodRouteArt.renderPeople(T,R,route,n);return;}
    const d=R.victory.fromD;
    for(const [i,[x,offset,heading]] of [[-1.92,4.78,.64],[-.92,5.65,.38],[.12,6.40,.17],[2.37,6.12,-.51]].entries()){
      rescuedElves.render(i,{x,y:0,z:-d-offset},heading,1.14,-1,n);
    }
  }
  function fillFade(alpha) {
    if(alpha<=0)return;
    ctx.fillStyle='rgba(14,14,24,'+alpha+')';
    ctx.fillRect(0,0,W,H);
  }
  function cinemaFrame(amount) {
    ctx.fillStyle='#14101b';
    ctx.fillRect(0,0,W,26*amount);ctx.fillRect(0,H-42*amount,W,42*amount);
  }
  function drawBattle(T) {
    const battle=T.refuge?.stormwoodFinale;
    if(!battle)return;
    if(battle.victoryAt!==null){
      const age=T.t-battle.victoryAt;
      cinemaFrame(smoothstep(age,.08,.59));
      fillFade(smoothstep(age,aftermathTime-.67,aftermathTime));
      return;
    }
    if(battle.lastOrc&&!battle.lastOrc.dead){
      textO(say('Derrota al último orco','Defeat the last orc'),CX,hudTextFloor()+43,18,'#ffe4b1');
      return;
    }
    const bear=battle.bears.at(-1);
    if(!bear||bear.dead||T.retryAt!==null)return;
    const {name}=bearVariants[bear.stormwoodOrder], y=hudTextFloor()+43;
    textO(say(...name)+'  ·  '+(bear.stormwoodOrder+1)+'/'+bearVariants.length,CX,y,18,'#ffe4b1');
    bar(CX,y+16,Math.min(W*.52,320),clamp(bear.hp/bear.max,0,1),'#e78959');
    if(battle.fadeIn)fillFade(1-smoothstep(T.t,0,.51));
  }
  function draw(T) {
    const R=J(T),C=T.crossing;
    if(R.loading){
      clear('#151421');
      textO(say('Cargando el recorrido…','Loading the route…'),CX,H*.48,24,'#ffdfaa');
      return;
    }
    if(R.phase==='reveal') {
      const age=T.t-R.since;
      cinemaFrame(smoothstep(age,0,.64));
      fillFade(smoothstep(age,arrivalTime-.62,arrivalTime));
      iconButton(BTN.pause.x,BTN.pause.y,'pause');iconButton(BTN.mute.x,BTN.mute.y,'mute');
      return;
    }
    if(R.phase==='victory') {
      const age=T.t-R.since;
      cinemaFrame(1);
      ctx.save();ctx.globalAlpha=smoothstep(age,6.64,7.55);
      textO(say('¡Salvaste el bosque!','You saved the forest!'),CX,H*.154,Math.min(38,W*.075),'#ffe6ad');
      textO(say('El Bosque de la Tormenta vuelve a estar en paz.','Peace returns to the Stormwood.'),CX,H*.154+31,17,'#fff1cc');
      ctx.restore();
      fillFade(1-smoothstep(age,0,.66));
      return;
    }
    iconButton(BTN.pause.x,BTN.pause.y,'pause');iconButton(BTN.mute.x,BTN.mute.y,'mute');drawHearts(T);
    const label={
      fire:['Recoge las flechas de fuego','Pick up the fire arrows'],
      frozen:R.frozenAt===null?['Derrite el hielo con fuego','Melt the ice with fire arrows']:['Libertad para las elfas','The elves are free'],
      ice:['Recoge las flechas de hielo','Pick up the ice arrows'],
      cage:R.cageAt===null?['Apaga la jaula con flechas de hielo','Shoot ice arrows at the cage']:['Las elfas están a salvo','The elves are safe'],
      span:['Salta entre las seis plataformas','Jump across the six platforms'],
      trail:targets(T).length?['Elimina águilas y faunos','Defeat the eagles and fauns']:['Sigue hacia el puente','Continue to the bridge'],
      outbound:['Vuelve al puente','Return to the bridge'],
    }[R.phase];
    const collecting=C.supplyPickupAt!==null&&T.t-C.supplyPickupAt<1 || R.iceAt!==null&&T.t-R.iceAt<1;
    const hintAt=R.phase==='frozen' ? R.frozenAt??R.since : R.phase==='cage' ? R.cageAt??R.since : R.since;
    const age=T.t-hintAt;
    const rescue=rescueTarget(R), objective=R.phase==='trail';
    if(C.death||label&&!collecting&&(rescue||objective||age<2.7)){
      ctx.save();
      if(!C.death&&!rescue&&!objective)ctx.globalAlpha=1-smoothstep(age,2.25,2.7);
      const caption=C.death?say('Volviendo al último punto seguro','Returning to the last checkpoint'):say(...label);
      textO(caption,CX,hudTextFloor()+27,19,'#ffeab0');
      if(!C.death&&rescue) {
        const hits=rescue==='ice'?R.iceHits:R.cageHits;
        textO(say(`Impactos ${hits}/${route.rescueHits}`,`Hits ${hits}/${route.rescueHits}`),CX,hudTextFloor()+50,15,'#fff3cd');
      }
      if(!C.death&&objective&&targets(T).length) {
        const birds=R.eagles.filter(e=>e.actor.dead).length, fauns=R.throwers.filter(e=>e.actor.dead).length;
        textO(say(`Águilas ${birds}/2 · Faunos ${fauns}/2`,`Eagles ${birds}/2 · Fauns ${fauns}/2`),CX,hudTextFloor()+50,15,'#fff3cd');
      }
      ctx.restore();
    }
    if(objective&&!C.death) for(const e of targets(T)) {
      const d=depth(T);
      if(e.d<d+.9||e.d>d+28)continue;
      const name=e.actor.kind==='cyclops'?say('Fauno','Faun'):say('Águila','Eagle');
      const [x,y]=sp(e.x/BWW,e.d/DZ,e.h+(e.actor.kind==='cyclops'?3.80:.85));
      const top=hudTextFloor()+73;
      if(x>36&&x<W-36&&y>top&&y<H-110) {
        textO(name,x,y-11,13,'#fff1bf');
        bar(x,y,41,e.actor.hp/e.actor.max,'#ffce94');
      } else if(e===trailFocus(T,d)) {
        const edge=clamp(x,45,W-45), y0=clamp(y,top,H-116);
        const arrow=x<36?'‹ ':x>W-36?' ›':'';
        textO(x<36?arrow+name:name+arrow,edge,y0,15,'#ffe8a0');
      }
    }
    drawFx();drawCrossingAim(C.aim);
  }
  return {active, initialize, preload, controlled, shootable, aim, update, cameraView, draw,
    renderPeople,renderScenery,showPlayer,board,playerLift,finaleAim,bowHeight,bearVariants,bearAttack,bridgeStorm,victoryMusic,
    floor,pathX,throwMotion,releaseOrigin,advanceBattle,advanceAftermath,drawBattle,restartBattle:startBattle};
})();
