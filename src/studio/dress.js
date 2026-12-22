// A18.1 standing pose. Solve the hand, skirt and ribbon contacts once at load.
import * as T from 'three';
const V = T.Vector3,
  { sin, cos, sqrt, PI } = Math,
  clamp = T.MathUtils.clamp;
function ramp(a, b, x) {
  let u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}
const N = 160,
  H = 33,
  L = N * H,
  TAU = 2 * PI;
const uniform = (x) => ({ value: x });
function dynamic(root, src) {
  const g = src.geometry.clone();
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  const mesh = new T.Mesh(g, src.material);
  mesh.name = src.name + '_drape';
  mesh.frustumCulled = false;
  src.visible = false;
  root.add(mesh);
  const out = g.getAttribute('position'),
    p = new V();
  out.setUsage(T.DynamicDrawUsage);
  return {
    mesh,
    out,
    src,
    skin() {
      // The VRM mesh uses attached bind mode. Read the posed vertices in avatar space.
      for (let i = 0; i < out.count; i++) {
        src.getVertexPosition(i, p);
        out.setXYZ(i, p.x, p.y, p.z);
      }
      out.needsUpdate = true;
    },
  };
}
// Furthest hit along a horizontal radial ray. The infinite-cylinder portion
// is restricted to the segment and unioned with the two rounded caps.
function hit(c, ox, y, oz, u, v) {
  const { a, b, n, r, len } = c;
  if (y > Math.max(a.y, b.y) + r || y < Math.min(a.y, b.y) - r) return 0;
  const x = a.x - ox,
    h = a.y - y,
    z = a.z - oz;
  const proj = x * u + z * v,
    k = u * n.x + v * n.z,
    f = x * n.x + h * n.y + z * n.z;
  const A = 1 - k * k,
    B = proj - k * f,
    C = x * x + z * z + h * h - f * f - r * r;
  const disc = B * B - A * C;
  if (disc >= 0 && A > 1e-7) {
    const t = (B + sqrt(disc)) / A;
    if (t * k - f >= 0 && t * k - f <= len) return t;
  }
  let reach = 0;
  for (const q of [a, b]) {
    const dx = q.x - ox,
      dz = q.z - oz,
      m = dx * u + dz * v;
    const d = r * r - (q.y - y) ** 2 - dx * dx - dz * dz + m * m;
    if (d > 0) reach = Math.max(reach, m + sqrt(d));
  }
  return reach;
}
export function fitDress(root, bones, skinning) {
  const group = (k) => skinning.find((s) => s.userData.group === k);
  const skirt = dynamic(root, group('Iris')),
    tails = dynamic(root, group('Tails'));
  const origin = new V(),
    joint = {},
    caps = [],
    calves = [],
    sleeves = [];
  const get = (k) => joint[k] ?? (joint[k] = new V());
  function refresh() {
    for (const key in joint) root.worldToLocal(bones[key].getWorldPosition(joint[key]));
    origin.copy(joint.hips);
    origin.z += 0.006;
    for (const [k, c] of calves) {
      root.worldToLocal(bones[k].localToWorld(c.a.set(0, -0.105, -0.038)));
      root.worldToLocal(bones[k].localToWorld(c.b.set(0, -0.236, -0.047)));
    }
    for (const [k, c] of sleeves) {
      c.a.lerpVectors(joint[k + 'UpperArm'], joint[k + 'LowerArm'], 0.27);
      c.b.lerpVectors(joint[k + 'UpperArm'], joint[k + 'LowerArm'], 0.49);
    }
    for (const c of caps) {
      c.n.subVectors(c.b, c.a);
      c.len = c.n.length();
      c.n.normalize();
    }
  }
  get('hips');
  get('spine');
  // Use the palm and fingertips as outside contacts. Yield locally rather
  // than moving either shoulder away from its anatomical position.
  const hands = ['left', 'right'].map((s) => [
    get(s + 'Hand'),
    get(s + 'MiddleProximal'),
    get(s + 'MiddleDistal'),
    get(s + 'IndexDistal'),
    get(s + 'LittleDistal'),
  ]);
  for (const s of ['left', 'right']) {
    for (const [a, b, r] of [
      ['UpperLeg', 'LowerLeg', 0.086],
      ['LowerLeg', 'Foot', 0.064],
      ['UpperArm', 'LowerArm', 0.065],
      ['LowerArm', 'Hand', 0.053],
    ]) {
      caps.push({ a: get(s + a), b: get(s + b), r, n: new V(), leg: a.endsWith('Leg') });
    }
    const calf = { a: new V(), b: new V(), n: new V(), r: 0.062, leg: true };
    const cuff = { a: new V(), b: new V(), n: new V(), r: 0.094, leg: false };
    calves.push([s + 'LowerLeg', calf]);
    sleeves.push([s, cuff]);
    caps.push(calf, cuff);
  }
  refresh();

  const legs = caps.filter((c) => c.leg),
    arms = caps.filter((c) => !c.leg);
  const rear = new Float32Array(13);
  const uniforms = {
    a17Hip: uniform(origin),
    a17Rear: uniform(rear),
    a17A: uniform(arms.map((c) => c.a)),
    a17B: uniform(arms.map((c) => c.b)),
    a17Radius: uniform(arms.map((c) => c.r)),
  };
  // Static strand coordinates survive armature animation and the duplicated angular seam.
  const uv = new T.BufferAttribute(new Float32Array(L * 3), 3);
  for (let i = 0; i < L; i++)
    uv.setXYZ(i, sin(((i % N) * TAU) / N), cos(((i % N) * TAU) / N), Math.floor(i / N) / 32);
  skirt.mesh.geometry.setAttribute('loom', uv);
  const dx = new Float32Array(L),
    dz = new Float32Array(L);
  let correction = new Float32Array(L),
    tmp = new Float32Array(L);
  const band = new Float32Array(26 * 80);
  const bandShift = new Float32Array(26 * 80);
  const sample = (h, x) =>
    clamp(Math.floor(h * 42), 0, 25) * 80 + clamp(Math.floor(x * 125 + 40), 0, 79);
  skirt.skin();
  tails.skin();
  const p = skirt.out.array;
  let contacts = 0;
  for (let i = 0; i < L; i++) {
    const k = 3 * i,
      x = p[k] - origin.x,
      y = p[k + 1],
      z = p[k + 2] - origin.z;
    const r = sqrt(x * x + z * z),
      u = (dx[i] = x / r),
      v = (dz[i] = z / r);
    if (i < 5 * N) continue;
    let goal = 0;
    for (const c of legs) goal = Math.max(goal, hit(c, origin.x, y, origin.z, u, v));
    // A smooth cloth indentation, bounded by the leg and the hip envelope.
    if (Math.abs(x) > 0.115 && y < origin.y + 0.075 && y > origin.y - 0.39) {
      let indent = 0;
      for (const hand of hands) {
        if (Math.abs(hand[0].y - y) > 0.28) continue;
        for (const b of hand) {
          const mx = b.x - origin.x,
            mz = b.z - origin.z;
          const projection = mx * u + mz * v,
            tangent = mx * v - mz * u;
          if (projection < 0.12) continue;
          const f = (y - b.y) ** 2 / 0.011 + (tangent * tangent) / 0.0064;
          if (f < 4) indent = Math.max(indent, Math.min(0.03, r - projection + 0.016) * Math.exp(-f));
        }
      }
      const pull =
        Math.min(indent, Math.max(0, r - Math.max(goal + 0.009, 0.176))) *
        ramp(0.115, 0.175, Math.abs(x));
      p[k] -= u * pull;
      p[k + 2] -= v * pull;
    }
    const d = Math.max(0, goal + 0.009 - r);
    if (d > 0) {
      correction[i] = d;
      contacts++;
    }
  }
  // Smooth a unilateral contact field, keeping the original vertical pleats.
  if (contacts)
    for (let pass = 0; pass < 15; pass++) {
      for (let i = N * 4; i < L; i++) {
        let l = i % N ? i - 1 : i + N - 1,
          r = (i + 1) % N ? i + 1 : i - N + 1;
        let a = correction[l],
          b = correction[r],
          c = correction[i - N],
          d = correction[i + N] ?? correction[i];
        tmp[i] = Math.max(correction[i], (a + b + c + d) * 0.25, (Math.max(a, b, c, d) - 0.0015) * 0.93);
      }
      let swap = correction;
      correction = tmp;
      tmp = swap;
      tmp.fill(0);
    }
  rear.fill(0);
  band.fill(0);
  for (let i = 0; i < L; i++) {
    const k = 3 * i,
      x = (p[k] += dx[i] * correction[i]) - origin.x,
      y = p[k + 1],
      z = (p[k + 2] += dz[i] * correction[i]) - origin.z;
    const h = origin.y + 0.131 - y;
    if (z > 0 && h < 0.58) {
      const b = sample(h, x);
      band[b] = Math.max(band[b], z);
    }
    if (z < 0 && h < 0.4) {
      const j = clamp(Math.round(h * 30), 0, 12);
      rear[j] = Math.max(rear[j], -z);
    }
  }
  skirt.mesh.geometry.computeVertexNormals();
  // Forward bow tails ride on the deformed front, not on the leg itself.
  // Close holes between successive rows, then interpolate so the ribbon
  // doesn't show steps along the quantized contact grid.
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 81; k < band.length - 81; k++) {
      const avg = 0.25 * (band[k - 1] + band[k + 1] + band[k - 80] + band[k + 80]);
      bandShift[k] =
        0.3 * band[k] +
        0.7 *
          Math.max(
            avg,
            Math.max(band[k - 1], band[k + 1]) - 0.003,
            Math.max(band[k - 80], band[k + 80]) - 0.012,
          );
    }
    band.set(bandShift);
  }
  const tp = tails.out.array;
  for (let i = 0; i < tp.length; i += 3) {
    const h = origin.y + 0.131 - tp[i + 1],
      f = ramp(-0.009, 0.15, h);
    if (f <= 0) continue;

    const a = clamp(h * 42, 1, 23.99),
      b = clamp((tp[i] - origin.x) * 125 + 39.5, 1, 77.99);
    const j = Math.floor(a),
      k = Math.floor(b),
      u = a - j,
      v = b - k,
      d = j * 80 + k;
    const bound =
      (1 - u) * ((1 - v) * band[d] + v * band[d + 1]) + u * ((1 - v) * band[d + 80] + v * band[d + 81]);
    tp[i + 2] = Math.max(tp[i + 2], origin.z + bound + 0.0085);
  }
  tails.mesh.geometry.computeVertexNormals();
  return { uniforms };
}
