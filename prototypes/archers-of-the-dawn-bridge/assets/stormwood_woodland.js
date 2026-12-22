const stormwoodWoodland = (() => {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const sample = new THREE.Object3D(), tint = new THREE.Color(), inverse = new THREE.Matrix4();
  const probe = new THREE.Line3(), closest = new THREE.Vector3(), bound = new THREE.Vector3();
  let loading, models, bridgeTrees, corridor = [];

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
        models = scene;
      }).catch(error => {
        loading = null;
        console.warn('Modelos del sendero del Bosque de la Tormenta', error);
      });
    return loading;
  }

  function meshBatches(container, name, placements) {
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
      container.add(mesh);
    });
  }

  function createRoute(group,R,route,pathX,floor) {
    const woodland = new THREE.Group();
    woodland.name = 'Sendero texturizado de Blender';
    group.add(woodland);
    const source = models.getObjectByName('Sendero').clone();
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
        const offset = side*((onTrail?6.78:BR_WIDTH/2+3.84)+row*6.25+.68*Math.sin(i*2.47+row));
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
      for (let from=0;from<placements.length;from+=17) meshBatches(woodland,name,placements.slice(from,from+17));
    }
    return woodland;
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

  return { preload,createRoute,upgradeBridge,cameraObstruction,ready:()=>Boolean(models) };
})();
