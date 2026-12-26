const stormwoodRouteArt = (() => {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  let art, ready, course, smokeTexture, battleGate, gateLoading;
  let approachKeep, moonSky, moonlitApproach = false;
  const warmedTrailActors=new Set();
  let trailWarmupQueued=false;
  const captiveLanes = [-1.56, -.52, .52, 1.56];
  const flamePose = new THREE.Object3D();
  const rescueRay=new THREE.Raycaster(), rescueIntersections=[];
  const normalMatrix=new THREE.Matrix3(), impactAxis=new THREE.Vector3(0,0,1);
  const impactNormal=new THREE.Vector3();
  const impactLife=1.56, iceFractureDelay=.42;

  function smoke(color, additive = false) {
    smokeTexture ??= canvasTex(64, 64, (paint, w, h) => {
      for (const [x, y, size] of [[.50,.50,.46],[.37,.47,.26],[.56,.37,.31],[.59,.59,.31]]) {
        const at = paint.createRadialGradient(x*w,y*h,0,x*w,y*h,size*w);
        at.addColorStop(0,'#ffffff7d'); at.addColorStop(.52,'#ffffff3d'); at.addColorStop(1,'#ffffff00');
        paint.fillStyle=at; paint.fillRect(0,0,w,h);
      }
    });
    return new THREE.Sprite(new THREE.SpriteMaterial({ map:smokeTexture,color,transparent:true,depthWrite:false,
      blending:additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  }
  function combineCageMeshes(group, hingedPart) {
    group.updateMatrixWorld(true);
    const inverse=group.matrixWorld.clone().invert();
    const materials=new Map(), original=[];
    function collect(node) {
      if (node===hingedPart) return;
      if (node.isMesh) {
        const source=node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        source.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,node.matrixWorld));
        const slices=materials.get(node.material)??[];
        slices.push(source);
        materials.set(node.material,slices);
        original.push(node);
      }
      for (const child of node.children) collect(child);
    }
    collect(group);
    for (const mesh of original) mesh.removeFromParent();
    for (const [material,sources] of materials) {
      const geometry=new THREE.BufferGeometry();
      for (const [attribute,sample] of Object.entries(sources[0].attributes)) {
        const array=new sample.array.constructor(sources.reduce((size,source)=>size+source.getAttribute(attribute).array.length,0));
        let offset=0;
        for (const source of sources) {
          const data=source.getAttribute(attribute).array;
          array.set(data,offset); offset+=data.length;
        }
        geometry.setAttribute(attribute,new THREE.BufferAttribute(array,sample.itemSize,sample.normalized));
      }
      group.add(new THREE.Mesh(geometry,material));
      for (const source of sources) source.dispose();
    }
  }
  function formCollider(group) {
    group.updateMatrixWorld(true);
    const meshes=[];
    group.traverse(node=>{if(node.isMesh)meshes.push(node);});
    return {meshes,bounds:new THREE.Box3().setFromObject(group)};
  }
  function rescueHit(kind,ray,distance) {
    const collider=art?.colliders[kind];
    if(!collider||!ray.intersectsBox(collider.bounds)) return null;
    rescueRay.ray.copy(ray);
    rescueRay.far=distance;
    rescueIntersections.length=0;
    const hit=rescueRay.intersectObjects(collider.meshes,false,rescueIntersections)[0];
    if(!hit?.face) return null;
    normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    const normal=hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    if(normal.dot(ray.direction)>0) normal.negate();
    return {point:hit.point,normal};
  }
  function combustionAtlas(source,count,order) {
    const geometry=new THREE.PlaneGeometry(1,1);
    const cells=new THREE.InstancedBufferAttribute(new Float32Array(count*2),2).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('sequence',cells);
    const material=new THREE.ShaderMaterial({uniforms:{atlas:{value:source.material.map}},
      transparent:true,depthWrite:false,
      vertexShader:`
        attribute vec2 sequence;
        varying vec2 atlasPoint;
        varying vec2 frameState;
        void main() {
          atlasPoint=uv;
          frameState=sequence;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
        }
      `,
      fragmentShader:`
        uniform sampler2D atlas;
        varying vec2 atlasPoint;
        varying vec2 frameState;
        vec4 cell(float i) {
          vec2 tile=vec2(mod(i,4.0),floor(mod(i,12.0)/4.0));
          vec2 p=(tile+mix(vec2(0.008),vec2(0.992),atlasPoint))/vec2(4.0,3.0);
          return texture2D(atlas,vec2(p.x,1.0-p.y));
        }
        void main() {
          float frame=floor(frameState.x);
          vec4 plume=mix(cell(frame),cell(frame+1.0),fract(frameState.x));
          plume.a*=frameState.y;
          if(plume.a<.012) discard;
          gl_FragColor=plume;
          #include <colorspace_fragment>
        }
      `
    });
    const mesh=new THREE.InstancedMesh(geometry,material,count);
    mesh.name=source.name==='Textura_de_fuego'?'Llamas con relieve':'Columnas de humo';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.renderOrder=order;
    mesh.frustumCulled=false;
    return {mesh,cells,capacity:count};
  }
  function plume(batch,index,baseZ,x,y,z,width,height,time,opacity) {
    flamePose.position.set(x,y,z);
    flamePose.rotation.set(0,Math.atan2(camera.position.x-x,camera.position.z-baseZ-z),0);
    flamePose.scale.set(width,height,1);
    flamePose.updateMatrix();
    batch.mesh.setMatrixAt(index,flamePose.matrix);
    batch.cells.setXY(index,time%12,opacity);
  }
  function publishPlumes(batch,count) {
    batch.mesh.count=count;
    if(!count)return;
    batch.mesh.instanceMatrix.needsUpdate=true;
    batch.cells.needsUpdate=true;
  }
  function renderCombustion(t,fireLevel,steamAge) {
    const baseZ=art.cage.position.z, {flameAtlas,smokeAtlas}=art;
    let flames=0;
    for(let i=0;i<flameAtlas.capacity;i++) {
      const flicker=.82+Math.sin(t*10.2+i*2.19)*.16+Math.sin(t*16.5+i*1.725)*.08;
      const intensity=clamp(fireLevel*(1.36+.39*Math.cos(i*2.39))-.15,0,1);
      if(intensity<.03)continue;
      const side=i%2===0?1:-1;
      const x=i<14?(i%7-3)*.65+.14*Math.sin(i*4.12):side*(2.02+(i%3)*.11);
      const z=i<14?(i<7?-.82:.81)+.09*Math.cos(i):((i%3)-1)*.54;
      const height=(1.02+(i%5)*.23)*flicker*(.34+.66*intensity), width=(.61+(i%4)*.15)*(.75+.25*intensity);
      plume(flameAtlas,flames++,baseZ,x,height*.46+.12,z,width,height,t*13+i*3.25,intensity*.97);
    }
    publishPlumes(flameAtlas,flames);
    let wisps=0;
    const smokeLevel=fireLevel+(1-fireLevel)*.76*(1-smoothstep(steamAge,.18,1.72));
    if(smokeLevel>.01)for(let i=0;i<smokeAtlas.capacity;i++) {
      const life=(t*(.39+(i%3)*.036)+i*.381)%1;
      const density=(.74+(i%3)*.10)*Math.sin(Math.PI*life)**1.32*smokeLevel;
      if(density<.018)continue;
      const column=i%3-1;
      const x=column*1.16+.38*Math.sin(i*2.83+life*7)*(.19+life)+.24*life;
      const y=1.09+life*(4.75+Math.cos(i*2.2)*.81);
      const z=.26*Math.cos(i*2.35)+.37*life*Math.sin(i);
      plume(smokeAtlas,wisps++,baseZ,x,y,z,1.30+life*2.35,1.51+life*1.82,t*5.6+i*1.17,density);
    }
    publishPlumes(smokeAtlas,wisps);
  }
  function makeSurfaceFlow(kind,collider) {
    const fronts=Array.from({length:4},()=>new THREE.Vector4(0,0,0,-1));
    const material=new THREE.ShaderMaterial({
      defines:kind==='cage'?{WATER:1}:{},uniforms:{fronts:{value:fronts}},
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
      vertexShader:`
        #include <common>
        varying vec3 worldPoint;
        varying vec3 worldNormal;
        void main() {
          worldPoint=(modelMatrix*vec4(position,1.0)).xyz;
          worldNormal=normalize(inverseTransformDirection(normalMatrix*normal,viewMatrix));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }
      `,
      fragmentShader:`
        uniform vec4 fronts[4];
        varying vec3 worldPoint;
        varying vec3 worldNormal;
        void main() {
          float coverage=0.0;
          float crest=0.0;
          for(int i=0;i<4;i++) {
            float age=fronts[i].w;
            if(age<0.0) continue;
            vec3 delta=worldPoint-fronts[i].xyz;
            #ifdef WATER
              // Give the stream passing down the bars a head start on the one crossing the roof.
              float dist=length(delta*vec3(1.0,delta.y>0.0?1.22:0.65,1.1));
              float ripple=sin(worldPoint.x*20.0+worldPoint.z*12.0+sin(worldPoint.y*2.8)-age*11.0);
              float veins=smoothstep(0.03,0.91,ripple);
              float travel=age*11.6-dist;
              float flecks=sin(delta.y*29.0+delta.x*9.0+delta.z*24.0+age*34.0);
              float tail=4.1;
            #else
              float dist=length(delta*vec3(1.0,delta.y>0.0?0.73:1.08,1.12));
              float curl=sin(delta.x*10.2+delta.z*9.0+sin(delta.y*4.5-age*11.0)*1.7);
              float veins=smoothstep(-0.30,0.91,curl*sin(delta.y*3.3-delta.x*7.0-age*10.4));
              float travel=age*11.9-dist;
              float flecks=sin(delta.y*12.0+delta.z*9.5-age*16.0+curl*2.6);
              float tail=6.9;
            #endif
            travel+=(veins-0.35)*0.53;
            float lit=smoothstep(-0.42,0.13,travel);
            float trail=lit*(1.0-smoothstep(0.52,tail,travel));
            float fade=1.0-smoothstep(0.81,1.50,age);
            coverage=max(coverage,fade*trail*(0.24+veins*0.53));
            crest=max(crest,fade*(0.63+flecks*0.32)*lit*(1.0-smoothstep(0.07,0.68,travel)));
          }
          float face=abs(dot(normalize(worldNormal),normalize(cameraPosition-worldPoint)));
          #ifdef WATER
            vec3 color=mix(vec3(0.025,0.48,0.63),vec3(0.78,1.0,1.0),clamp(crest*1.5,0.0,1.0));
            float alpha=(coverage*0.62+crest*0.68)*(0.69+face*0.31);
          #else
            vec3 color=mix(vec3(0.92,0.11,0.013),vec3(1.0,0.72,0.20),clamp(crest*1.72+coverage*0.50,0.0,1.0));
            float alpha=(coverage*0.57+crest*0.62)*(0.61+face*0.39);
          #endif
          if(alpha<0.005) discard;
          gl_FragColor=vec4(color,min(alpha,0.71));
          #include <colorspace_fragment>
        }
      `
    });
    const surfaces=collider.meshes.map(mesh=>{
      const surface=new THREE.Mesh(mesh.geometry,material);
      surface.renderOrder=24;
      surface.visible=false;
      mesh.add(surface);
      return surface;
    });
    return {fronts,surfaces};
  }
  function makeImpacts(scene) {
    const sources=['Fuego_de_impacto','Agua_de_impacto'].map(name=>scene.getObjectByName(name));
    return Array.from({length:5},()=>{
      const root=new THREE.Group();
      const [fire,water]=sources.map(source=>{
        const spray=source.clone();
        spray.material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
          side:THREE.DoubleSide,toneMapped:false});
        spray.renderOrder=25;
        return spray;
      });
      root.name='Impacto elemental del rescate';
      root.add(fire,water);root.visible=false;world.add(root);
      const glow=smoke(0xff8536,true), steam=smoke(0xccebf1);
      glow.renderOrder=25;steam.renderOrder=26;
      root.add(glow,steam);
      return {root,fire,water,glow,steam};
    });
  }
  function renderImpacts(T,R) {
    const hits=R?.impacts??[];
    for(const [kind,{fronts,surfaces}] of Object.entries(art.flows)) {
      const pulses=hits.filter(hit=>hit.fire===(kind==='ice')).slice(-fronts.length).reverse();
      for(const [i,front] of fronts.entries()) {
        const pulse=pulses[i];
        if(pulse)front.set(pulse.point.x,pulse.point.y,pulse.point.z,T.t-pulse.at);
        else front.w=-1;
      }
      for(const surface of surfaces)surface.visible=pulses.length>0;
    }
    for(const [i,fx] of art.impacts.entries()) {
      const hit=hits[hits.length-1-i];
      fx.root.visible=!!hit;
      if(!hit)continue;
      const age=T.t-hit.at;
      fx.root.position.copy(hit.point).addScaledVector(hit.normal,.07);
      fx.fire.visible=hit.fire;
      fx.water.visible=!hit.fire;
      const spray=hit.fire?fx.fire:fx.water;
      impactNormal.copy(hit.normal);
      impactNormal.y*=.47;
      spray.quaternion.setFromUnitVectors(impactAxis,impactNormal.normalize());
      const expansion=smoothstep(age,.02,.20), release=smoothstep(age,.20,.54), residue=smoothstep(age,.54,1.18);
      spray.morphTargetInfluences[0]=expansion*(1-release);
      spray.morphTargetInfluences[1]=release*(1-residue);
      spray.morphTargetInfluences[2]=residue;
      spray.scale.setScalar(lerp(.24,1.11,smoothstep(age,0,.22)));
      spray.material.opacity=smoothstep(age,0,.085)*(1-smoothstep(age,.42,1.13))*(i===0?1:.73);
      fx.glow.visible=hit.fire;fx.steam.visible=!hit.fire;
      fx.glow.position.set(0,.16+age*.77,0);
      fx.glow.scale.set(1.40+age*.9,1.08+age*1.38,1);
      fx.glow.material.opacity=.93*smoothstep(age,0,.08)*(1-smoothstep(age,.23,.86));
      fx.steam.position.set(0,.28+age*.98,0);
      fx.steam.scale.set(1+age*1.42,.61+age*1.48,1);
      fx.steam.material.opacity=.48*smoothstep(age,.11,.42)*(1-smoothstep(age,.61,impactLife));
    }
  }
  function preloadBattleGate() {
    gateLoading ??= new THREE.GLTFLoader().loadAsync('assets/stormwood_bridge_finish.glb').then(({scene})=>{
      const gate=scene.getObjectByName('Porton_Forjado');
      if(!gate) throw new Error('Falta el portón del puente');
      gate.name='Portón del bosque · hierro forjado';
      gate.position.z=KEEP_FRONT;
      gate.visible=false;
      gate.traverse(part=>{if(part.isMesh)part.receiveShadow=true;});
      world.add(gate);
      battleGate=gate;
    }).catch(error=>console.warn('Portón del puente del bosque',error));
  }
  function preload(route) {
    preloadBattleGate();
    moonSky ??= makeMoonSky();
    rescuedElves.preload();
    const woodland=stormwoodWoodland.preload();
    if(ready) return Promise.all([woodland,ready]);
    const loader=new THREE.GLTFLoader();
    ready = Promise.all([window.STORMWOOD_RESCUE_GLB,window.STORMWOOD_RESCUE_IMPACTS_GLB,window.STORMWOOD_BURNING_CAGE_GLB]
      .map(source=>loader.parseAsync(glbBuffer(source),''))).then(([{scene},{scene:effects},{scene:burningCage}])=>{
      const take=(name,d,source=scene)=>{const node=source.getObjectByName(name); node.position.z=-d; node.visible=false; world.add(node); return node;};
      const ice=take('Prision_de_escarcha',route.frozen), shards=take('Esquirlas',route.frozen);
      const cage=take('Jaula_de_varas',route.cage,burningCage);
      const fire=new THREE.Group();fire.name='Llamas_de_la_jaula';cage.add(fire);
      const door=cage.getObjectByName('Puerta_de_varas');
      combineCageMeshes(cage,door);
      combineCageMeshes(door);
      const colliders={ice:formCollider(ice),cage:formCollider(cage)};
      const flows={ice:makeSurfaceFlow('ice',colliders.ice),cage:makeSurfaceFlow('cage',colliders.cage)};
      const cageMats=new Set(colliders.cage.meshes.map(mesh=>mesh.material));
      for(const material of cageMats) {
        material.emissive.setHex(material.map?0xf0ac7a:0x826b57);
        material.emissiveMap=material.map;
        if(material.map)material.map.anisotropy=MOBILE?2:4;
      }
      const flameAtlas=combustionAtlas(burningCage.getObjectByName('Textura_de_fuego'),19,21);
      const smokeAtlas=combustionAtlas(burningCage.getObjectByName('Textura_de_humo'),18,23);
      fire.add(flameAtlas.mesh);cage.add(smokeAtlas.mesh);
      const fragments=shards.children.map(node=>({node,position:node.position.clone()}));
      const stone=scene.getObjectByName('Roca_ardiente');
      const rocks=Array.from({length:6},()=>{
        const body=stone.clone();
        world.add(body); body.visible=false;
        const trail=Array.from({length:7},(_,i)=>{const puff=smoke(i%3===0?0x9e392c:0x231c25); world.add(puff); puff.visible=false; return puff;});
        const warning=new THREE.Mesh(new THREE.RingGeometry(1.04,1.20,32),new THREE.MeshBasicMaterial({
          color:0xff5d42,transparent:true,depthWrite:false,side:THREE.DoubleSide,
        }));
        warning.rotation.x=-Math.PI/2;warning.visible=false;world.add(warning);
        return {body,trail,warning};
      });
      const steam=Array.from({length:3},()=>{const puff=smoke(0xc7e1e7); cage.add(puff); return puff;});
      const embers=Array.from({length:16},()=>{
        const spark=smoke(0xff7130,true);
        fire.add(spark);
        return spark;
      });
      const light=new THREE.Mesh(surfaceQuad,new THREE.MeshBasicMaterial({
        map:glowTex,color:0xff7437,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      }));
      light.position.set(0,.035,.1); light.scale.set(6.1,1,4.6); cage.add(light);
      const impacts=makeImpacts(effects);
      art={ice,shards,cage,fire,flameAtlas,smokeAtlas,door,cageMats,fragments,rocks,steam,embers,light,impacts,colliders,flows};
      if (renderer) {
        const surfaces=Object.values(flows).flatMap(flow=>flow.surfaces);
        for(const surface of surfaces)surface.visible=true;
        for (const prop of [ice,cage,fire,impacts[0].root]) {
          prop.visible=true;
          renderer.compileAsync(prop,camera,world).catch(error=>console.warn('Material del rescate',error));
          prop.visible=false;
        }
        for(const surface of surfaces)surface.visible=false;
      }
    }).catch(error=>console.warn('El Bosque de la Tormenta · Blender',error));
    return Promise.all([woodland,ready]);
  }
  function warmTrailActors(T,R,d) {
    if(!renderer||trailWarmupQueued||warmedTrailActors.size===4||d>48)return;
    const eagle=RIGS.find(rig=>rig.spec.glb==='eagle'&&rig.parts.some(part=>part.ims.some(([,host])=>host===IM.forestEagleFlap)));
    const candidates=[
      ['faun3',stormwoodActors.faun[3].userData.rigged?stormwoodActors.faun[3]:null],
      ['faun4',stormwoodActors.faun[4].userData.rigged?stormwoodActors.faun[4]:null],
      ['eagle',eagle],
      ['rock',art?.rocks[0].body],
    ];
    const next=candidates.find(([key,model])=>model&&!warmedTrailActors.has(key));
    if(!next)return;
    trailWarmupQueued=true;
    const prepare=()=>{
      trailWarmupQueued=false;
      if(state!==T||T.refuge?.stormwoodJourney!==R||T.crossing.d*DZ>48||graphicsLost)return;
      const [key,model]=next;
      warmedTrailActors.add(key);
      if(key==='eagle'){
        for(const part of model.parts)for(const [mesh,host] of part.ims){
          if(host===IM.forestEagleFlap)prepareOpeningMaterial(mesh);
        }
      } else model.traverse(mesh=>{if(mesh.isMesh)prepareOpeningMaterial(mesh);});
    };
    if(window.requestIdleCallback)requestIdleCallback(prepare);
    else setTimeout(prepare,40);
  }
  function bridge(group,from,to,returnSpan=false) {
    const middle=(from+to)/2, length=to-from;
    const stone=deck.material.clone();stone.color.setHex(0x9da5ad);
    const paving=bridgeDeckGeometry(0,-middle,BR_WIDTH,length,1.05,false);
    if(returnSpan){
      const {uv,position}=paving.attributes;
      stone.map=dawnPavingTex;
      stone.color.setHex(0x99a8bc);
      for(let i=8;i<12;i++)uv.setY(i,.12+.76*(length*.5-position.getZ(i))/length);
    }
    finishMattePaving(stone);
    if(returnSpan) stone.envMapIntensity=.13;
    const span=new THREE.Mesh(paving,stone);
    span.position.set(0,-.525,-middle);span.receiveShadow=true; group.add(span);
    const rails=M();
    for(const side of [-1,1]) {
      const x=side*(BR_WIDTH/2-.18);
      add(rails,G.box,'#565a62',0,x,.19,-middle,.37,.38,length);
      for(let d=from+.4;d<to;d+=3.4) {
        add(rails,G.box,'#696972',0,x,.49,-d,.48,.71,.59);
        add(rails,G.box,'#777880',0,x,.86,-d,.58,.17,.68);
      }
    }
    const rim=new THREE.Mesh(build(rails),MAT);rim.receiveShadow=true;group.add(rim);
    if(returnSpan) addApproachLanterns(group,from,to);
  }

  function addApproachLanterns(group,from,to) {
    const frames=M(), glass=M();
    const aura=new THREE.SpriteMaterial({map:glowTex,color:0xffac55,transparent:true,
      opacity:.28,depthWrite:false,blending:THREE.AdditiveBlending});
    for(let d=from+12;d<to-4;d+=15) for(const side of [-1,1]) {
      const x=side*(BR_WIDTH/2-.18);
      add(frames,G.box,'#575760',0,x,.53,-d,.44,1.05,.45);
      add(frames,G.box,'#372e31',0,x,1.01,-d,.34,.11,.34);
      add(frames,G.cone,'#52404a',0,x,1.37,-d,.25,.19,.25,0,Math.PI/4);
      add(glass,G.box,'#ffca82',0,x,1.15,-d,.18,.24,.18);
      for(const dx of [-.11,.11])for(const dz of [-.11,.11]) {
        add(frames,G.box,'#30292f',0,x+dx,1.15,-d+dz,.038,.29,.038);
      }
      const glow=new THREE.Sprite(aura);
      glow.position.set(x,1.15,-d);
      glow.scale.set(.9,1.1,1);
      group.add(glow);
    }
    group.add(new THREE.Mesh(build(frames),MAT),
      new THREE.Mesh(build(glass),new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})));
  }

  function makeMoonSky() {
    return celestialSky.texture((paint,w,h)=>{
      const sky=paint.createLinearGradient(0,0,0,h);
      for(const [at,color] of [[0,'#060e20'],[.28,'#152642'],[.52,'#293f58'],[.72,'#3f5670'],[1,'#26394c']])
        sky.addColorStop(at,color);
      paint.fillStyle=sky;
      paint.fillRect(0,0,w,h);
      celestialSky.paintMoon(paint,w,h);
      const x=w*.78,y=h*.205;

      const clouds=document.createElement('canvas');
      clouds.width=w;clouds.height=h;
      const layer=clouds.getContext('2d'), image=layer.createImageData(w,h), pixels=image.data;
      const lattice=(u,v)=>{
        const value=Math.imul(u+392,1664525)^Math.imul(v+843,1013904223);
        return ((Math.imul(value^(value>>>13),668265263)>>>0)%1024)/1023;
      };
      const billow=(u,v)=>{
        const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
        const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
        return lerp(lerp(lattice(ix,iy),lattice(ix+1,iy),sx),lerp(lattice(ix,iy+1),lattice(ix+1,iy+1),sx),sy);
      };
      for(let j=0;j<h;j++)for(let i=0;i<w;i++) {
        const u=i*.013,v=(j+i*.16)*.032;
        const field=billow(u,v)*.59+billow(u*2.55+28,v*2.32-11)*.27+billow(u*5.8-7,v*5.2)*.14;
        const lit=Math.max(0,1-Math.hypot((i-x)/124,(j-y)/97));
        const cover=smoothstep(field,.42,.72)*(.64-.26*lit);
        const pixel=(j*w+i)*4;
        pixels[pixel]=15+lit*80;pixels[pixel+1]=24+lit*95;pixels[pixel+2]=40+lit*114;
        pixels[pixel+3]=cover*255;
      }
      layer.putImageData(image,0,0);
      paint.drawImage(clouds,0,0);
    });
  }

  function dressMoonlitBridge(T,R,route) {
    const amount=stormwoodJourney.bridgeStorm(T);
    const onApproach=R&&(R.phase==='outbound'||R.phase==='reveal');
    if(onApproach&&!approachKeep) {
      approachKeep=dawnKeep.clone();
      approachKeep.name='Castillo al final del puente del bosque';
      approachKeep.position.z=-route.bridgeEnd+.36;
      const abutment=new THREE.Mesh(new THREE.BoxGeometry(25.7,8,15),new THREE.MeshStandardMaterial({
        color:0x626b78,map:stoneTex,roughness:.95}));
      abutment.position.set(0,-4.45,-8.7);
      approachKeep.add(abutment);
      world.add(approachKeep);
    }
    if(approachKeep)approachKeep.visible=Boolean(onApproach);
    if(!amount) {
      if(moonlitApproach&&R&&R.phase!=='victory') {
        world.background=fortressSky;
        world.fog.color.setHex(0x333e55);
        world.fog.near=17;world.fog.far=95;
        world.environmentIntensity=.42;
        SUN.color.setHex(0xaabbf1);RIM.color.setHex(0xaac4ff);bridgeLight.color.setHex(0xc0c9e8);
      }
      moonlitApproach=false;
      return;
    }
    moonlitApproach=Boolean(R);
    moonSky??=makeMoonSky();
    const cover=Math.round(amount*18)/18;
    world.background=R?celestialSky.blend(fortressSky,moonSky,cover):moonSky;
    world.fog.color.setHex(0x34465d);
    world.fog.near=R?lerp(17,31,amount):43;
    world.fog.far=R?lerp(95,145,amount):153;
    world.environmentIntensity=R?lerp(.42,.25,amount):.31;
    SUN.color.setHex(0xbccfff);
    SUN.intensity=lerp(SUN.intensity,.89+stormFlash*.73,amount);
    bridgeLight.color.setHex(0xadc0df);
    bridgeLight.intensity=lerp(bridgeLight.intensity,.91+stormFlash*.13,amount);
    RIM.color.setHex(0xa9c4f1);
    RIM.intensity=lerp(RIM.intensity,.98+stormFlash*.28,amount);
    renderRain(T,rainStreaks,rainRings,stormRainStrength(T)*lerp(1,.79,amount));
  }
  function terrain(group,route,pathX,floor) {
    const geom=new THREE.BufferGeometry(), positions=[],colors=[], shade=new THREE.Color();
    const vertex=(x,y,z,hex)=>{positions.push(x,y,z); shade.setHex(hex); colors.push(shade.r,shade.g,shade.b);};
    for(let d=route.trail-.13;d<route.trailEnd;d+=1.6) {
      const next=Math.min(route.trailEnd+.05,d+1.6), x=pathX(d), x1=pathX(next), h=floor(d), h1=floor(next);
      const shade1=Math.cos(d*16)<0?0x656143:0x55573d;
      const a=[x-2.87,h,-d,shade1], b=[x+2.87,h,-d,shade1], c=[x1-2.87,h1,-next,0x626045], e=[x1+2.87,h1,-next,0x626045];
      for(const p of [a,b,c,b,e,c])vertex(...p);
      for(const [edge,far,side] of [[a,c,-1],[b,e,1]]) {
        const g=[edge[0]+side*2.3,h-2.3,-d,0x373929], j=[far[0]+side*2.3,h1-2.3,-next,0x373929];
        for(const p of [edge,far,g,g,far,j])vertex(...p);
      }
    }
    geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geom.computeVertexNormals();
    const land=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98,side:THREE.DoubleSide}));
    land.receiveShadow=true; group.add(land);
  }
  function plantCourse(group,route,pathX,floor,foliage) {
    const sources=stormwoodForest.children.filter(mesh=>mesh.isInstancedMesh).slice(0,6);
    const sample=new THREE.Object3D(), color=new THREE.Color();
    const rows=MOBILE?3:4, step=MOBILE?7.4:6.1;
    const samples=Array.from({length:sources.length},()=>[]);
    const addTree=(x,y,d,seed,scale)=>{
      samples[seed%sources.length].push({x,y,d,seed,scale});
    };
    for(const side of [-1,1]) for(let row=0;row<rows;row++) for(let i=0;i*step<190;i++) {
      const d=i*step-6+2.1*Math.sin(i*3.71+row)+row*1.56;
      const center=pathX(d), slope=floor(d), edge=d>route.trail&&d<route.trailEnd?2.7:BR_WIDTH/2;
      const room=4.9+row*6.1+.9*Math.sin(i*2.4+side);
      addTree(center+side*(edge+room),slope-2.5-row*.87,d,i+row*3+(side>0?1:0),.91+.25*Math.sin(i*.86+row)**2);
    }
    for(let i=0;i<17;i++){
      const d=route.spanStart-2.5+i*.86;
      const x=(i%5-2)*2.65+.91*Math.sin(i*3);
      addTree(x,-10.2,d,i,.65+.22*Math.cos(i*2.18)**2);
    }
    for(const [i,list] of samples.entries()){
      const source=sources[i], batch=new THREE.InstancedMesh(source.geometry,source.material,list.length);
      for(const [j,{x,y,d,seed,scale}] of list.entries()){
        sample.position.set(x,y,-d);
        sample.rotation.y=seed*2.39996;
        sample.scale.set(scale,scale*(1+.11*Math.sin(seed*1.42)),scale);
        sample.updateMatrix();
        batch.setMatrixAt(j,sample.matrix);
        batch.setColorAt(j,color.setScalar(.81+.16*Math.cos(seed*1.91)**2));
      }
      stormwoodWoodland.trackFoliage(batch,list,foliage);
      batch.receiveShadow=true;group.add(batch);
    }
  }
  function makeCourse(R,route,pathX,floor) {
    const group=new THREE.Group();group.name='Sendero del bosque';world.add(group);
    const fallback=stormwoodWoodland.ready()?null:new THREE.Group();
    bridge(group,-12,route.spanStart);bridge(group,route.spanEnd,route.trail);
    bridge(group,route.trailEnd,route.bridgeEnd,true);
    const tiles=R.tiles.map(tile=>{
      const slab=forestProp('slab'+tile.index%3);
      const size=new THREE.Box3().setFromObject(slab).getSize(new THREE.Vector3());
      slab.scale.set(route.tileSize/size.x,.52/size.y,route.tileSize/size.z);
      slab.receiveShadow=true; group.add(slab);return slab;
    });
    const foliage=fallback?[]:stormwoodWoodland.createRoute(group,R,route,pathX,floor);
    if(fallback) {
      group.add(fallback);
      terrain(fallback,route,pathX,floor);
      const props=M();
      for(const [i,{d,offset,width}] of R.obstacles.entries()) {
        const x=pathX(d)+offset, y=floor(d);
        if(i%2===0) {
          add(props,G.sph,'#525345',0,x,y+.25,-d,width*.60,.66,width*.67,.63);
          add(props,G.sph,'#73745b',0,x+.42,y+.28,-d-.32,width*.33,.43,width*.41,.26);
        } else {
          add(props,G.cyl,'#4a3222',0,x,y+.30,-d,.29,width*1.53,.30,.28,Math.PI*.5);
          add(props,G.sph,'#656049',0,x+.34,y+.17,-d-.40,.43,.25,.32,.63);
        }
      }
      fallback.add(new THREE.Mesh(build(props),MAT));
      plantCourse(fallback,route,pathX,floor,foliage);
      const base=new THREE.Mesh(new THREE.BoxGeometry(116,1,222),new THREE.MeshStandardMaterial({color:0x28382b,roughness:1}));
      base.position.set(-5,-13,-82);fallback.add(base);
    }
    const pickup=new THREE.Group(), ice=new THREE.MeshStandardMaterial({color:0xb2ebff,emissive:0x235974,emissiveIntensity:1.4,metalness:.22,roughness:.29});
    for(let i=0;i<5;i++){
      const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.021,.021,.96,7),ice);
      const point=new THREE.Mesh(new THREE.ConeGeometry(.097,.28,4),ice);
      shaft.position.y=.51;point.position.y=1.1;
      const arrow=new THREE.Group();arrow.add(shaft,point);
      arrow.position.set((i-2)*.13,.09,Math.sin(i*2)*.19);arrow.rotation.z=(i-2)*.13;pickup.add(arrow);
    }
    const glow=smoke(0x62ceff,true);glow.position.y=.6;glow.scale.set(2.8,2.8,1);pickup.add(glow);
    group.add(pickup);
    return {group,fallback,tiles,pickup,foliage};
  }
  function rockTrail(T,rocks) {
    for(const [i,{body,trail,warning}] of art.rocks.entries()) {
      const rock=rocks[i];body.visible=!!rock&&!rock.landed;
      warning.visible=rock?.targetY!==undefined&&!rock.landed;
      for(const puff of trail)puff.visible=false;
      if(!rock)continue;
      const {from,age,flight}=rock, x=WX(rock.lx), z=WZ(rock.d), y=(rock.targetY??0)+.29;
      if(warning.visible) {
        warning.position.set(x,rock.targetY+.10,z);
        warning.material.opacity=.67+.23*Math.sin(age*15);
      }
      function at(node,p) {
        node.position.set(lerp(from.x,x,p),lerp(from.y,y,p)+Math.sin(p*Math.PI)*4.65,lerp(from.z,z,p));
      }
      at(body,clamp(age/flight,0,1));
      body.rotation.set(age*6.3,age*3.4+i,age*4.8+i);
      body.scale.setScalar(rock.radius*.65);
      for(const [j,puff] of trail.entries()){
        const emission=age-j*.072, p=emission/flight;
        if(p<0||p>1)continue;
        const dissipation=rock.landed?smoothstep(age-flight,0,.52):0;
        at(puff,p);
        puff.visible=true;
        puff.position.y+=j*.12; puff.position.x+=j*.065*Math.sin(j+i);
        puff.scale.setScalar(.77+j*.22);
        puff.material.opacity=(.66-j*.056)*(1-dissipation);
      }
    }
  }
  function render(T,R,route,pathX,floor) {
    if(battleGate)battleGate.visible=Boolean(T.refuge?.stormwoodFinale&&!R);
    dressMoonlitBridge(T,R,route);
    if(R) {
      course??=makeCourse(R,route,pathX,floor);
      course.group.visible=true;
      if(course.fallback&&stormwoodWoodland.ready()){
        course.foliage=stormwoodWoodland.createRoute(course.group,R,route,pathX,floor);
        course.fallback.removeFromParent();
        course.fallback=null;
      }
      stormwoodWoodland.clearPlayerView(T,R,floor,course.foliage);
      const d=T.crossing.d*DZ;
      warmTrailActors(T,R,d);
      course.pickup.visible=d>18&&d<38&&R.iceAt===null;
      course.pickup.position.set(route.ice.x,.07+.15*Math.sin(T.t*3.8),-route.ice.d);
      course.pickup.rotation.y=T.t*.54;
      for(const [i,tile] of R.tiles.entries()) {
        const slab=course.tiles[i], age=tile.fallsAt===null ? -Infinity : T.t-tile.fallsAt;
        const rumble=tile.fell?0:smoothstep(age,-PILLAR_COLLAPSE_DELAY,0);
        slab.visible=age<1.35;
        slab.position.set(tile.x+rumble*.065*Math.sin(T.t*31+i),-.16-(tile.fell?8*age**2:0),-tile.d);
        slab.rotation.set(tile.fell?i*.06*age:0,0,tile.fell?(i%2?.9:-.9)*age:rumble*.032*Math.sin(T.t*33+i));
      }
    } else if(course)course.group.visible=false;
    if(!art)return;
    const d=R?T.crossing.d*DZ:0;
    const iceAge=R?.frozenAt==null ? -1 : T.t-R.frozenAt-iceFractureDelay;
    const fireAge=R?.cageAt==null ? -1 : T.t-R.cageAt;
    art.ice.visible=!!R&&d<34&&iceAge<.13;
    art.shards.visible=!!R&&iceAge>=0&&iceAge<1.55;
    art.cage.visible=!!R&&Math.abs(route.cage-d)<40;
    art.fire.visible=art.cage.visible&&fireAge<.6;
    renderImpacts(T,R);
    if(R) {
      art.door.rotation.y=1.47*smoothstep(fireAge,.08,.86);
      if(art.shards.visible) for(const [i,{node,position}] of art.fragments.entries()) {
        node.position.copy(position);
        node.position.x+=iceAge*(position.x*.85+Math.sin(i)*.6);
        node.position.z+=iceAge*(Math.cos(i)*1.4+position.z);
        node.position.y+=iceAge*(1.9+i%4*.35)-iceAge**2*3.2;
        node.rotation.set(iceAge*4.6+i,iceAge*2,iceAge*2.7);
        node.scale.setScalar(1-smoothstep(iceAge,1,1.55));
      }
      if(art.cage.visible) {
        const last=R.impacts.at(-1);
        const steamAge=last&&!last.fire?T.t-last.at:Infinity;
        const extinguishing=1-smoothstep(steamAge,.02,.27);
        const fireLevel=1-(R.cageHits-extinguishing)/route.rescueHits;
        const flicker=.84+Math.sin(T.t*12.1)*.10+Math.cos(T.t*16.3)*.06;
        art.light.material.opacity=fireLevel*.66*flicker;
        for(const material of art.cageMats) {
          material.emissiveIntensity=material.map?.34+.60*fireLevel*flicker:.04+.18*fireLevel*flicker;
        }
        renderCombustion(T.t,fireLevel,steamAge);
        for(const [i,puff] of art.steam.entries()) {
          const p=(T.t*.51+i*.32)%1;
          const life=1-smoothstep(steamAge,.20,impactLife);
          puff.visible=life>.009;
          puff.position.set((i-1)*.80+p*.8*Math.sin(i),.58+p*3.43,.90-i*.81+p*.49);
          puff.scale.setScalar(.62+p*1.83);
          puff.material.opacity=.53*Math.sin(Math.PI*p)*life;
        }
        for(const [i,spark] of art.embers.entries()) {
          const p=(T.t*1.15+i*.171)%1, x=(i%8-3.5)*.60;
          spark.visible=fireLevel>.02;
          spark.position.set(x+Math.sin(i*1.9+p*4)*.22,.32+p*3.2,.86*Math.cos(i+p));
          spark.scale.setScalar(.08+.14*(1-p));
          spark.material.opacity=fireLevel*Math.sin(Math.PI*p);
        }
      }
    }
    rockTrail(T,R?.rocks??T.refuge?.rocks?.filter(rock=>rock.fiery)??[]);
  }

  function renderPeople(T,R,route,n) {
    const observer=T.crossing.d*DZ;
    for (const frozen of [true,false]) {
      const d=frozen?route.frozen:route.cage;
      if (Math.abs(observer-d)>=40 || !art || (frozen&&!art.ice.visible&&R.frozenAt===null) ||
          (!frozen&&!art.cage.visible)) continue;
      const openedAt=frozen?R.frozenAt:R.cageAt;
      for (const [i,x] of captiveLanes.entries()) {
        const pause=(frozen?.76:.91)+i*.087;
        const age=openedAt===null?-1:T.t-openedAt-pause;
        const origin={x,y:0,z:-d+(i%2===0?-.14:.17)};
        rescuedElves.render(i+(frozen?0:4),origin,Math.sign(x)*(frozen?.82:.25),3.62,age,n);
      }
    }
  }
  return { preload,rescueHit,render,renderPeople,impactLife,iceFractureDelay };
})();
