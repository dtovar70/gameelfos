const celestialSky = (() => {
  const blends = new WeakMap();
  let solarDisc;

  function texture(paint) {
    return canvasTex(360, 760, paint);
  }

  function blend(from, to, amount) {
    if (amount <= 0) return from;
    if (amount >= 1) return to;
    let pairs = blends.get(from);
    if (!pairs) {
      pairs = new WeakMap();
      blends.set(from, pairs);
    }
    let entry = pairs.get(to);
    if (!entry) {
      entry = { sky: texture(() => {}), amount: -1 };
      pairs.set(to, entry);
    }
    if (entry.amount !== amount) {
      const { image } = entry.sky, paint = image.getContext('2d');
      paint.globalAlpha = 1;
      paint.drawImage(from.image, 0, 0, image.width, image.height);
      paint.globalAlpha = amount;
      paint.drawImage(to.image, 0, 0, image.width, image.height);
      paint.globalAlpha = 1;
      entry.sky.needsUpdate = true;
      entry.amount = amount;
    }
    return entry.sky;
  }

  function paintMoon(paint, w, h, east = .78, height = .205) {
    const x=w*east,y=h*height,r=w*.043;
    const halo=paint.createRadialGradient(x,y,0,x,y,r*6.8);
    halo.addColorStop(0,'#d9e8ffbd');
    halo.addColorStop(.19,'#abc9ef53');
    halo.addColorStop(.53,'#799bcc20');
    halo.addColorStop(1,'#5278b000');
    paint.fillStyle=halo;
    paint.fillRect(0,0,w,h);
    paint.save();
    paint.beginPath();paint.arc(x,y,r,0,Math.PI*2);paint.clip();
    const face=paint.createRadialGradient(x-r*.27,y-r*.31,0,x,y,r*1.12);
    face.addColorStop(0,'#f2f3f2');
    face.addColorStop(.66,'#cad8e7');
    face.addColorStop(1,'#9aaac4');
    paint.fillStyle=face;paint.fillRect(x-r,y-r,r*2,r*2);
    for(const [dx,dy,size,alpha] of [[-.31,.24,.36,.28],[.25,.43,.25,.27],[.24,-.32,.20,.24],
      [-.05,.02,.30,.20],[-.48,-.35,.17,.35],[.62,.09,.19,.31],[-.51,.58,.16,.30],[.17,-.65,.11,.32]]) {
      const cx=x+r*dx,cy=y+r*dy,cr=r*size;
      const crater=paint.createRadialGradient(cx,cy,0,cx,cy,cr);
      crater.addColorStop(0,'#526887');crater.addColorStop(1,'#52688700');
      paint.globalAlpha=alpha;paint.fillStyle=crater;paint.fillRect(cx-cr,cy-cr,cr*2,cr*2);
    }
    paint.restore();
  }

  function paintSolarDisc(paint, x, y, radius) {
    const edge = radius * 5.2;
    const halo = paint.createRadialGradient(x, y, 0, x, y, edge);
    halo.addColorStop(0, '#fffbdc');
    halo.addColorStop(.16, '#fff0bc');
    halo.addColorStop(.20, '#ffd38ac9');
    halo.addColorStop(.36, '#ffbd6c59');
    halo.addColorStop(.65, '#ffa56822');
    halo.addColorStop(1, '#ffa56800');
    paint.fillStyle = halo;
    paint.fillRect(x-edge, y-edge, edge*2, edge*2);
    const face = paint.createRadialGradient(x, y-radius*.32, 0, x, y, radius*1.08);
    face.addColorStop(0, '#ffffef');
    face.addColorStop(.74, '#fff2c6');
    face.addColorStop(1, '#ffd697');
    paint.fillStyle = face;
    paint.beginPath();
    paint.arc(x, y, radius, 0, Math.PI*2);
    paint.fill();
  }

  function paintDaySun(paint, w, h) {
    paintSolarDisc(paint, w*.127, h*.121, w*.039);
  }

  function sunDisc() {
    solarDisc ??= canvasTex(192, 192, (paint,w,h)=>paintSolarDisc(paint,w/2,h/2,w*.096));
    return solarDisc;
  }

  return { texture, blend, paintMoon, paintDaySun, sunDisc };
})();
