const horseMount = (() => {
  const mountScale = 2.45;
  const riderHeight = 1.64;
  let models;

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
    const scale = riderHeight / height;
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
    const bow = new THREE.Mesh(backBow.geometry.clone(), backBow.material);
    bow.name = 'Arco de la arquera a caballo';
    bow.matrixAutoUpdate = false;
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
    const gallop = action('Galope'), jump = action('Salto'), kneel = action('Caída de rodillas');
    return { actor, anchor, anchorRestInverse, riderPivot, riderRoot: elf.scene, riderBones: rider.bones, riderHeight,
      reins, bit, head, mixer, gallop, jump, kneel, bow, backBow };
  }

  function getModels() {
    models ??= loadModels().catch(error => {
      models = null;
      throw error;
    });
    return models;
  }

  const scratch = {};
  function renderRider(run, asset) {
    const { actor, anchor, anchorRestInverse, riderPivot, reins, bit, head, mixer, gallop, jump: leap, kneel } = asset;
    const { smoothstep } = THREE.MathUtils;
    const { x, distance, jumpTime, phase } = run;
    const seat = riderPivot.parent;
    const activeJump = jumpTime !== null;
    const jumpDuration = run.jumpEnd ?? leap.getClip().duration;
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
    const collapse=run.collapse ?? 0;
    const kneelWeight=smoothstep(collapse,0,.38);
    gallop.setEffectiveWeight(smoothstep(run.elapsed, 0, 0.27) * (1 - blend) * (1 - kneelWeight));
    leap.time = jumpTime ?? 0;
    leap.setEffectiveWeight(blend * (1 - kneelWeight));
    kneel.time = Math.min(collapse,kneel.getClip().duration-1e-5);
    kneel.setEffectiveWeight(kneelWeight);
    mixer.update(0);
    actor.position.set(x, run.floor ?? 0, -distance);
    actor.rotation.set(run.pitch ?? 0, run.yaw ?? (x - run.lane * 1.50) * 0.10, 0, 'YXZ');
    actor.updateMatrixWorld(true);
    actor.worldToLocal(anchor.getWorldPosition(seat.position));
    seat.quaternion.copy(actor.getWorldQuaternion(rotation).invert()).multiply(anchor.getWorldQuaternion(rotation)).multiply(anchorRestInverse);
    riderPivot.rotation.x = -0.11 * Math.sin(Math.PI * progress) + 0.04 * Math.sin(phase * 2 * Math.PI / gallop.getClip().duration);
    seat.updateMatrixWorld(true);
    function segment(mesh, start, end) {
      axis.subVectors(end, start);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.scale.y = axis.length();
      mesh.quaternion.setFromUnitVectors(up, axis.normalize());
    }
    for (const [i, gear] of reins.entries()) {
      actor.worldToLocal(gear.hand.getWorldPosition(a));
      actor.worldToLocal(head.localToWorld(b.copy(bit[i])));
      segment(gear.rein, a, b);
      seat.worldToLocal(gear.foot.getWorldPosition(gear.stirrup.position));
      gear.stirrup.position.y -= 0.07;
      segment(gear.strap, gear.strapTop, gear.stirrup.position);
    }
  }

  return { getModels, renderRider };
})();
