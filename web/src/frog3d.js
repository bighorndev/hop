// A tree frog built in code. Centimetres; x forward, y up, z to its right.
import * as THREE from 'three';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const SKIN = new THREE.Color('#62b83a'), BACK = new THREE.Color('#3f8f27'), SIDE = new THREE.Color('#9ccc3e'), BELLY = new THREE.Color('#f1ead0'), SPOT = new THREE.Color('#2c6b1d'), LIP = new THREE.Color('#e8e2b8');

/** The body from the back end to the snout: [x, middle y, half height, half width]. */
const BODY = [[-6.3, 2.6, 0.05, 0.05], [-6, 2.65, 1.3, 1.8], [-4.8, 3, 2.4, 3.1], [-2.4, 3.55, 3.0, 3.8], [0.4, 3.9, 3.0, 3.95], [2.7, 4.15, 2.55, 3.7], [4.5, 4.2, 1.95, 3.05], [5.8, 4.05, 1.2, 2.0], [6.45, 3.9, 0.5, 0.9], [6.62, 3.85, 0.05, 0.05]];
const curve = (k) => new THREE.CatmullRomCurve3(BODY.map((b, i) => V(b[k], i, 0)), false, 'centripetal');
const CX = curve(0), CY = curve(1), CH = curve(2), CW = curve(3);
const sp = (v, p) => Math.sign(v) * Math.abs(v) ** p; // a little squarer than an ellipse

function bodyGeometry() {
  const N = 72, M = 56, pos = [], col = [], ix = [], spots = Array.from({ length: 16 }, () => ({ x: -4.5 + rnd() * 9, a: (rnd() - 0.5) * 2.4, r: 0.35 + rnd() * 0.5 }));
  for (let i = 0; i <= N; i += 1) {
    const t = i / N, x = CX.getPoint(t).x, c = CY.getPoint(t).x, h = Math.max(0.04, CH.getPoint(t).x), w = Math.max(0.04, CW.getPoint(t).x);
    for (let j = 0; j < M; j += 1) {
      const a = (j / M) * Math.PI * 2 - Math.PI, ca = Math.cos(a), sa = Math.sin(a), y = c + sp(ca, 0.8) * h * (ca < 0 ? 0.9 : 1), z = sp(sa, 0.82) * w;
      pos.push(x, y, z);
      const k = SKIN.clone().lerp(BACK, clamp(ca, 0, 1) ** 2 * 0.55).lerp(SIDE, clamp(1 - Math.abs(ca) * 1.6, 0, 1) * 0.5).lerp(BELLY, clamp((-ca - 0.3) * 2.2, 0, 1));
      for (const s of spots) { const d = Math.hypot((x - s.x) / 1.3, (a - s.a) * 2.3); if (ca > -0.1 && d < s.r) k.lerp(SPOT, 0.55 * (1 - d / s.r)); }
      if (x > 2.4 && Math.abs(Math.abs(a) - 1.72) < 0.07) k.copy(LIP).multiplyScalar(0.55); // the line of the mouth
      col.push(k.r, k.g, k.b);
    }
    if (i) for (let j = 0; j < M; j += 1) { const a = (i - 1) * M + j, b = (i - 1) * M + ((j + 1) % M), d = i * M + j, e = i * M + ((j + 1) % M); ix.push(a, d, b, b, d, e); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** A leg or a toe: a tube along points with a radius that changes along it. Its shape can be set again every frame. */
function limb(mat, n = 28, around = 12) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((n + 1) * around * 3), ix = [];
  for (let i = 0; i < n; i += 1) for (let j = 0; j < around; j += 1) { const a = i * around + j, b = i * around + ((j + 1) % around), c = a + around, d = b + around; ix.push(a, c, b, b, c, d); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix);
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.frustumCulled = false;
  const ends = [new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat), new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat)]; ends.forEach((e) => { e.castShadow = true; });
  const up = V(0, 1, 0), tmp = V(0, 0, 0), side = V(0, 0, 0), norm = V(0, 0, 0);
  return {
    group: new THREE.Group().add(mesh, ...ends),
    set(points, radii, pad = 1) {
      const c = new THREE.CatmullRomCurve3(points, false, 'centripetal');
      for (let i = 0; i <= n; i += 1) {
        const t = i / n, p = c.getPoint(t), d = c.getTangent(t), f = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f)), r = lerp(radii[k], radii[k + 1], f - k);
        side.crossVectors(d, Math.abs(d.y) > 0.95 ? tmp.set(1, 0, 0) : up).normalize(); norm.crossVectors(side, d).normalize();
        for (let j = 0; j < around; j += 1) { const a = (j / around) * Math.PI * 2, o = (i * around + j) * 3; pos[o] = p.x + (Math.cos(a) * norm.x + Math.sin(a) * side.x) * r; pos[o + 1] = p.y + (Math.cos(a) * norm.y + Math.sin(a) * side.y) * r; pos[o + 2] = p.z + (Math.cos(a) * norm.z + Math.sin(a) * side.z) * r; }
      }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals();
      ends[0].position.copy(points[0]); ends[0].scale.setScalar(radii[0]); ends[1].position.copy(points.at(-1)); ends[1].scale.setScalar(radii.at(-1) * pad);
    },
  };
}

