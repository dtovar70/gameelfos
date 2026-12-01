# PROTOTYPE - NOT FOR PRODUCTION
# Requires NumPy. Run with python3 to rebuild the embedded GLB from eagle_fly.glb.
from pathlib import Path
import base64, json, struct
import numpy as np

models = Path(__file__).resolve().parents[1] / 'assets' / 'models'
source = (models / 'eagle_fly.glb').read_bytes()
magic, version, _, json_size, _ = struct.unpack_from('<4s4I', source)
assert magic == b'glTF' and version == 2
doc = json.loads(source[20:20 + json_size])
data = bytearray(source[28 + json_size:])
accessors, views, nodes = (doc[key] for key in ('accessors', 'bufferViews', 'nodes'))
names = {node['name']: i for i, node in enumerate(nodes)}
skin = doc['skins'][0]
joints = skin['joints']
parents = {child: i for i, node in enumerate(nodes) for child in node.get('children', [])}

def accessor(index):
    a = accessors[index]
    v = views[a['bufferView']]
    dtype = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
    components = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    return np.ndarray((a['count'], components), dtype, data, v.get('byteOffset', 0) + a.get('byteOffset', 0))

inverse_binds = accessor(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
original = {i: np.linalg.inv(matrix.astype(float)) for i, matrix in zip(joints, inverse_binds)}
fitted = {i: m.copy() for i, m in original.items()}
for i, m in fitted.items():
    x, y, z = original[i][:3, 3]
    m[:3, 3] = (x * 0.31, (y - 0.50) * 0.4, z * 0.29)

# Landmarks measured against the supplied eagle mesh in its rest pose.
center = {
    'root': (0, 0, 0), 'hips': (0, -0.018, -0.048),
    'spine_0': (0, 0.01, -0.01), 'spine_1': (0, 0.045, 0.024),
    'spine_2': (0, 0.075, 0.072), 'spine_3': (0, 0.107, 0.10), 'head': (0, 0.142, 0.144),
    'mouth_upper': (0, 0.152, 0.189), 'mouth_upper_tip': (0, 0.130, 0.225),
    'mouth_lower': (0, 0.132, 0.184), 'mouth_lower_tip': (0, 0.121, 0.210),
    'tail_1': (0, -0.049, -0.084), 'tail_2': (0, -0.071, -0.127),
    'tail_3': (0, -0.094, -0.178), 'tail_tip': (0, -0.114, -0.226),
}
bilateral = {
    'wing_1': (0.064, 0.081, 0.057), 'wing_2': (0.147, 0.104, 0.093),
    'wing_3': (0.220, 0.124, 0.102), 'wing_4': (0.323, 0.128, 0.094),
    'wing_5': (0.407, 0.111, 0.104), 'wing_tip': (0.485, 0.102, 0.123),
    'UpperLeg': (0.043, -0.044, 0.012), 'LowerLeg': (0.060, -0.096, 0.030),
    'AnkleLeg': (0.060, -0.139, 0.045), 'Foot': (0.057, -0.170, 0.059),
    'Toes': (0.058, -0.186, 0.087), 'Toes_tip': (0.058, -0.188, 0.118),
}
for name, point in center.items():
    fitted[names[name]][:3, 3] = point
for side, sign in (('L', 1), ('R', -1)):
    for name, (x, y, z) in bilateral.items():
        fitted[names[f'{name}_{side}']][:3, 3] = (sign*x, y, z)

# Preserve the imported rig's local axes so the original rotation tracks still work.
for index, matrix in fitted.items():
    parent = fitted.get(parents[index], np.eye(4))
    nodes[index]['translation'] = (np.linalg.inv(parent) @ matrix)[:3, 3].tolist()
    inverse_binds[joints.index(index)] = np.linalg.inv(matrix)
hips = names['hips']

def hip_translation(clip):
    channel = next(c for c in clip['channels'] if c['target'] == {'node': hips, 'path': 'translation'})
    return clip['samplers'][channel['sampler']]['output']

# The game supplies flight altitude and travel. Keep only the clips' local bob.
flap = next(clip for clip in doc['animations'] if clip['name'] == 'Flap')
hip_start = accessor(hip_translation(flap))[0].astype(float)
for clip in doc['animations']:
    output_index = hip_translation(clip)
    output = accessor(output_index)
    bounds = accessors[output_index]
    output[:] = nodes[hips]['translation'] + (output - hip_start) * 0.4
    bounds['min'] = output.min(axis=0).tolist()
    bounds['max'] = output.max(axis=0).tolist()

def smoothstep(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t*t*(3-2*t)

prim = doc['meshes'][0]['primitives'][0]['attributes']
positions = accessor(prim['POSITION']).astype(float)
x, y, z = positions.T
ax = np.abs(x)
w = np.zeros((len(x), len(joints)))

# Body, head and tail remain articulated while each wing bends along its span.
body = ['hips', 'spine_1', 'spine_3', 'head', 'tail_1', 'tail_2', 'tail_3']
anchors = np.array([center[name] for name in body])
dist = ((positions[:, None] - anchors) / np.array([0.15, 0.068, 0.052])) ** 2
body_w = np.exp(-dist.sum(axis=2))
body_w /= body_w.sum(axis=1, keepdims=True)
wing_share = smoothstep(0.061, 0.138, ax) * smoothstep(-0.035, 0.042, y)
leg_share = smoothstep(0.068, 0.15, -y) * smoothstep(-0.13, -0.045, z)
for i, name in enumerate(body):
    w[:, joints.index(names[name])] = body_w[:, i] * (1 - wing_share) * (1 - leg_share)

def assign_chain(chain, knots, values, mask, share):
    for i, name in enumerate(chain):
        shape = np.zeros(len(chain))
        shape[i] = 1
        w[:, joints.index(names[name])] += np.interp(values, knots, shape)*mask*share

for side, sign in (('L', 1), ('R', -1)):
    mask = x * sign > 0
    assign_chain([f'wing_{n}_{side}' for n in range(1, 6)],
                 [0.085, 0.169, 0.26, 0.350, 0.432], ax, mask, wing_share)
    assign_chain([f'{n}_{side}' for n in ('UpperLeg','LowerLeg','AnkleLeg','Foot','Toes')],
                 [0.060, 0.101, 0.144, 0.172, 0.191], -y, mask, leg_share*(1-wing_share))

selected = np.argsort(-w, axis=1)[:, :4]
weights = np.take_along_axis(w, selected, axis=1)
weights /= weights.sum(axis=1, keepdims=True)
accessor(prim['JOINTS_0'])[:] = selected
accessor(prim['WEIGHTS_0'])[:] = weights
assert np.all(np.isfinite(weights))
wing_joints = [joints.index(names[f'wing_{i}_{side}']) for side in ('L', 'R') for i in range(1, 6)]
assert np.isin(selected[ax > 0.35, 0], wing_joints).all()
doc['asset']['generator'] += ' + Archers of the Dawn Bridge eagle rig fit'

metadata = json.dumps(doc, separators=(',', ':')).encode()
metadata += b' ' * ((-len(metadata)) % 4)
glb = struct.pack('<4s4I', b'glTF', 2, 28 + len(metadata) + len(data), len(metadata), 0x4e4f534a)
glb += metadata + struct.pack('<II', len(data), 0x004e4942) + data
encoded = base64.b64encode(glb).decode()
(models / 'eagle_fly.glb.js').write_text('// PROTOTYPE - NOT FOR PRODUCTION\n// Embedded eagle GLB with the Bird joints and weights fitted to its mesh.\nwindow.GLB = window.GLB || {};\nwindow.GLB.eagle = "' + encoded + '";\n')
