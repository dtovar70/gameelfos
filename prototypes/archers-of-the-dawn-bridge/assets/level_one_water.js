function waterlineHull(points) {
  points.sort((a, b) => a.x - b.x || a.z - b.z);
  const turn = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  function half(ordered) {
    const edge = [];
    for (const p of ordered) {
      while (edge.length > 1 && turn(edge.at(-2), edge.at(-1), p) <= 0) edge.pop();
      edge.push(p);
    }
    return edge.slice(0, -1);
  }
  return [...half(points), ...half(points.reverse())];
}

function bakeLevelOneWaterline(cliffs, waterY, bridgeHalf, farZ) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const paint = canvas.getContext('2d');
  const bounds = new THREE.Vector4(-101, -193, 202, 219);
  const sx = canvas.width / bounds.z, sz = canvas.height / bounds.w;
  paint.fillStyle = '#000';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.setTransform(sx, 0, 0, sz, -bounds.x * sx, -bounds.y * sz);
  paint.lineJoin = 'round';

  const land = new Path2D();
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const rock of cliffs.children) {
    rock.updateMatrix();
    const { position } = rock.geometry.attributes;
    const outline = [];
    for (let i = 0; i < position.count; i += 3) {
      for (let j = 0; j < 3; j++) corners[j].fromBufferAttribute(position, i + j).applyMatrix4(rock.matrix);
      for (let j = 0; j < 3; j++) {
        const a = corners[j], b = corners[(j + 1) % 3];
        if ((a.y < waterY) === (b.y < waterY)) continue;
        outline.push(a.clone().lerp(b, (waterY - a.y) / (b.y - a.y)));
      }
    }
    const hull = waterlineHull(outline);
    if (hull.length < 3) continue;
    land.moveTo(hull[0].x, hull[0].z);
    for (const point of hull.slice(1)) land.lineTo(point.x, point.z);
    land.closePath();
  }
  for (let z = 0; z > farZ; z -= 18) land.rect(0.5 - bridgeHalf, z - 1.30, 2 * bridgeHalf - 1, 2.60);
  // The brighter bands give the shader soft contact and a narrower line for breaking foam.
  for (const [width, gray] of [[6.5, 19], [4.9, 45], [3.5, 76], [2.4, 116], [1.45, 173], [0.62, 237]]) {
    paint.lineWidth = width;
    paint.strokeStyle = `rgb(${gray},${gray},${gray})`;
    paint.stroke(land);
  }
  paint.fillStyle = '#fff';
  paint.fill(land);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  return { texture, bounds };
}