export function makeFrog() {
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.32, sheen: 0.3, sheenColor: new THREE.Color('#d9ff9a') });
  const leg = new THREE.MeshPhysicalMaterial({ color: '#5aad35', roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35 });
  const pad = new THREE.MeshPhysicalMaterial({ color: '#b9d77a', roughness: 0.5, clearcoat: 0.4 });
  const root = new THREE.Group(), lift = new THREE.Group(), body = new THREE.Group(); root.add(lift); lift.add(body);
  const trunk = new THREE.Mesh(bodyGeometry(), skin); trunk.castShadow = true; body.add(trunk);

  /* eyes: gold, with a black slot, under a green lid */
  const iris = new THREE.MeshPhysicalMaterial({ color: '#e0a92c', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#3a2400', emissiveIntensity: 0.25 });
  const black = new THREE.MeshPhysicalMaterial({ color: '#070707', roughness: 0.05, clearcoat: 1 });
  const eyes = [1, -1].map((s) => {
    const g = new THREE.Group(); g.position.set(3.35, 6.05, 2.05 * s);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.32, 32, 24), iris); ball.castShadow = true;
    const slot = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), black); slot.scale.set(0.42, 0.32, 0.2); slot.position.set(0.55, 0.15, 1.08 * s); slot.lookAt(V(2.4, 0.4, 3.4 * s));
    const lid = new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), skin); lid.rotation.z = -0.25; lid.castShadow = true;
    g.add(ball, slot, lid); body.add(g); return { g, lid };
  });

  /* legs, each set from a pose every frame */
  const legs = [1, -1].map((s) => ({ s, thigh: limb(leg), shin: limb(leg), foot: limb(leg, 16, 10), arm: limb(leg, 20, 10), toes: Array.from({ length: 9 }, () => limb(pad, 8, 8)) }));
  for (const l of legs) { lift.add(l.thigh.group, l.shin.group, l.foot.group); body.add(l.arm.group); l.toes.forEach((t, i) => (i < 5 ? lift : body).add(t.group)); }

  /* the tongue */
  const pink = new THREE.MeshPhysicalMaterial({ color: '#e8707a', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const tongue = limb(pink, 18, 10); tongue.group.visible = false; body.add(tongue.group);
  const MOUTH = V(6.1, 3.62, 0);

  const P = (x, y, z) => V(x, y, z);
  /**
   * crouch: 1 gathered to jump, 0 sitting, -1 stretched in the air. tongue: a point in the frog's own space, or null.
   * breathe: 0..1 for the throat. blink: 0..1.
   */
  function pose({ crouch = 0, air = 0, tongue: at = null, breathe = 0, blink = 0 } = {}) {
    const s = clamp(-crouch, 0, 1), c = clamp(crouch, 0, 1);
    lift.position.y = -0.7 * c; body.rotation.z = 0.12 * s - 0.08 * c; body.position.y = 0;
    trunk.scale.set(1, 1 + breathe * 0.025, 1 + breathe * 0.015);
    for (const { s: k, thigh, shin, foot, arm, toes } of legs) {
      const hip = P(-3.3, 2.7 - 0.2 * c, 2.7 * k), knee = P(lerp(0.4, -7.6, s), lerp(1.7, 2.3, s) - 0.3 * c, lerp(4.5, 3.6, s) * k), ankle = P(lerp(-4.7, -11.4, s), lerp(0.85, 1.7, s), lerp(4.3, 3.2, s) * k), heel = P(lerp(-0.2, -15, s), lerp(0.3, 1.4, s), lerp(5.3, 3, s) * k);
      thigh.set([hip, P(lerp(-1.6, -5.4, s), lerp(2.6, 2.7, s), lerp(4.3, 3.4, s) * k), knee], [1.55, 1.3, 0.75]);
      shin.set([knee, P(lerp(-2.2, -9.4, s), lerp(1.25, 2, s), lerp(4.9, 3.4, s) * k), ankle], [0.72, 0.6, 0.42]);
      foot.set([ankle, heel], [0.4, 0.3]);
      for (let i = 0; i < 5; i += 1) { const fan = (i - 2) * 0.32, dir = V(Math.cos(fan) * lerp(1, -1, s), 0, Math.sin(fan) * k * 0.8).normalize(), len = [1.2, 1.7, 2.2, 1.9, 1.3][i]; const end = heel.clone().addScaledVector(dir, len); end.y = Math.max(0.18, heel.y - 0.05 * len); toes[i].set([heel, end], [0.16, 0.14], 1.75); }
      const sh = P(2.6, 2.7, 2.4 * k), el = P(lerp(3.3, 5.6, s), lerp(1.5, 2.3, s), lerp(3.35, 2.9, s) * k), wr = P(lerp(3.85, 7.4, s), lerp(0.3, 1.9, s) + 0.7 * c, lerp(3.2, 2.7, s) * k);
      arm.set([sh, el, wr], [0.62, 0.42, 0.32]);
      for (let i = 0; i < 4; i += 1) { const fan = (i - 1.5) * 0.45 + 0.35 * k, end = V(wr.x + Math.cos(fan) * 1.1, Math.max(0.16, wr.y - 0.25), wr.z + Math.sin(fan) * 1.1 * k); toes[5 + i].set([wr, end], [0.14, 0.12], 1.7); }
    }
    for (const e of eyes) { e.lid.rotation.z = lerp(-0.25, 1.25, blink); }
    if (at) {
      const d = at.clone().sub(MOUTH), len = d.length(), mid = MOUTH.clone().addScaledVector(d, 0.5); mid.y += Math.min(1.2, len * 0.05);
      tongue.set([MOUTH, mid, at], [0.42, 0.34, 0.48], 1.6); tongue.group.visible = len > 0.4;
    } else tongue.group.visible = false;
  }
  pose({});
  return { root, body, pose, mouth: MOUTH };
}
