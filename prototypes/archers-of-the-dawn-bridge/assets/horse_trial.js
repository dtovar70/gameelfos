const horseTrial = (() => {
  const controls = document.getElementById('horse-trial-controls');
  const button = id => document.getElementById('horse-trial-' + id);
  const finish = 45;
  const hurdleDistances = [10, 22, 34];
  const introLength = 2.65;
  const speed = 3.35;
  const mountScale = 2.45;
  let course, models, ride;

  function makeCourse() {
    const field = new THREE.Scene();
    field.background = new THREE.Color(0xaab09a);
    field.fog = new THREE.FogExp2(0xaab09a, 0.022);
    const view = new THREE.PerspectiveCamera(40, W / H, 0.1, 130);
    field.add(new THREE.HemisphereLight(0xfff5dc, 0x705e52, 2.15));
    const sun = new THREE.DirectionalLight(0xffdfab, 2.2);
    sun.position.set(7, 13, 2);
    field.add(sun);

    const courseWidth = 7.2, courseLength = 84, middle = -32;
    const paving = forestDeck.children[0].material.clone();
    paving.color.set(0xe1cbb0);
    paving.map = paving.map.clone();
    paving.map.repeat.set(courseWidth / BR_WIDTH, courseLength / BR_LEN);
    paving.map.needsUpdate = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(courseWidth, 0.8, courseLength), paving);
    deck.position.set(0, -0.4, middle);
    field.add(deck);
    const scenery = M(), hurdles = [];
    for (const side of [-1, 1]) {
      const x = side * (courseWidth / 2 - 0.1);
      add(scenery, G.box, '#87715b', 0, x, 0.16, middle, 0.45, 0.32, courseLength);
      add(scenery, G.box, '#5b4637', 0, x, 0.56, middle, 0.12, 0.14, courseLength);
      for (let z = 7; z > -73; z -= 3.6) {
        add(scenery, G.box, '#9d8163', 0, x, 0.44, z, 0.42, 0.9, 0.48);
        add(scenery, G.box, '#b29575', 0, x, 0.92, z, 0.50, 0.12, 0.55);
      }
      const ground = new THREE.Mesh(new THREE.BoxGeometry(48, 2, 115),
        new THREE.MeshStandardMaterial({ color: 0x666d42 }));
      ground.position.set(side * 27.6, -1.39, -34);
      field.add(ground);
    }
    const treePrefix = levelThreeSceneArt ? 'treeMobile' : 'tree';
    const treeKeys = [treePrefix + '0', treePrefix + '1'];
    const placements = Object.fromEntries(treeKeys.map(key => [key, []]));
    let decorationSeed = 9131;
    const random = () => {
      decorationSeed = (Math.imul(decorationSeed, 1664525) + 1013904223) >>> 0;
      return decorationSeed / 4294967296;
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < 31; i++) {
        const scale = 0.58 + random() * 0.64;
        placements[treeKeys[i % 2]].push([
          side * (4.6 + random() * 11), -0.39, 9 - i * 2.85 + random() * 2,
          random() * Math.PI * 2, scale, scale, scale,
        ]);
      }
    }
    addForestPropInstances(field, placements);

    const posts = new THREE.MeshStandardMaterial({ color: 0x78563d, roughness: 0.9 });
    const inlay = new THREE.MeshStandardMaterial({ color: 0xcb9b56, roughness: 0.75 });
    const makeBox = (parent, material, x, y, z, width, height, depth) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    for (const distance of hurdleDistances) {
      for (const x of [-2.95, 2.95]) {
        makeBox(field, posts, x, 0.26, -distance, 0.19, 0.52, 0.22);
        makeBox(field, inlay, x, 0.49, -distance, 0.23, 0.09, 0.25);
      }
      const rail = makeBox(field, posts, 0, 0.36, -distance, 5.9, 0.18, 0.16);
      for (let x = -2.68; x < 2.8; x += 0.67) {
        makeBox(rail, inlay, x, 0, 0, 0.18, 0.187, 0.168);
      }
      hurdles.push(rail);
    }
    for (const side of [-1, 1]) {
      const x = side * 2.85;
      add(scenery, G.box, '#796654', 0, x, 1.65, -finish, 0.42, 3.30, 0.52);
      add(scenery, G.box, '#ad936a', 0, x, 3.33, -finish, 0.53, 0.22, 0.62);
      add(scenery, G.box, '#3b5845', 0, x, 2.05, -finish + 0.27, 0.57, 1.45, 0.08);
      add(scenery, G.box, '#bda273', 0, x, 1.37, -finish + 0.30, 0.57, 0.08, 0.08);
    }
    add(scenery, G.box, '#b09366', 0, 0, 3.28, -finish, 5.8, 0.28, 0.45);
    add(scenery, G.box, '#b68b57', 0, 0, 0.007, -finish, 6.75, 0.012, 0.20);
    field.add(new THREE.Mesh(build(scenery), MAT));

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 3.9),
      new THREE.MeshBasicMaterial({ color: 0x20150e, map: glowTex, transparent: true, opacity: 0.60, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.027;
    field.add(shadow);
    return { field, view, hurdles, shadow };
  }

  function poseRider(root) {
    const bones = {};
    root.traverse(node => {
      if (node.isBone) bones[node.name.replace(/^mixamorig:?/, '')] = node;
      if (node.isSkinnedMesh) node.frustumCulled = false;
    });
    root.updateMatrixWorld(true);
    const height = new THREE.Box3().setFromObject(root, true).getSize(new THREE.Vector3()).y;
    const hip = bones.Hips.getWorldPosition(new THREE.Vector3());
    for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
      const thigh = bones[side + 'UpLeg'], shin = bones[side + 'Leg'], foot = bones[side + 'Foot'];
      aimBone(thigh, shin, sign * 0.72, -0.53, 0.58);
      aimBone(shin, foot, sign * 0.19, -0.94, -0.27);
      const arm = bones[side + 'Arm'], forearm = bones[side + 'ForeArm'], hand = bones[side + 'Hand'];
      aimBone(arm, forearm, sign * 0.22, -0.89, 0.40);
      aimBone(forearm, hand, -sign * 0.32, -0.10, 0.94);
    }
    const scale = 1.64 / height;
    const normal = new THREE.Group();
    normal.add(root);
    normal.scale.setScalar(scale);
    normal.rotation.y = Math.PI;
    normal.position.set(hip.x * scale, -hip.y * scale, hip.z * scale);
    return { normal, bones };
  }

  function fitTack(seat, riderPivot, bones) {
    const leather = new THREE.MeshStandardMaterial({ color: 0x58361f, metalness: 0.04, roughness: 0.86 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xbc9256, metalness: 0.38, roughness: 0.63 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x2e5843, roughness: 0.95, side: THREE.DoubleSide });
    const cushion = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), leather);
    cushion.scale.set(0.268, 0.072, 0.322);
    cushion.position.set(0, 0.031, 0);
    seat.add(cushion);
    const cantle = new THREE.Mesh(cushion.geometry, leather);
    cantle.scale.set(0.245, 0.095, 0.088);
    cantle.position.set(0, 0.065, 0.222);
    seat.add(cantle);
    const bow = new THREE.Mesh(mBow(), archerGearMaterials());
    bow.scale.setScalar(0.54);
    bow.position.set(0, 0.37, 0.18);
    bow.rotation.z = -0.68;
    riderPivot.add(bow);

    const reins = [], ring = new THREE.TorusGeometry(0.069, 0.013, 5, 12);
    const reinGeometry = new THREE.CylinderGeometry(0.012, 0.012, 1, 5);
    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
      const flap = new THREE.BufferGeometry();
      const coords = [[0.18, 0.01, -0.28], [0.18, 0.03, 0.31], [0.31, -0.16, -0.32],
        [0.34, -0.15, 0.32], [0.33, -0.29, -0.25], [0.37, -0.30, 0.24]];
      flap.setAttribute('position', new THREE.Float32BufferAttribute(coords.flatMap(([x, y, z]) => [sign * x, y, z]), 3));
      flap.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
      flap.computeVertexNormals();
      seat.add(new THREE.Mesh(flap, cloth));
      const edge = coords.slice(2).map(([x, y, z]) => new THREE.Vector3(sign * (x + 0.004), y, z));
      seat.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(edge[2], edge[3]), 1, 0.009, 5, false), trim));
      const stirrup = new THREE.Mesh(ring, trim);
      stirrup.rotation.y = Math.PI / 2;
      seat.add(stirrup);
      const strap = new THREE.Mesh(reinGeometry, leather), rein = new THREE.Mesh(reinGeometry, leather);
      seat.add(strap);
      reins.push({ hand: bones[side + 'Hand'], foot: bones[side + 'Foot'], rein, stirrup, strap,
        strapTop: new THREE.Vector3(sign * 0.28, -0.06, 0.08) });
    }
    return { reins, backBow: bow };
  }

  async function loadModels() {
    const loader = new THREE.GLTFLoader();
    const [horse, elf, elfMap] = await Promise.all([
      loader.loadAsync('assets/horse_trial.glb'),
      loader.parseAsync(glbBuffer(window.GLB.elfTripo), ''),
      sharedRigTexture(window.GLBTEX.elfTripo.bodymat),
    ]);
    if (!elfMap) throw new Error('Falta la textura de la arquera');
    elf.scene.traverse(node => {
      if (!node.isSkinnedMesh) return;
      node.material = new THREE.MeshStandardMaterial({ map: elfMap, roughness: 0.75, metalness: 0.08 });
    });
    const actor = new THREE.Group(), mount = new THREE.Group();
    mount.scale.setScalar(mountScale);
    mount.rotation.y = -Math.PI / 2;
    mount.add(horse.scene);
    actor.add(mount);
    const anchor = horse.scene.getObjectByName('Anclaje_de_silla');
    let head;
    horse.scene.traverse(node => {
      if (/Head_3$/.test(node.name)) head = node;
      if (node.isSkinnedMesh) node.frustumCulled = false;
    });
    if (!anchor || !head) throw new Error('Faltan el anclaje de la silla o el hueso de la cabeza');
    actor.updateMatrixWorld(true);
    const anchorRestInverse = anchor.getWorldQuaternion(new THREE.Quaternion()).invert();
    const bit = [-1, 1].map(side => head.worldToLocal(horse.scene.localToWorld(new THREE.Vector3(-0.46, 0.60, side * 0.048))));
    const seat = new THREE.Group(), riderPivot = new THREE.Group();
    actor.add(seat);
    riderPivot.position.set(0, 0.15, 0.03);
    seat.add(riderPivot);
    const rider = poseRider(elf.scene);
    riderPivot.add(rider.normal);
    const { reins, backBow } = fitTack(seat, riderPivot, rider.bones);
    const bow = new THREE.Mesh(mBow(), archerGearMaterials());
    bow.scale.setScalar(0.73);
    bow.visible = false;
    riderPivot.add(bow);
    actor.add(...reins.map(gear => gear.rein));
    const mixer = new THREE.AnimationMixer(horse.scene);
    const action = name => {
      const clip = THREE.AnimationClip.findByName(horse.animations, name);
      if (!clip) throw new Error('Falta la animación ' + name);
      const result = mixer.clipAction(clip).play();
      result.paused = true;
      return result;
    };
    const gallop = action('Galope'), jump = action('Salto');
    const arms = ['Left', 'Right'].map(side => ['Arm', 'ForeArm', 'Hand'].map(name => rider.bones[side + name]));
    const armsRest = arms.flat().map(bone => bone.quaternion.clone());
    return { actor, anchor, anchorRestInverse, riderPivot, reins, bit, head, mixer, gallop, jump, arms, armsRest, bow, backBow };
  }

  function getModels() {
    models ??= loadModels().catch(error => {
      models = null;
      throw error;
    });
    return models;
  }

  function sync() {
    const inTrial = scene === 'horseTrial';
    controls.hidden = !inTrial;
    if (!inTrial) return;
    const running = ride?.assets && !ride.done;
    button('pause').hidden = !running;
    button('pause').textContent = ride?.paused ? 'Continuar' : 'Pausa';
    button('steer').hidden = !running || ride.paused;
    button('jump').hidden = !running || ride.paused;
    button('retry').hidden = !ride?.done && !ride?.error;
  }

  function start() {
    if (scene === 'title') {
      stopMenuMusic(true);
      scene = 'horseTrial';
      titleActions.hidden = true;
    }
    const run = { assets: null, intro: 0, elapsed: 0, distance: 0, phase: 0, jumpTime: null,
      fromPhase: 0, lane: 0, x: 0, hurdle: 0, cleared: 0, outcomes: [], feedbackUntil: 0,
      paused: false, done: false, error: false };
    ride = run;
    hit.clear();
    down.clear();
    tap = null;
    sync();
    canvas.focus({ preventScroll: true });
    if (!renderer) {
      run.error = true;
      return;
    }
    course ??= makeCourse();
    for (const rail of course.hurdles) {
      rail.position.y = 0.36;
      rail.rotation.x = 0;
    }
    getModels().then(assets => {
      if (ride === run) {
        course.field.add(assets.actor);
        run.assets = assets;
      }
    }).catch(error => {
      console.warn('Prueba a caballo', error);
      if (ride === run) run.error = true;
    });
  }

  function leave() {
    ride = null;
    hit.clear();
    returnToTitle();
    sync();
  }

  function togglePause() {
    if (!ride?.assets || ride.done) return;
    ride.paused = !ride.paused;
    if (!ride.paused) canvas.focus({ preventScroll: true });
    sync();
  }

  function jump() {
    if (ride?.assets && !ride.paused && !ride.done && ride.intro >= introLength && ride.jumpTime === null) {
      ride.jumpTime = 0;
      ride.fromPhase = ride.phase;
    }
  }

  function steer(delta) {
    if (ride?.assets && !ride.paused && !ride.done) {
      ride.lane = THREE.MathUtils.clamp(ride.lane + delta, -1, 1);
    }
  }

  function update(dt) {
    if (!ride) return;
    if (pressed('Escape')) { leave(); return; }
    if (pressed('KeyP')) togglePause();
    if (!ride.assets || ride.paused || ride.done) return;
    if (pressed('ArrowLeft') || pressed('KeyA')) steer(-1);
    if (pressed('ArrowRight') || pressed('KeyD')) steer(1);
    if (pressed('Space') || pressed('ArrowUp')) jump();
    const run = ride, { gallop, jump: leap } = run.assets;
    run.intro += dt;
    if (run.intro < introLength) return;
    run.elapsed += dt;
    run.distance = Math.min(finish, run.distance + speed * dt);
    run.x += (run.lane * 1.50 - run.x) * (1 - Math.exp(-8 * dt));
    const duration = gallop.getClip().duration;
    const jumpDuration = leap.getClip().duration;
    run.phase = (run.phase + dt) % duration;
    if (run.jumpTime !== null) run.jumpTime += dt;

    if (run.distance >= hurdleDistances[run.hurdle]) {
      const progress = run.jumpTime === null ? -1 : run.jumpTime / jumpDuration;
      const cleared = progress >= 0.40 && progress <= 0.55;
      run.outcomes.push({ cleared, time: run.elapsed });
      run.cleared += Number(cleared);
      run.hurdle++;
      run.feedbackUntil = run.elapsed + 1.4;
    }
    if (run.jumpTime >= jumpDuration) {
      run.jumpTime = null;
      run.phase = duration * 0.36;
    }
    run.done = run.distance >= finish;
  }

  function render() {
    if (!course || !renderer) return;
    const run = ride, { field, view, shadow, hurdles } = course;
    const { x, distance, intro } = run;
    const { smoothstep, lerp, clamp } = THREE.MathUtils;
    const track = smoothstep(intro, 0.80, introLength);
    const angle = lerp(-2.08, 0.21, track);
    const radius = lerp(6.45, 7.05, track);
    view.position.set(x * 0.55 + Math.sin(angle) * radius, lerp(2.25, 3.40, track), -distance + Math.cos(angle) * radius);
    view.lookAt(x * 0.65, lerp(1.47, 1.70, track), -distance - 1.36 * track);
    const asset = run.assets;
    if (asset) {
      asset.riderPivot.visible = true;
      renderRider(run, asset);
    }
    shadow.visible = Boolean(asset);
    shadow.position.x = x;
    shadow.position.z = -distance;
    for (const [i, result] of run.outcomes.entries()) {
      if (result.cleared) continue;
      const fall = clamp((run.elapsed - result.time) * 3.2, 0, 1);
      hurdles[i].position.y = lerp(0.36, 0.085, fall);
      hurdles[i].rotation.x = fall * 1.47;
    }
    renderer.render(field, view);
  }

  const scratch = {};
  function renderRider(run, asset) {
    const { actor, anchor, anchorRestInverse, riderPivot, reins, bit, head, mixer, gallop, jump: leap } = asset;
    const { smoothstep } = THREE.MathUtils;
    const { x, distance, jumpTime, phase } = run;
    const seat = riderPivot.parent;
    const activeJump = jumpTime !== null;
    const jumpDuration = leap.getClip().duration;
    const progress = activeJump ? jumpTime / jumpDuration : 0;
    const blend = activeJump ? smoothstep(jumpTime, 0, 0.12) * (1 - smoothstep(jumpTime, jumpDuration - 0.14, jumpDuration)) : 0;
    if (!scratch.up) {
      scratch.up = new THREE.Vector3(0, 1, 0);
      scratch.a = new THREE.Vector3();
      scratch.b = new THREE.Vector3();
      scratch.axis = new THREE.Vector3();
      scratch.rotation = new THREE.Quaternion();
    }
    const { up, a, b, axis, rotation } = scratch;
    gallop.time = activeJump && jumpTime < 0.12 ? (run.fromPhase + jumpTime) % gallop.getClip().duration
      : activeJump ? gallop.getClip().duration * 0.36 : phase;
    gallop.setEffectiveWeight(smoothstep(run.elapsed, 0, 0.27) * (1 - blend));
    leap.time = jumpTime ?? 0;
    leap.setEffectiveWeight(blend);
    mixer.update(0);
    actor.position.set(x, 0, -distance);
    actor.rotation.set(0, run.yaw ?? (x - run.lane * 1.50) * 0.10, 0);
    actor.updateMatrixWorld(true);
    actor.worldToLocal(anchor.getWorldPosition(seat.position));
    seat.quaternion.copy(actor.getWorldQuaternion(rotation).invert()).multiply(anchor.getWorldQuaternion(rotation)).multiply(anchorRestInverse);
    riderPivot.rotation.x = -0.11 * Math.sin(Math.PI * progress) + 0.04 * Math.sin(phase * 2 * Math.PI / gallop.getClip().duration);
    seat.updateMatrixWorld(true);
    const { arms, armsRest, bow } = asset;
    const aim = run.aim ?? 0;
    bow.visible = aim > 0.02;
    asset.backBow.visible = !bow.visible;
    for (const [i, bone] of arms.flat().entries()) bone.quaternion.copy(armsRest[i]);
    if (bow.visible) {
      const yaw = actor.rotation.y;
      for (const [i, [arm, elbow, hand]] of arms.entries()) {
        const sign = i === 0 ? -1 : 1;
        a.set(sign * 0.33, -0.10, i === 0 ? -0.96 : -0.32);
        b.set(i === 0 ? -0.07 : -0.61, 0.08, i === 0 ? -1 : -0.30);
        for (const target of [a, b]) target.applyAxisAngle(up, yaw + (run.aimYaw ?? 0));
        aimBone(arm, elbow, a.x, a.y, a.z);
        aimBone(elbow, hand, b.x, b.y, b.z);
        arm.quaternion.slerp(armsRest[i * 3], 1 - aim);
        elbow.quaternion.slerp(armsRest[i * 3 + 1], 1 - aim);
      }
      riderPivot.worldToLocal(arms[0][2].getWorldPosition(bow.position));
      bow.rotation.set(run.aimPitch ?? 0, -Math.PI * 0.5 + (run.aimYaw ?? 0), -0.08);
    }

    function segment(mesh, start, end) {
      axis.subVectors(end, start);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.scale.y = axis.length();
      mesh.quaternion.setFromUnitVectors(up, axis.normalize());
    }
    for (const [i, gear] of reins.entries()) {
      gear.rein.visible = !bow.visible;
      actor.worldToLocal(gear.hand.getWorldPosition(a));
      actor.worldToLocal(head.localToWorld(b.copy(bit[i])));
      segment(gear.rein, a, b);
      seat.worldToLocal(gear.foot.getWorldPosition(gear.stirrup.position));
      gear.stirrup.position.y -= 0.07;
      segment(gear.strap, gear.strapTop, gear.stirrup.position);
    }
  }

  function draw() {
    if (!ride?.assets) {
      if (!course) clear('#2a1c3e');
      textO(ride?.error ? 'No se pudo cargar el caballo' : 'Preparando el caballo…', CX, H * 0.49, 25, '#ffedcd');
      return;
    }
    const run = ride, next = hurdleDistances[run.hurdle] - run.distance;
    textO('Prueba a caballo', CX, 118, 26, '#ffe4b0');
    textO(`${run.cleared} de ${hurdleDistances.length} obstáculos superados`, CX, 153, 17, '#fff0d3');
    const width = 186;
    ctx.fillStyle = '#201823d9';
    ctx.fillRect(CX - width / 2 - 2, 176, width + 4, 7);
    ctx.fillStyle = '#f6ce83';
    ctx.fillRect(CX - width / 2, 178, width * run.distance / finish, 3);
    if (run.done || run.paused) {
      ctx.fillStyle = '#1d1425bc';
      ctx.fillRect(55, 386, W - 110, 130);
      textO(run.done ? 'Prueba completada' : 'Prueba en pausa', CX, 437, 32, '#ffdda3');
      if (run.done) textO(`${run.cleared} de ${hurdleDistances.length} obstáculos superados`, CX, 476, 20, '#fff0d3');
    } else if (run.intro < introLength + 0.9) {
      textO('Usa «Saltar» para superar las barreras', CX, 772, 21, '#fff1ce');
    } else if (next >= 0 && next < 3.7 && run.jumpTime === null) {
      textO(next <= 3.0 && next >= 2.22 ? '¡Salta ahora!' : 'Barrera adelante', CX, 772, 23, '#ffdc8b');
    } else if (run.elapsed < run.feedbackUntil) {
      textO(run.outcomes.at(-1).cleared ? '¡Buen salto!' : 'Barrera derribada', CX, 772, 23, '#ffdc8b');
    }
  }

  document.getElementById('try-horse').addEventListener('click', start);
  button('exit').addEventListener('click', leave);
  button('pause').addEventListener('click', togglePause);
  button('retry').addEventListener('click', start);
  button('jump').addEventListener('click', jump);
  for (const key of button('steer').querySelectorAll('[data-horse-lane]')) {
    key.addEventListener('click', () => steer(Number(key.dataset.horseLane)));
  }
  return { draw, update, render, sync, getModels, renderRider,
    pause: () => { if (ride?.assets && !ride.done) ride.paused = true; } };
})();