function makeLevelOneWater(cliffs, waterY, bridgeHalf, nearZ, farZ) {
  const shore = bakeLevelOneWaterline(cliffs, waterY, bridgeHalf, farZ);
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]);
  Object.assign(uniforms, {
    clock: { value: 0 },
    weather: { value: 0 },
    flash: { value: 0 },
    shoreline: { value: shore.texture },
    shoreBounds: { value: shore.bounds },
    bridge: { value: new THREE.Vector3(bridgeHalf, nearZ, farZ) },
  });
  return new THREE.ShaderMaterial({
    uniforms, fog: true, lights: true, toneMapped: false,
    vertexShader: `
      #include <common>
      #include <shadowmap_pars_vertex>
      #include <fog_pars_vertex>
      varying vec3 waterPoint;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vec3 transformedNormal = normalize(normalMatrix * normal);
        waterPoint = worldPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <shadowmap_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <packing>
      #include <shadowmap_pars_fragment>
      uniform bool receiveShadow;
      #include <shadowmask_pars_fragment>
      #include <fog_pars_fragment>
      uniform float clock, weather, flash;
      uniform sampler2D shoreline;
      uniform vec4 shoreBounds;
      uniform vec3 bridge;
      varying vec3 waterPoint;
      void main() {
        vec2 p = waterPoint.xz;
        vec2 mainWave = vec2(.52, -.29), crossWave = vec2(-.71, -.57), ripples = vec2(.94, -1.81);
        float bend = sin(dot(p, vec2(.19, .26)) - clock*.43);
        float a = dot(p, mainWave) - clock*1.12 + bend*.58;
        float b = dot(p, crossWave) - clock*1.40 + bend*.39;
        float c = dot(p, ripples) - clock*2.06 + cos(a)*1.18;
        // Fade unresolved capillary waves before they flicker in the distance.
        float detail = 1.0 - smoothstep(.13, .71, max(length(dFdx(p)), length(dFdy(p))));
        vec2 slope = (.24*cos(a)*mainWave + .13*cos(b)*crossWave +
          .049*cos(c)*ripples*detail) * (1.0 + .28*weather);
        vec3 view = normalize(cameraPosition - waterPoint);
        vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 reflected = reflect(-view, n);
        float crest = .54*sin(a) + .33*sin(b) + .13*sin(c)*detail;
        float reflectivity = .085 + .61*pow(1.0 - max(0.0, dot(n, view)), 3.0);
        float glint = pow(max(0.0, dot(reflected, normalize(vec3(-.37, .48, -.79)))), 38.0);
        float shadow = .53 + .47*getShadowMask();

        vec2 shoreUV = (p - shoreBounds.xy) / shoreBounds.zw;
        float inCoast = step(0.0, min(shoreUV.x, shoreUV.y)) * step(max(shoreUV.x, shoreUV.y), 1.0);
        float bank = texture2D(shoreline, shoreUV).r * inCoast;
        float wash = smoothstep(.16, .80, bank + .20*crest);
        float lace = sin(c + .82*sin(b));
        float breakLine = .73 + .12*crest;
        float foamLine = (1.0 - smoothstep(.032, .18, abs(bank - breakLine))) *
          smoothstep(-.36, .72, .52*lace + .34*sin(b) + .14*bend);
        float waveTips = (1.0 - smoothstep(.027, .13, abs(sin(a + .21*lace) - .88))) *
          smoothstep(.27, .81, .68*sin(b) + .32*bend);
        float whitecaps = detail * max(.63*smoothstep(.76, .98, crest), waveTips*smoothstep(.17, .82, lace));
        float alongBridge = smoothstep(bridge.z - 3.0, bridge.z + 8.0, p.y) *
          (1.0 - smoothstep(bridge.y - 9.0, bridge.y + 2.0, p.y));
        float sideDistance = abs(p.x) - bridge.x;
        float lamp = (1.0 - smoothstep(.2, 5.7, abs(sideDistance - 1.6))) * alongBridge *
          pow(max(0.0, cos((p.y - 4.0 + bend + .80*sin(b))*.5712)), 9.0);

        vec3 deep = mix(vec3(.011, .064, .083), vec3(.012, .038, .059), weather);
        vec3 shallows = mix(vec3(.030, .125, .134), vec3(.024, .070, .090), weather);
        vec3 sky = mix(vec3(.22, .163, .174), vec3(.106, .147, .20), weather);
        vec3 warm = mix(vec3(1.0, .64, .34), vec3(.45, .59, .75), weather);
        vec3 foam = mix(vec3(.44, .67, .61), vec3(.37, .51, .57), weather);
        vec3 color = mix(deep, shallows, .25 + .25*crest + .20*bank);
        color *= shadow * (1.0 - .23*bank);
        color = mix(color, sky * (.68 + .32*shadow), reflectivity);
        color += warm * (glint*.26*shadow + lamp*(.021 + .034*max(crest, 0.0)));
        color += foam * (.07*wash + .30*foamLine + .21*whitecaps) * (.56 + .44*shadow);
        if (weather > .01) {
          vec2 drops = p*.68;
          float jitter = fract(sin(dot(floor(drops), vec2(71.3, 43.1)))*7235.21);
          vec2 offset = fract(drops) - vec2(.33 + .34*jitter, .35 + .30*fract(jitter*5.17));
          float age = fract(clock*1.27 + jitter);
          float ring = 1.0 - smoothstep(.013, .039, abs(length(offset) - (.043 + age*.23)));
          color += foam * (.14*detail*weather*ring*(1.0 - age));
        }
        color += flash*vec3(.059, .086, .121) * (.53 + .47*shadow);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
