// PROTOTYPE - NOT FOR PRODUCTION
// Requires meshoptimizer 1.1.1. Run with Node to rebuild the offline render assets.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const packagePath = process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : 'meshoptimizer';
const { MeshoptSimplifier } = await import(packagePath);
await MeshoptSimplifier.ready;

const models = new URL('../assets/models/', import.meta.url);
const assets = [
  ['elfk', 'elf_archer_krea_rig.glb', 0.50, 0.012],
  ['orck', 'orc_grunt_krea_rig.glb', 0.30, 0.016],
  ['hyena', 'hyena_run.glb', 0.30, 0.016],
  ['cage', 'cage.glb', 0.24, 0.009],
  ['rune_red', 'rune_red.glb', 0.35, 0.01],
];
const mobileAssets = [
  ['elfk', 'elf_archer_krea_rig.glb', 0.23, 0.024],
  ['orck', 'orc_grunt_krea_rig.glb', 0.095, 0.033],
  ['hyena', 'hyena_run.glb', 0.10, 0.032],
  ['elephant', 'elefant_walk.glb', 0.22, 0.019],
  ['trollk', 'troll_krea_rig.glb', 0.28, 0.017],
  ['ogrek', 'ogre_krea_rig.glb', 0.27, 0.017],
];

function readModel(filename, buffer = readFileSync(new URL(filename, models))) {
  const jsonLength = buffer.readUInt32LE(12);
  const doc = JSON.parse(buffer.subarray(20, 20 + jsonLength));
  const { accessors, bufferViews } = doc;
  const binary = 28 + jsonLength;
  function view(index) {
    const v = bufferViews[index];
    const start = binary + (v.byteOffset || 0);
    return buffer.subarray(start, start + v.byteLength);
  }
  function values(index, components, type) {
    const a = accessors[index], v = bufferViews[a.bufferView];
    const start = binary + (v.byteOffset || 0) + (a.byteOffset || 0);
    const types = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
    const ArrayType = types[a.componentType];
    const stride = components * ArrayType.BYTES_PER_ELEMENT;
    if (v.byteStride && v.byteStride !== stride) throw Error('Unexpected interleaved data in ' + filename);
    const data = new ArrayType(buffer.buffer, buffer.byteOffset + start, a.count * components);
    return type.from(data);
  }
  return { doc, view, values };
}

function simplify(model, primitive, getTarget, maxError, flags, uvWeight = 0.35) {
  const { values } = model;
  const indices = values(primitive.indices, 1, Uint32Array);
  const vertices = values(primitive.attributes.POSITION, 3, Float32Array);
  const uv = values(primitive.attributes.TEXCOORD_0, 2, Float32Array);
  const [simplified] = MeshoptSimplifier.simplifyWithAttributes(
    indices, vertices, 3, uv, 2, [uvWeight, uvWeight], null, getTarget(indices.length), maxError, flags,
  );
  return { indices: simplified, originalCount: indices.length, vertices, uv };
}

function simplifyModel(filename, fraction, maxError, buffer, flags, uvWeight) {
  const model = readModel(filename, buffer);
  return model.doc.meshes.flatMap(({ primitives }) => primitives.map(primitive => {
    const target = count => Math.floor(count * fraction / 3) * 3;
    const { indices: simplified, originalCount } = simplify(model, primitive, target, maxError, flags, uvWeight);
    const narrow = Uint16Array.from(simplified);
    if (narrow.some((value, i) => value !== simplified[i])) throw Error('Index out of range in ' + filename);
    console.log(filename, originalCount / 3, '→', narrow.length / 3);
    return Buffer.from(narrow.buffer).toString('base64');
  }));
}

