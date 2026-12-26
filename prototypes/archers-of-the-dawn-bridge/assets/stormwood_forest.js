function makeStormwoodForest() {
  const group = new THREE.Group();
  group.name = 'Bosque de la Tormenta';
  const edge = BR_WIDTH / 2;
  const plantMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96,
    emissive: 0x192c21, emissiveIntensity: .24 });
  const treeShapes = new Map();
  const foliageColors = ['#234337', '#30543b', '#3a6042', '#49754c', '#315a4a'];
  let seed = 183712;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

  function treeShape(variant, detailed) {
    const key = variant + ':' + detailed;
    if (treeShapes.has(key)) return treeShapes.get(key);
    const parts = M();
    const crown = new THREE.IcosahedronGeometry(1, detailed ? 1 : 0);
    const positions = crown.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const rough = 1 + .12 * Math.sin(x * 18.7 + y * 25.1 + z * 12.2 + variant);
      positions.setXYZ(i, x * rough, y * rough, z * rough);
    }
    crown.computeVertexNormals();
    const lean = variant === 1 ? -.58 : .47;
    dragonLink(parts, '#44392b', [0, 0, 0], [lean * .48, 4.25, -.25], .45, .28);
    dragonLink(parts, '#564433', [lean * .48, 4.15, -.25], [lean, 7.3, -.48], .29, .085);
    for (let b = 0; b < 5; b++) {
      const angle = b * 2.39996 + variant;
      const x = Math.cos(angle) * (2.25 + b % 2 * .46) + lean;
      const z = Math.sin(angle) * 2.75;
      const y = 5.5 + (b % 3) * .92;
      dragonLink(parts, '#503e2e', [lean * .48, y - 2.1, -.30], [x, y, z], .19, .045);
      const color = foliageColors[(b + variant) % foliageColors.length];
      add(parts, crown, color, 0, x, y, z, 1.72, 1.47, 1.69, 0, angle);
      if (detailed) {
        add(parts, crown, foliageColors[(b + 2) % foliageColors.length], 0,
          x * 1.18, y + .45, z * 1.04, .97, .86, 1.06, .16, angle);
        add(parts, crown, foliageColors[(b + 4) % foliageColors.length], 0,
          x * .75, y - .69, z * 1.24, 1.10, .85, .96, 0, angle + 1);
      }
    }
    add(parts, crown, foliageColors[variant], 0, lean, 7.4, -.53, 2.32, 1.53, 2.08);
    add(parts, crown, foliageColors[variant + 2], 0, lean * .3, 8.53, .04, 1.67, 1.37, 1.76);
    const geometry = build(parts);
    treeShapes.set(key, geometry);
    return geometry;
  }

  const zRows = [23, 21, 19, 17];
  const sample = new THREE.Object3D(), shade = new THREE.Color();
  for (let sector = 0; sector < Math.ceil(zRows[0] / 6); sector++) {
    const batches = new Map();
    for (const side of [-1, 1]) for (const [row, count] of zRows.entries()) {
      for (let i = sector * 6; i < Math.min(count, sector * 6 + 6); i++) {
        const variation = Math.floor(random() * 3);
        const detailed = LOW_RESOURCE ? row === 0 && sector === 0 : row < 2 && (!MOBILE || sector < 2);
        const geometry = treeShape(variation, detailed);
        const x = side * (edge + 3.8 + row * 6.1 + random() * 1.9);
        const y = -2.98 + Math.sin(i * .48 + row) * .48;
        const z = 11 - i * 6.7 - row * 2.15 + (random() - .5) * 3.4;
        const scale = .88 + random() * .39;
        const height = (.91 + random() * .29 + row * .095) * scale;
        if (!batches.has(geometry)) batches.set(geometry, []);
        batches.get(geometry).push({ x, y, z, scale, height, yaw: random() * 2 * Math.PI, tone: .77 + random() * .23 });
      }
    }
    for (const [geometry, placements] of batches) {
      const trees = new THREE.InstancedMesh(geometry, plantMaterial, placements.length);
      trees.name = 'Árboles frondosos';
      for (const [i, { x, y, z, scale, height, yaw, tone }] of placements.entries()) {
        sample.position.set(x, y, z);
        sample.rotation.y = yaw;
        sample.scale.set(scale, height, scale);
        sample.updateMatrix();
        trees.setMatrixAt(i, sample.matrix);
        trees.setColorAt(i, shade.setScalar(tone));
      }
      trees.receiveShadow = true;
      group.add(trees);
    }
  }

  const bank = M();
  for (const side of [-1, 1]) for (let i = 0; i < 13; i++) {
    const z = 11.5 - i * 12.2;
    const width = 12 + random() * 2.4;
    add(bank, G.sph, i % 2 ? '#3a453b' : '#303e38', 0, side * (edge + width + 1.6),
      -8.5 + (random() - .5) * .5, z, width, 6.1, 11.7, 0, (random() - .5) * .22);
  }
  const banks = new THREE.Mesh(build(bank), plantMaterial);
  banks.name = 'Riberas del bosque';
  banks.receiveShadow = true;
  group.add(banks);
  group.visible = false;
  world.add(group);
  return group;
}
