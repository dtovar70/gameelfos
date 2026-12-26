const stormwoodWoodland = (() => {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const sample = new THREE.Object3D(), tint = new THREE.Color(), inverse = new THREE.Matrix4();
  const probe = new THREE.Line3(), closest = new THREE.Vector3(), bound = new THREE.Vector3();
  const groundBands = new Map(), bandLength = 2.5;
  const groundVertex = new THREE.Vector3();
  const foregroundMaterials = new WeakMap();
  const leafMasks = new WeakMap(), leafUv = new THREE.Vector2();
  const sightBounds = new THREE.Box3(), hits = [];
  const sightRays = Array.from({length:10},()=>new THREE.Raycaster());
  let loading, models, sendero, rampAligned=false, bridgeTrees, corridor = [];

  function preload() {
    if (!loading) loading = new THREE.GLTFLoader()
      .parseAsync(glbBuffer(window.STORMWOOD_WOODLAND_GLB), '')
      .then(({ scene }) => {
        scene.traverse(node => {
          if (!node.isMesh) return;
          const mat = node.material;
          if (mat.name.includes('Hojas') || mat.name.includes('Frondas')) {
            mat.transparent = false;
            mat.alphaTest = .47;
            mat.depthWrite = true;
            mat.side = THREE.DoubleSide;
            mat.emissive.setHex(0x18230f);
            mat.emissiveIntensity = .23;
            mat.needsUpdate = true;
          }
          if (mat.map) mat.map.anisotropy = MOBILE ? 2 : 4;
          if (renderer) for (const map of [mat.map, mat.normalMap]) if (map) renderer.initTexture(map);
        });
        scene.updateMatrixWorld(true);
        sendero = scene.getObjectByName('Sendero');
        models = scene;
      }).catch(error => {
        loading = null;
        console.warn('Modelos del sendero del Bosque de la Tormenta', error);
      });
    return loading;
  }

  function alignRamp(route,pathX,floor) {
    if(!sendero||rampAligned)return;
    rampAligned=true;
    sendero.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const positions=mesh.geometry.attributes.position;
      for(let i=0;i<positions.count;i++) {
        const d=route.trail-positions.getZ(i);
        if(d<101)continue;
        const oldCenter=-16.6*(1-smoothstep(d,107,route.trailEnd));
        const oldHeight=-5.6*(1-smoothstep(d,109,route.trailEnd));
        const x=positions.getX(i), y=positions.getY(i);
        const shoulder=1-smoothstep(Math.abs(x-oldCenter),8.8,27);
        positions.setXY(i,x+pathX(d)-oldCenter,y+(floor(d)-oldHeight)*shoulder);
      }
      positions.needsUpdate=true;
      mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
      const vertices=[];
      for(let i=0;i<positions.count;i++){
        groundVertex.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
        vertices.push([groundVertex.x,route.trail-groundVertex.z,groundVertex.y]);
      }
      const index=mesh.geometry.index, count=index?.count??positions.count;
      for(let i=0;i<count;i+=3){
        const a=vertices[index?index.getX(i):i], b=vertices[index?index.getX(i+1):i+1], c=vertices[index?index.getX(i+2):i+2];
        const ux=b[0]-a[0], ud=b[1]-a[1], vx=c[0]-a[0], vd=c[1]-a[1];
        const determinant=ux*vd-ud*vx;
        if(Math.abs(determinant)<1e-8)continue;
        const triangle={a,ux,ud,vx,vd,uy:b[2]-a[2],vy:c[2]-a[2],inverse:1/determinant};
        const first=Math.floor(Math.min(a[1],b[1],c[1])/bandLength);
        const last=Math.floor(Math.max(a[1],b[1],c[1])/bandLength);
        for(let band=first;band<=last;band++){
          if(!groundBands.has(band))groundBands.set(band,[]);
          groundBands.get(band).push(triangle);
        }
      }
    });
  }
  function groundHeight(x,d,route,pathX,floor) {
    if(d>=route.trailEnd)return 0;
    if(sendero) {
      alignRamp(route,pathX,floor);
      let height=-Infinity;
      for(const {a,ux,ud,vx,vd,uy,vy,inverse} of groundBands.get(Math.floor(d/bandLength))??[]){
        const x0=x-a[0], d0=d-a[1];
        const u=(x0*vd-d0*vx)*inverse, v=(ux*d0-ud*x0)*inverse;
        if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)height=Math.max(height,a[2]+uy*u+vy*v);
      }
      if(height>-Infinity)return height;
    }
    return floor(d)-clamp((Math.abs(x-pathX(d))-2.87)/2.3,0,1)*2.3;
  }

  function foregroundMaterial(source) {
    if(Array.isArray(source))return source.map(foregroundMaterial);
    let material=foregroundMaterials.get(source);
    if(material)return material;
    material=source.clone();
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`
        #include <common>
        attribute float trailOpacity;
        varying float vTrailOpacity;
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vTrailOpacity = trailOpacity;
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
        #include <common>
        varying float vTrailOpacity;
      `).replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        if (vTrailOpacity <= 0.0) discard;
        if (vTrailOpacity < 1.0) {
          float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (vTrailOpacity <= dither) discard;
        }
      `);
    };
    foregroundMaterials.set(source,material);
    return material;
  }

  function trackFoliage(mesh, placements, foliage) {
    const source=mesh.geometry, probeMesh=new THREE.Mesh(source,mesh.material);
    if(!source.boundingBox)source.computeBoundingBox();
    // Share the model's vertex buffers. Each batch has its own per-instance opacity.
    const geometry=new THREE.BufferGeometry();
    geometry.setIndex(source.index);
    for(const [name,attribute] of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
    geometry.groups=source.groups;
    const opacity=new THREE.InstancedBufferAttribute(new Float32Array(placements.length).fill(1),1);
    opacity.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('trailOpacity',opacity);
    mesh.geometry=geometry;
    mesh.material=foregroundMaterial(mesh.material);
    for(const [index,plant] of placements.entries()) {
      if(!plant.parts){
        Object.assign(plant,{parts:[],bounds:new THREE.Box3(),opacity:1,restoreAt:0});
        foliage.push(plant);
      }
      // Trail plants use world coordinates and all parts of a plant share its opacity.
      const matrix=new THREE.Matrix4();
      mesh.getMatrixAt(index,matrix);
      const bounds=source.boundingBox.clone().applyMatrix4(matrix);
      plant.bounds.union(bounds);
      plant.parts.push({probeMesh,matrix,bounds,opacity,index});
    }
  }

  function isVisibleHit(hit, material) {
    if(!material.alphaTest||!material.map?.image||!hit.uv)return true;
    const map=material.map;
    if(!leafMasks.has(map)) {
      const canvas=document.createElement('canvas');
      canvas.width=Math.min(192,map.image.width);
      canvas.height=Math.min(192,map.image.height);
      const paint=canvas.getContext('2d',{willReadFrequently:true});
      paint.drawImage(map.image,0,0,canvas.width,canvas.height);
      leafMasks.set(map,paint.getImageData(0,0,canvas.width,canvas.height));
    }
    const {data,width,height}=leafMasks.get(map);
    map.transformUv(leafUv.copy(hit.uv));
    const x=clamp(Math.floor(leafUv.x*width),0,width-1), y=clamp(Math.floor(leafUv.y*height),0,height-1);
    return data[(y*width+x)*4+3]>=material.alphaTest*255;
  }

  function blocksPlayer(plant) {
    if(!sightBounds.intersectsBox(plant.bounds))return false;
    for(const part of plant.parts) {
      if(!sightBounds.intersectsBox(part.bounds))continue;
      const {probeMesh,matrix,bounds}=part;
      probeMesh.matrixWorld.copy(matrix);
      for(const ray of sightRays) {
        if(!ray.ray.intersectsBox(bounds))continue;
        hits.length=0;
        probeMesh.raycast(ray,hits);
        for(const hit of hits) {
          const material=Array.isArray(probeMesh.material)?probeMesh.material[hit.face.materialIndex]:probeMesh.material;
          if(isVisibleHit(hit,material))return true;
        }
      }
    }
    return false;
  }

  let lastSightFrame;
  function clearPlayerView(T,R,floor,foliage) {
    const dt=clamp(animT-(lastSightFrame??animT-1/60),0,.1);
    lastSightFrame=animT;
    const C=T.crossing, active=['trail','outbound'].includes(R.phase)&&!C.death&&!C.fall;
    if(active) {
      const d=C.d*DZ, x=WX(T.px), y=floor(d)+C.lift;
      const aiming=C.aim?.moved||T.t-C.shotAt<.30;
      const lateral=aiming?.53:.31;
      sightBounds.set(camera.position,camera.position);
      for(const [i,ray] of sightRays.entries()) {
        const height=i===9?1.86:.16+Math.floor(i/3)*.69;
        const side=i===9?0:(i%3-1)*lateral;
        closest.set(x+camera.matrixWorld.elements[0]*side,y+height,-d+camera.matrixWorld.elements[2]*side);
        sightBounds.expandByPoint(closest);
        const direction=ray.ray.direction.subVectors(closest,camera.position);
        const distance=direction.length();
        ray.ray.origin.copy(camera.position);
        direction.divideScalar(distance);
        ray.near=camera.near;
        ray.far=distance-.08;
      }
    }
    for(const plant of foliage) {
      let opacity=plant.opacity;
      if(!active)opacity=1;
      else if(blocksPlayer(plant)) {
        opacity=Math.max(0,opacity-dt/.08);
        // Give gaps between nearby leaves a few frames before bringing back the tree.
        plant.restoreAt=animT+.07;
      } else if(animT>=plant.restoreAt)opacity=Math.min(1,opacity+dt/.20);
      if(opacity===plant.opacity)continue;
      plant.opacity=opacity;
      for(const part of plant.parts) {
        part.opacity.setX(part.index,opacity);
        part.opacity.needsUpdate=true;
      }
    }
  }

  function meshBatches(container, name, placements, foliage) {
    const source = models.getObjectByName(name);
    inverse.copy(source.matrixWorld).invert();
    source.traverse(node => {
      if (!node.isMesh) return;
      const local = new THREE.Matrix4().multiplyMatrices(inverse,node.matrixWorld);
      const mesh = new THREE.InstancedMesh(node.geometry,node.material,placements.length);
      mesh.name = name + ' · ' + node.material.name;
      for (const [i,place] of placements.entries()) {
        sample.position.set(place.x,place.y,-place.d);
        sample.rotation.set(0,place.yaw,0);
        sample.scale.set(place.size,place.height ?? place.size,place.size);
        sample.updateMatrix();
        mesh.setMatrixAt(i,sample.matrix.multiply(local));
        mesh.setColorAt(i,tint.setScalar(place.shade ?? 1));
      }
      mesh.receiveShadow = true;
      if(foliage)trackFoliage(mesh,placements,foliage);
      container.add(mesh);
    });
  }

  function createRoute(group,R,route,pathX,floor) {
    const woodland = new THREE.Group();
    const foliage = [];
    woodland.name = 'Sendero texturizado de Blender';
    group.add(woodland);
    alignRamp(route,pathX,floor);
    const source = sendero.clone();
    source.position.z = -route.trail;
    source.traverse(node => { if (node.isMesh) node.receiveShadow = true; });
    woodland.add(source);
    const base = models.getObjectByName('Suelo_del_bosque').clone();
    base.position.set(0,-12.8,0);
    woodland.add(base);

    const batches = new Map();
    function plant(name,x,y,d,yaw,size,shade) {
      if (!batches.has(name)) batches.set(name,[]);
      batches.get(name).push({x,y,d,yaw,size,shade});
    }
    function bank(d,offset) {
      const shoulder = smoothstep(Math.abs(offset),2.7,8.8);
      const drop = shoulder * (1.7 + .88*Math.sin(d*.29+offset*.77) + .34*Math.sin(d*.92+offset));
      return lerp(floor(d)-drop,-12.74,smoothstep(Math.abs(offset),8.8,27));
    }

    corridor = [];
    const roots = ['Helechos','Raices','Piedras_y_musgo','Matorral','Helechos'];
    for (const side of [-1,1]) {
      for (let row=0;row<3;row++) for (let i=0;i<32;i++) {
        const d = 2+i*(MOBILE?6.05:5.90)+.86*Math.cos(i*2.17+row)+row*.76;
        const onTrail = d>=route.trail-1&&d<=route.trailEnd+1;
        const v = (i+row+(side===1?1:0))%3;
        const size = .86+.25*Math.cos(i*.87+row+side)**2;
        const station=onTrail&&row===0&&route.faunStations.find(spot=>Math.sign(spot.shoulder)===side);
        const clearing=station?3.45*(1-smoothstep(Math.abs(d-station.d),2.2,5.8)):0;
        const offset = side*((onTrail?6.78:BR_WIDTH/2+3.84)+row*6.25+.68*Math.sin(i*2.47+row)+clearing);
        const y = onTrail ? bank(d,offset)-.15 : -3.20-row*2.8+.37*Math.sin(i*.91);
        const x = pathX(d)+offset;
        const near = onTrail&&row===0 || row===0&&d<48;
        plant((near?'Roble_':'Copa_distante_')+v,x,y,d,i*2.39996+row*1.13,size,near ? .94 : .79+.11*size);
        if (near&&onTrail) corridor.push({x,y:y+2.2*size,d,radius:.72*size});
      }
      for (let i=0;i<33;i++) {
        const d = route.trail+1+i*(route.trailEnd-route.trail-2)/33+.38*Math.sin(i*4.6);
        const offset=side*(3.26+(i%4)*.47+.18*Math.sin(i*2.03));
        const stem=roots[(i+(side>0?2:0))%roots.length];
        plant(stem,pathX(d)+offset,bank(d,offset)-.055,d,i*2.31,.62+.40*Math.cos(i*1.41+side)**2,.90);
      }
    }
    for (let i=0;i<22;i++) {
      const d=route.spanStart-2.3+i*.69;
      const x=(i%6-2.5)*2.42+.84*Math.sin(i*3.08);
      plant('Copa_distante_'+i%3,x,-10.72,d,i*2.39,.55+.13*Math.sin(i*1.68)**2,.86);
    }
    for (const obstacle of R.obstacles) {
      const {d,offset,yaw,model,scale} = obstacle, x=pathX(d)+offset, y=floor(d);
      plant(model,x,y,d,yaw,scale,.98);
      corridor.push({x,y:y+.35*scale,d,radius:.69*scale});
      const side=Math.sign(offset);
      plant('Helechos',x+side*.90,y-.08,d+.60,-yaw,.79,.88);
      plant('Piedras_y_musgo',x+side*.69,y-.12,d-.54,yaw,.58,.92);
    }
    for (const [name,placements] of batches) {
      placements.sort((a,b)=>a.d-b.d);
      // Clip sections independently so detailed trees behind the camera don't cost mobile draw time.
      const occluders=name.startsWith('Roca_')||name==='Piedras_y_musgo'?null:foliage;
      for (let from=0;from<placements.length;from+=17) meshBatches(woodland,name,placements.slice(from,from+17),occluders);
    }
    return foliage;
  }

  function upgradeBridge(group) {
    if (!models || bridgeTrees) return;
    bridgeTrees = new THREE.Group();
    bridgeTrees.name = 'Árboles y corteza del puente';
    for (const [i,old] of group.children.filter(mesh=>mesh.isInstancedMesh).entries()) {
      const transform = new THREE.Matrix4(), scale = new THREE.Vector3();
      const rotation = new THREE.Quaternion(), point=new THREE.Vector3(), euler=new THREE.Euler();
      const placements=[];
      for(let j=0;j<old.count;j++) {
        old.getMatrixAt(j,transform);
        transform.decompose(point,rotation,scale);
        old.getColorAt(j,tint);
        placements.push({ x:point.x,y:point.y-.10,d:-point.z,yaw:euler.setFromQuaternion(rotation).y,
          size:scale.x,height:scale.y,shade:clamp(tint.r,.80,.99) });
      }
      meshBatches(bridgeTrees,'Copa_distante_'+i%3,placements);
      old.visible=false;
    }
    group.add(bridgeTrees);
  }

  function cameraObstruction(eye,subject) {
    probe.set(eye,subject);
    let overlap=0;
    for (const item of corridor) {
      if (Math.abs(item.d+eye.z)>10) continue;
      bound.set(item.x,item.y,-item.d);
      probe.closestPointToPoint(bound,true,closest);
      overlap=Math.max(overlap,1-smoothstep(closest.distanceTo(bound),item.radius,item.radius+.42));
    }
    return overlap;
  }

  return { preload,createRoute,upgradeBridge,cameraObstruction,groundHeight,trackFoliage,clearPlayerView,ready:()=>Boolean(models) };
})();