function packStaticModel(filename, key, triangles, maxError, flags, uvWeight) {
  const model = readModel(filename);
  const { meshes, materials, textures, images } = model.doc;
  const primitive = meshes[0].primitives[0];
  const { indices, vertices, uv, originalCount } = simplify(model, primitive, () => triangles * 3, maxError, flags, uvWeight);
  const [remap, count] = MeshoptSimplifier.compactMesh(indices);
  if (count > 65536) throw Error('Too many vertices to pack in ' + filename);

  function compact(values, components) {
    const data = new Float32Array(count * components);
    for (let old = 0; old < remap.length; old++) {
      const current = remap[old];
      if (current >= count) continue;
      for (let i = 0; i < components; i++) data[current * components + i] = values[old * components + i];
    }
    return data;
  }

  const parts = [], bufferViews = [], accessors = [];
  let byteLength = 0;
  function append(bytes, target) {
    const index = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target });
    const padding = (4 - bytes.length % 4) % 4;
    parts.push(bytes, Buffer.alloc(padding));
    byteLength += bytes.length + padding;
    return index;
  }
  function geometry(values, components, target) {
    const bufferView = append(Buffer.from(values.buffer), target);
    const index = accessors.length;
    accessors.push({ bufferView, componentType: values instanceof Float32Array ? 5126 : 5123,
      count: values.length / components, type: components === 1 ? 'SCALAR' : 'VEC' + components });
    return index;
  }
  const compactPositions = compact(vertices, 3);
  const position = geometry(compactPositions, 3, 34962);
  const bounds = accessors[position];
  bounds.min = [Infinity, Infinity, Infinity];
  bounds.max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < compactPositions.length; i++) {
    const axis = i % 3;
    bounds.min[axis] = Math.min(bounds.min[axis], compactPositions[i]);
    bounds.max[axis] = Math.max(bounds.max[axis], compactPositions[i]);
  }
  const attributes = { POSITION: position, TEXCOORD_0: geometry(compact(uv, 2), 2, 34962) };
  if (primitive.attributes.NORMAL !== undefined) {
    const normals = model.values(primitive.attributes.NORMAL, 3, Float32Array);
    attributes.NORMAL = geometry(compact(normals, 3), 3, 34962);
  }
  const index = geometry(Uint16Array.from(indices), 1, 34963);

  const material = materials[primitive.material].pbrMetallicRoughness;
  const texture = textures[material.baseColorTexture.index];
  const webp = texture.extensions?.EXT_texture_webp;
  const image = images[webp?.source ?? texture.source];
  const embeddedImage = { bufferView: append(model.view(image.bufferView)), mimeType: image.mimeType };
  const doc = {
    asset: { version: '2.0', generator: 'Archers of the Dawn Bridge static model packer' },
    scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes, indices: index, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [webp ? { extensions: { EXT_texture_webp: { source: 0 } } } : { source: 0 }],
    images: [embeddedImage], bufferViews, accessors, buffers: [{ byteLength }],
  };
  if (webp) doc.extensionsUsed = doc.extensionsRequired = ['EXT_texture_webp'];
  const metadata = Buffer.from(JSON.stringify(doc));
  const json = Buffer.concat([metadata, Buffer.alloc((4 - metadata.length % 4) % 4, 0x20)]);
  const header = Buffer.alloc(20), binaryHeader = Buffer.alloc(8);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + byteLength, 8);
  header.writeUInt32LE(json.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  binaryHeader.writeUInt32LE(byteLength, 0);
  binaryHeader.writeUInt32LE(0x004e4942, 4);
  const packed = Buffer.concat([header, json, binaryHeader, ...parts]);
  console.log(filename, originalCount / 3, '→', indices.length / 3, 'triangles;', packed.length, 'bytes');
  writeFileSync(new URL(key + '.glb.js', models),
    '// PROTOTYPE - NOT FOR PRODUCTION\n// Compact GLB generated by tools/simplify_models.mjs.\n' +
    'window.GLB = window.GLB || {};\nwindow.GLB.' + key + ' = "' + packed.toString('base64') + '";\n');
  return packed;
}

const packed = Object.fromEntries(assets.map(([key, filename, fraction, error]) =>
  [key, simplifyModel(filename, fraction, error)]));
writeFileSync(fileURLToPath(new URL('render_indices.js', models)),
  '// PROTOTYPE - NOT FOR PRODUCTION\n// Texture-aware triangle indices generated by tools/simplify_models.mjs.\n' +
  'window.MODEL_INDICES = ' + JSON.stringify(packed, null, 2) + ';\n');
packStaticModel('rune_blue.glb', 'rune_blue', 3400, 0.012);
const packedArrow = packStaticModel('arrow .glb', 'arrow', 450, 0.012, ['Permissive'], 0.8);
packStaticModel('orc_axe.glb', 'orc_axe', 650, 0.012);
packStaticModel('rescue_cart.glb', 'rescue_cart', 3200, 0.012);
packStaticModel('supply_chest.glb', 'supply_chest', 4400, 0.013);
packStaticModel('siege_goblin.glb', 'siege_goblin', 5200, 0.012);
packStaticModel('siege_catapult.glb', 'siege_catapult', 5700, 0.012);
packStaticModel('catapult_boulder.glb', 'catapult_boulder', 1100, 0.020);
packStaticModel('obsidian_golem.glb', 'obsidian_golem', 6800, 0.012);
const mobilePacked = Object.fromEntries(mobileAssets.map(([key, filename, fraction, error]) =>
  [key, simplifyModel(filename, fraction, error)]));
mobilePacked.arrow = simplifyModel('packed arrow', 0.29, 0.025, packedArrow, ['Permissive'], 0.30);
const forestOrcSource = readFileSync(new URL('orc_forest.glb.js', models), 'utf8');
const forestOrcData = forestOrcSource.match(/window\.GLB\.orc_forest\s*=\s*["']([A-Za-z0-9+/=]+)["']/)?.[1];
if (!forestOrcData) throw Error('Missing packed forest orc');
mobilePacked.orc_forest = simplifyModel('packed forest orc', 0.30, 0.041, Buffer.from(forestOrcData, 'base64'), ['Permissive'], 0.30);
writeFileSync(new URL('mobile_indices.js', models),
  '// Texture-aware triangle indices for adaptive mobile quality. Generated by tools/simplify_models.mjs.\n' +
  'window.MOBILE_MODEL_INDICES = ' + JSON.stringify(mobilePacked, null, 2) + ';\n');
