const rescuedElves = (() => {
  const { smoothstep } = THREE.MathUtils;
  const elfCount = 8, motesPerElf = 14;
  const duration = 2.62;
  let elves = [], loading, trail, used = 0;

  function createTrail() {
    const count = elfCount * motesPerElf;
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position',3],['style',3]]) {
      geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(count * size),size).setUsage(THREE.DynamicDrawUsage));
    }
    const material = new THREE.ShaderMaterial({
      uniforms:{ viewport:{ value:1 } },
      transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,
      vertexShader:`
        attribute vec3 style;
        uniform float viewport;
        varying vec3 glow;
        void main() {
          vec4 view = modelViewMatrix * vec4(position,1.);
          glow = style;
          gl_PointSize = clamp(style.x * viewport / max(-view.z,.3),1.,72.);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader:`
        varying vec3 glow;
        void main() {
          vec2 p = gl_PointCoord * 2. - 1.;
          p.x *= 1.35;
          float r = dot(p,p);
          float edge = 1. - smoothstep(.06,1.,r);
          vec3 green = vec3(.47,1.,.18);
          vec3 gold = vec3(1.,.92,.24);
          vec3 color = mix(mix(green,gold,glow.z),vec3(1.,1.,.76),exp(-r*13.)*.59);
          gl_FragColor = vec4(color,glow.y*edge*edge*.79);
        }`,
    });
    const points = new THREE.Points(geometry,material);
    points.name = 'Estela dorada y verde de las elfas';
    points.frustumCulled = false;
    points.visible = false;
    world.add(points);
    return points;
  }

  function preload() {
    if (loading) return loading;
    const spec = { refugeBuffalo:true, glb:'elfTripo' };
    const textures = Object.entries(window.GLBTEX[spec.glb] ?? {});
    const rig = () => loadRigAsset(spec,window.GLB[spec.glb]);
    loading = Promise.all([
      Promise.all(Array.from({length:elfCount},rig)),
      Promise.all(textures.map(async ([key,url])=>[key,await sharedRigTexture(url)])),
    ]).then(([assets,maps])=>{
      const bounds = new THREE.Box3().setFromObject(assets[0].scene);
      const scale = 1.77 / (bounds.max.y - bounds.min.y);
      const offset = bounds.getCenter(new THREE.Vector3()).multiplyScalar(-scale);
      offset.y = -bounds.min.y * scale;
      const mapsByName = new Map(maps), compact = new Map();
      elves = assets.map(({scene},index)=>{
        const root = new THREE.Group(), bones = {}, materials = [];
        root.name = 'Elfa del rescate ' + (index + 1);
        scene.scale.setScalar(scale);
        scene.position.copy(offset);
        root.add(scene); world.add(root); root.visible = false;
        let part = 0;
        scene.traverse(node=>{
          if (node.isBone) bones[node.name.replace(/^mixamorig:?/,'')] = node;
          if (!node.isSkinnedMesh) return;
          const mat = node.material.clone();
          mat.map = mapsByName.get(mat.name) ?? mat.map;
          mat.color.setHex(0xffffff);
          mat.transparent = true;
          mat.emissiveMap = mat.map;
          mat.emissive.setHex(0xdfff84);
          mat.emissiveIntensity = .10;
          node.material = mat;
          node.frustumCulled = false;
          materials.push(mat);
          if (MOBILE) {
            const geometry = node.geometry;
            if (!compact.has(geometry)) {
              const reduced = geometry.clone();
              reduced.setIndex(modelIndex(spec.glb,part,geometry.index,true));
              compact.set(geometry,reduced);
            }
            node.geometry = compact.get(geometry);
          }
          part++;
        });
        const animation = window.ELF_BRIDGE_ANIMATIONS;
        const standing = humanoidClip(bones,animation.jump,'stand',0);
        const running = humanoidClip(bones,animation.run,'run',0);
        const mixer = new THREE.AnimationMixer(scene);
        const idle = mixer.clipAction(standing).play();
        const run = mixer.clipAction(running).play();
        idle.paused = run.paused = true;
        return {root,mixer,idle,run,materials};
      });
      trail = createTrail();
      if (renderer) {
        for (const [,map] of maps) if (map) renderer.initTexture(map);
        const first = elves[0].root;
        first.visible = true;
        const compiled = renderer.compileAsync(first,camera,world);
        first.visible = false;
        compiled.catch(error=>console.warn('Material de las elfas',error));
      }
    }).catch(error=>{
      loading = null;
      console.warn('Elfas rescatadas',error);
    });
    return loading;
  }

  function beginFrame() {
    used = 0;
    for (const {root} of elves) root.visible = false;
    if (trail) trail.visible = false;
  }

  function render(index, origin, speedX, speedZ, runAge, counts) {
    if (runAge >= duration) return;
    const elapsed = Math.max(0,runAge);
    const travel = elapsed - .12 * (1 - Math.exp(-elapsed / .12));
    const opacity = 1 - smoothstep(elapsed,.44,2.04);
    const straight = origin.doorZ === undefined ? 0 : (origin.doorZ - origin.z) / speedZ;
    const turnProgress = origin.doorZ === undefined ? 1 : smoothstep(travel,straight,straight+.36);
    function lateral(distance) {
      if (origin.doorZ === undefined) return distance * speedX;
      const turn = Math.max(0,distance - straight);
      return speedX * (turn - .18 * (1 - Math.exp(-turn / .18)));
    }
    const x = origin.x + lateral(travel), z = origin.z + speedZ * travel;
    const heightAt = depth => origin.stepOff === undefined ? origin.y
      : origin.y * (1 - smoothstep(depth,origin.stepOff,origin.stepOff+.43));
    const y = heightAt(z);
    const yaw = Math.atan2(speedX * turnProgress,speedZ);
    const elf = elves[index];
    if (!elf) {
      if (opacity < .22) return;
      const key = elapsed > 0 ? 'escaping' : 'captive';
      put(IM[key],counts[key]++,x,y,z,yaw,CAPTIVE_SCALE);
      return;
    }
    elf.root.visible = opacity > .005;
    if (elf.root.visible) {
      const stride = Math.hypot(speedX,speedZ) * travel / 2.22;
      const blend = smoothstep(elapsed,0,.23);
      elf.idle.time = .035;
      elf.run.time = (stride % 1) * elf.run.getClip().duration;
      elf.idle.setEffectiveWeight(1 - blend);
      elf.run.setEffectiveWeight(blend);
      elf.mixer.update(0);
      elf.root.position.set(x,y,z);
      elf.root.rotation.y = yaw;
      for (const mat of elf.materials) {
        mat.opacity = opacity;
        mat.depthWrite = opacity > .985;
        mat.emissiveIntensity = .12 + .73 * smoothstep(elapsed,.30,1.55);
      }
    }
    if (elapsed < .08 || !trail) return;
    const strength = smoothstep(elapsed,.08,.49) * (1 - smoothstep(elapsed,1.88,duration));
    const {position,style} = trail.geometry.attributes;
    const count = MOBILE ? 11 : motesPerElf;
    for (let i=0;i<count;i++) {
      const age = i * .061, past = Math.max(0,elapsed - age);
      const distance = past - .12 * (1 - Math.exp(-past / .12));
      const curl = i*2.39996 + elapsed*5 + index;
      const width = .18 + age * .52;
      position.setXYZ(used,origin.x+lateral(distance)+Math.sin(curl)*width,
        heightAt(origin.z+speedZ*distance)+.45+(i%4)*.19+Math.cos(curl)*width*.56+age*.60,
        origin.z+speedZ*distance+Math.cos(curl)*width*.48);
      const opacity = strength * (.72 - i * .030) * smoothstep(past,0,.20);
      style.setXYZ(used++,.27 + width * .74,opacity,i%3===0 ? .95 : .15 + (i%5)*.13);
    }
  }

  function endFrame() {
    if (!trail || !used) return;
    trail.material.uniforms.viewport.value = renderer.domElement.height;
    trail.geometry.setDrawRange(0,used);
    trail.geometry.attributes.position.needsUpdate = trail.geometry.attributes.style.needsUpdate = true;
    trail.visible = true;
  }

  return { preload,beginFrame,render,endFrame };
})();
