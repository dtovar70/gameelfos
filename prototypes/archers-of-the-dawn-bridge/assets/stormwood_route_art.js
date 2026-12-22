const stormwoodRouteArt = (() => {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  let art, ready, course, smokeTexture;
  const captiveLanes = [-1.56, -.52, .52, 1.56];
  const flamePose = new THREE.Object3D();
  const smokeCount = 12;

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
      for (const attribute of ['position','normal']) {
        const array=new Float32Array(sources.reduce((size,source)=>size+source.getAttribute(attribute).array.length,0));
        let offset=0;
        for (const source of sources) {
          const data=source.getAttribute(attribute).array;
          array.set(data,offset); offset+=data.length;
        }
        geometry.setAttribute(attribute,new THREE.BufferAttribute(array,3));
      }
      group.add(new THREE.Mesh(geometry,material));
      for (const source of sources) source.dispose();
    }
  }
  function preload(route) {
    rescuedElves.preload();
    stormwoodWoodland.preload();
    if(ready) return;
    ready = new THREE.GLTFLoader().parseAsync(glbBuffer(window.STORMWOOD_RESCUE_GLB), '').then(({scene})=>{
      const take=(name,d)=>{const node=scene.getObjectByName(name); node.position.z=-d; node.visible=false; world.add(node); return node;};
      const ice=take('Prision_de_escarcha',route.frozen), shards=take('Esquirlas',route.frozen);
      const cage=take('Jaula_de_varas',route.cage), fire=take('Llamas_de_la_jaula',route.cage), gate=take('Porton',route.gate);
      const door=cage.getObjectByName('Puerta_de_varas'), grille=gate.getObjectByName('Reja_movil');
      combineCageMeshes(cage,door);
      combineCageMeshes(door);
      const flames=fire.children.map(node=>node.position.clone());
      const fireLayers=[];
      fire.children[0].traverse(node=>{
        if (!node.isMesh) return;
        node.updateMatrix();
        const batch=new THREE.InstancedMesh(node.geometry.clone().applyMatrix4(node.matrix),node.material,flames.length);
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        batch.frustumCulled=false;
        fireLayers.push(batch);
      });
      fire.clear();fire.add(...fireLayers);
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
      const haze=Array.from({length:smokeCount},(_,i)=>{const puff=smoke(i%4===0?0xc7e1e7:0x4a3c43); cage.add(puff); return puff;});
      const embers=Array.from({length:16},()=>{
        const spark=smoke(0xff7130,true);
        fire.add(spark);
        return spark;
      });
      const light=new THREE.Mesh(surfaceQuad,new THREE.MeshBasicMaterial({
        map:glowTex,color:0xff7437,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      }));
      light.position.set(0,.035,.1); light.scale.set(6.1,1,4.6); cage.add(light);
      const crystalMaterial=new THREE.MeshStandardMaterial({color:0xff4c56,roughness:.29,emissive:0xb5112f,emissiveIntensity:1.15});
      const glowMaterial=new THREE.MeshStandardMaterial({color:0xc9ff81,roughness:.38,emissive:0x387b0c,emissiveIntensity:1.32});
      const markers=Array.from({length:8},(_,i)=>{
        const frozen=i<4, mesh=new THREE.Mesh(new THREE.OctahedronGeometry(frozen?.29:.20),frozen?crystalMaterial:glowMaterial);
        world.add(mesh);mesh.visible=false;return mesh;
      });
      art={ice,shards,cage,fire,fireLayers,gate,door,grille,flames,fragments,rocks,haze,embers,light,markers};
      if (renderer) {
        for (const prop of [cage,fire]) {
          prop.visible=true;
          renderer.compileAsync(prop,camera,world).catch(error=>console.warn('Material de la jaula',error));
          prop.visible=false;
        }
      }
    }).catch(error=>console.warn('El Bosque de la Tormenta · Blender',error));
  }
  function bridge(group,from,to) {
    const middle=(from+to)/2, length=to-from;
    const stone=deck.material.clone();stone.color.setHex(0x9da5ad);
    const span=new THREE.Mesh(bridgeDeckGeometry(0,-middle,BR_WIDTH,length,1.05,false),stone);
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
  function plantCourse(group,route,pathX,floor) {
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
      batch.receiveShadow=true;group.add(batch);
    }
  }
  function makeCourse(R,route,pathX,floor) {
    const group=new THREE.Group();group.name='Sendero del bosque';world.add(group);
    const fallback=new THREE.Group();
    group.add(fallback);
    bridge(group,-12,route.spanStart);bridge(group,route.spanEnd,route.trail);
    bridge(group,route.trailEnd,route.chaseEnd+9);
    terrain(fallback,route,pathX,floor);
    const tiles=R.tiles.map(tile=>{
      const slab=forestProp('slab'+tile.index%3);
      const size=new THREE.Box3().setFromObject(slab).getSize(new THREE.Vector3());
      slab.scale.set(route.tileSize/size.x,.52/size.y,route.tileSize/size.z);
      slab.receiveShadow=true; group.add(slab);return slab;
    });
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
    plantCourse(fallback,route,pathX,floor);
    const base=new THREE.Mesh(new THREE.BoxGeometry(116,1,222),new THREE.MeshStandardMaterial({color:0x28382b,roughness:1}));
    base.position.set(-5,-13,-82);fallback.add(base);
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
    return {group,fallback,tiles,pickup,woodland:null};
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
    if(R) {
      course??=makeCourse(R,route,pathX,floor);
      course.group.visible=true;
      if(!course.woodland&&stormwoodWoodland.ready()){
        course.woodland=stormwoodWoodland.createRoute(course.group,R,route,pathX,floor);
        course.fallback.removeFromParent();
        course.fallback=null;
      }
      const d=T.crossing.d*DZ;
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
    const iceAge=R?.frozenAt==null ? -1 : T.t-R.frozenAt;
    const fireAge=R?.cageAt==null ? -1 : T.t-R.cageAt;
    const closeAge=R?.closedAt==null ? -1 : T.t-R.closedAt;
    art.ice.visible=!!R&&d<34&&iceAge<.13;
    art.shards.visible=!!R&&iceAge>=0&&iceAge<1.55;
    art.cage.visible=!!R&&Math.abs(route.cage-d)<40;
    art.fire.visible=art.cage.visible&&fireAge<.6;
    art.gate.visible=!!R&&d>100;
    for(const mesh of art.markers)mesh.visible=false;
    if(R) {
      const marks=R.phase==='frozen'?R.crystals:R.phase==='cage'?R.flames:[];
      for(const [i,e] of marks.entries()) {
        const mesh=art.markers[(R.phase==='frozen'?0:4)+i];
        mesh.visible=e.hitAt===null; mesh.position.set(e.x,e.h,-e.d);
        mesh.rotation.y=T.t*.55+i; mesh.scale.setScalar(1+.15*Math.sin(T.t*4+i));
      }
      art.door.rotation.y=1.47*smoothstep(fireAge,.08,.86);
      art.grille.position.y=5.2*(1-smoothstep(closeAge,.12,.83));
      if(art.shards.visible) for(const [i,{node,position}] of art.fragments.entries()) {
        node.position.copy(position);
        node.position.x+=iceAge*(position.x*.85+Math.sin(i)*.6);
        node.position.z+=iceAge*(Math.cos(i)*1.4+position.z);
        node.position.y+=iceAge*(1.9+i%4*.35)-iceAge**2*3.2;
        node.rotation.set(iceAge*4.6+i,iceAge*2,iceAge*2.7);
        node.scale.setScalar(1-smoothstep(iceAge,1,1.55));
      }
      if(art.cage.visible) {
        const remaining=R.flames.filter(e=>e.hitAt===null).length;
        const fireLevel=fireAge<0?remaining/4:1-smoothstep(fireAge,0,.63);
        art.light.material.opacity=fireLevel*(.50+Math.sin(T.t*15)*.14);
        let lit=0;
        for(const [i,position] of art.flames.entries()) {
          const mark=R.flames[(position.x<0?0:1)+(position.y>.48?2:0)];
          const fade=mark.hitAt===null?1:1-smoothstep(T.t-mark.hitAt,0,.48);
          const curl=Math.sin(T.t*12.7+i*1.8);
          if(fade<=.006)continue;
          flamePose.position.copy(position);
          flamePose.scale.set(.88+curl*.19,(1.33+i%4*.19+curl*.39)*fade,.92+curl*.15);
          flamePose.rotation.set(0,i*2.4,curl*.30);
          flamePose.updateMatrix();
          for(const layer of art.fireLayers)layer.setMatrixAt(lit,flamePose.matrix);
          lit++;
        }
        for(const layer of art.fireLayers){layer.count=lit;layer.instanceMatrix.needsUpdate=true;}
        for(const [i,puff] of art.haze.entries()) {
          const steam=i%4===0, mark=R.flames[(i-(steam?i/4:0))%4];
          const since=mark.hitAt===null?0:T.t-mark.hitAt;
          const p=(T.t*.51+i*.231)%1;
          const life=steam ? (mark.hitAt!==null?1-smoothstep(since,.1,1.25):0) :
            (mark.hitAt===null?1:1-smoothstep(since,.21,1.52));
          puff.visible=life>.009;
          puff.position.set(mark.x+p*.8*Math.sin(i),.65+p*3.95,1.25-i%3*.87+p*.56);
          puff.scale.setScalar(.65+p*2.28);
          puff.material.opacity=.82*Math.sin(Math.PI*p)*life;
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
  return { preload,render,renderPeople };
})();
