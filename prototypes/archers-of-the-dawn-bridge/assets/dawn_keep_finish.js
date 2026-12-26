function makeDawnKeepFinish(geometry, bridgeStone) {
  const keep = new THREE.Group();
  keep.name = 'Castillo del Alba';
  const limestone = bridgeStone?.clone() ?? new THREE.MeshStandardMaterial({ vertexColors: true });
  limestone.color.setRGB(1.22, 1.36, 1.53);
  limestone.roughness = .91;
  limestone.bumpScale = .077;
  limestone.emissive.setHex(0x8799b4);
  limestone.emissiveMap = limestone.map;
  limestone.emissiveIntensity = .13;
  const roof = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, color: 0xb4c2d5 });
  const bronze = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .57, metalness: .24,
    color: 0xffd696, emissive: 0x765122, emissiveIntensity: .16 });
  const masonry = new THREE.Mesh(geometry, [limestone, roof, bronze]);
  masonry.name = 'Mampostería y cubierta';
  masonry.receiveShadow = true;
  keep.add(masonry);

  const clothTexture = canvasTex(320, 768, (paint, w, h) => {
    const velvet = paint.createLinearGradient(0, 0, w, h);
    for (const [at, color] of [[0, '#a33c49'], [.42, '#883044'], [.73, '#76283c'], [1, '#4c1d30']])
      velvet.addColorStop(at, color);
    paint.fillStyle = velvet;
    paint.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      paint.fillStyle = x % 6 === 0 ? '#fbc5a217' : '#2b101619';
      paint.fillRect(x, 0, 1, h);
    }
    for (let y = 1; y < h; y += 3) {
      paint.fillStyle = y % 7 ? '#ffe7c80a' : '#240a101c';
      paint.fillRect(0, y, w, 1);
    }
    const gold = paint.createLinearGradient(20, 80, w-20, h);
    gold.addColorStop(0, '#f6dca2');
    gold.addColorStop(.48, '#d3a353');
    gold.addColorStop(1, '#e6c58a');
    paint.strokeStyle = paint.fillStyle = gold;
    paint.lineJoin = 'round';
    paint.lineWidth = 8;
    paint.strokeRect(13, 16, w - 26, h - 31);
    paint.lineWidth = 2;
    paint.strokeRect(25, 26, w - 50, h - 51);
    const x = w / 2, y = h * .40, radius = w * .29;
    paint.lineWidth = 5;
    paint.beginPath();
    paint.arc(x, y, radius, 0, Math.PI * 2);
    paint.stroke();
    paint.lineWidth = 3;
    paint.beginPath();
    paint.arc(x, y, radius - 11, 0, Math.PI * 2);
    paint.stroke();
    // Threaded sun and rays carry the Dawn motif at the size seen in play.
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a);
      paint.beginPath();
      paint.moveTo(x + ca * 73, y + sa * 73);
      paint.lineTo(x + ca * 40 - sa * 6, y + sa * 40 + ca * 6);
      paint.lineTo(x + ca * 40 + sa * 6, y + sa * 40 - ca * 6);
      paint.closePath();
      paint.fill();
    }
    paint.beginPath();
    paint.arc(x, y, 32, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = '#752b3f';
    paint.beginPath();
    paint.arc(x, y, 19, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = gold;
    for (const yy of [y-136, y+136, h-95]) {
      paint.beginPath();
      paint.moveTo(x, yy-13);
      paint.lineTo(x+10, yy);
      paint.lineTo(x, yy+13);
      paint.lineTo(x-10, yy);
      paint.closePath();
      paint.fill();
    }
  });
  if (renderer) clothTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const textile = new THREE.MeshStandardMaterial({ map: clothTexture, side: THREE.DoubleSide,
    roughness: .88, emissive: 0xffdeb7, emissiveMap: clothTexture, emissiveIntensity: .29 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x302d31, roughness: .62, metalness: .35 });
  const gilding = new THREE.MeshStandardMaterial({ color: 0xb08548, roughness: .5, metalness: .30,
    emissive: 0x61401c, emissiveIntensity: .24 });
  const rod = new THREE.CylinderGeometry(.071, .071, 3.45, 10);
  rod.rotateZ(Math.PI / 2);
  const finial = new THREE.SphereGeometry(.145, 10, 7);
  const fixture = new THREE.BoxGeometry(.16, .32, .64);
  const banners = [];
  for (const side of [-1, 1]) {
    const holder = new THREE.Group();
    holder.name = side < 0 ? 'Estandarte del Alba izquierdo' : 'Estandarte del Alba derecho';
    holder.position.set(side * 7.76, 15.01, .28);
    keep.add(holder);
    const cloth = new THREE.PlaneGeometry(2.85, 7.55, 16, 23);
    cloth.translate(0, -3.775, .69);
    const fabric = new THREE.Mesh(cloth, textile);
    fabric.name = 'Paño carmesí bordado';
    holder.add(fabric);
    const crossbar = new THREE.Mesh(rod, iron);
    crossbar.position.set(0, .04, .67);
    holder.add(crossbar);
    for (const end of [-1, 1]) {
      const cap = new THREE.Mesh(finial, gilding);
      cap.position.set(end * 1.74, .04, .67);
      holder.add(cap);
      const mount = new THREE.Mesh(fixture, iron);
      mount.position.set(end * 1.47, .04, .36);
      holder.add(mount);
    }
    banners.push({ cloth, side });
  }

  const litWindow = canvasTex(80, 160, (paint, w, h) => {
    paint.clearRect(0, 0, w, h);
    paint.beginPath();
    paint.moveTo(w * .16, h * .91);
    paint.lineTo(w * .16, h * .45);
    paint.quadraticCurveTo(w * .18, h * .23, w * .50, h * .07);
    paint.quadraticCurveTo(w * .82, h * .23, w * .84, h * .45);
    paint.lineTo(w * .84, h * .91);
    paint.closePath();
    paint.fillStyle = '#1a1d2a';
    paint.fill();
    paint.strokeStyle = '#988672';
    paint.lineWidth = 4.5;
    paint.stroke();
    paint.save();
    paint.clip();
    const light = paint.createRadialGradient(w*.5, h*.68, 1, w*.5, h*.65, h*.55);
    light.addColorStop(0, '#ffe4a2');
    light.addColorStop(.22, '#d39354');
    light.addColorStop(.56, '#674138');
    light.addColorStop(1, '#201e2b');
    paint.fillStyle = light;
    paint.fillRect(w*.29, h*.24, w*.42, h*.61);
    paint.fillStyle = '#3b2c2a';
    paint.fillRect(w*.47, h*.30, w*.055, h*.56);
    for (const y of [.49, .66, .81]) paint.fillRect(w*.29, h*y, w*.42, h*.025);
    paint.restore();
  });
  const windowGlass = new THREE.MeshBasicMaterial({ map: litWindow, alphaTest: .45, toneMapped: false, color: 0xdbc6b1 });
  const archWindow = new THREE.PlaneGeometry(1.22, 2.63);
  for (const side of [-1, 1]) {
    for (const [x, y, z] of [[2.05, 20.45, -7.08], [5.05, 12.35, .25]]) {
      const lancet = new THREE.Mesh(archWindow, windowGlass);
      lancet.name = 'Ventana ojival iluminada';
      lancet.position.set(side * x, y, z);
      keep.add(lancet);
    }
  }

  let lastFrame = -1;
  keep.userData.poseBanners = time => {
    const frame = Math.floor(time * 18);
    if (frame === lastFrame) return;
    lastFrame = frame;
    for (const { cloth, side } of banners) {
      const position = cloth.attributes.position, uv = cloth.attributes.uv;
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i), v = 1 - uv.getY(i);
        const folds = Math.sin(u * Math.PI * 5.4 + v * 1.6) * .105 * Math.sin(v * Math.PI * .83);
        const wind = Math.sin(time * 1.78 - v * 4.8 + u * 2.2 + side) * .19 * v * v;
        const tail = (1 - Math.abs(u * 2 - 1)) * .93 * v ** 9;
        position.setXYZ(i, (u - .5) * 2.85 + wind * .33, -7.55 * v + tail, .69 + folds + wind);
      }
      position.needsUpdate = true;
      cloth.computeVertexNormals();
    }
  };
  keep.userData.poseBanners(0);
  return keep;
}
