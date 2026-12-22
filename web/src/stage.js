// The frog sitting on its screen, lit from below by whatever is on it.
import * as THREE from 'three';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
const near = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export function stage(box, frog, screen) {
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(box.clientWidth > 900 ? 1.5 : 2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; box.append(r.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#1b2214'); scene.fog = new THREE.Fog('#1b2214', 110, 215);
  const big = document.createElement('canvas'); big.width = screen.width * 4; big.height = screen.height * 4; const bx = big.getContext('2d'); bx.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(big); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = r.capabilities.getMaxAnisotropy(); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const flat = (w, d, mat, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(60, y, 40); return m; };
  const glass = flat(120, 80, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: '#e6e6e2' }), 0); scene.add(glass);
  const shade = flat(240, 200, new THREE.ShadowMaterial({ opacity: 0.4 }), 0.03); shade.receiveShadow = true; scene.add(shade);
  const rimBox = new THREE.Mesh(new THREE.BoxGeometry(126, 3, 86), new THREE.MeshStandardMaterial({ color: '#11160c', roughness: 0.45, metalness: 0.2 })); rimBox.position.set(60, -1.56, 40); scene.add(rimBox);
  scene.add(flat(900, 900, new THREE.MeshStandardMaterial({ color: '#232c1a', roughness: 1 }), -3.1));
  scene.add(new THREE.HemisphereLight('#a9d8c4', '#f1f3ea', 1.6)); // the floor is a screen, so a lot of the light comes up
  const key = new THREE.DirectionalLight('#fff0dc', 2.6); key.castShadow = true; Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 130 }); key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0015; key.shadow.normalBias = 0.1; key.shadow.radius = 5; scene.add(key, key.target);
  const back = new THREE.DirectionalLight('#bff5dc', 1.6); scene.add(back, back.target);
  scene.add(frog.root);

  const cam = new THREE.PerspectiveCamera(30, 1.5, 1, 400), eye = new THREE.Vector3(60, 8, 40), want = new THREE.Vector3(), hit = new THREE.Vector3(); let turn = 0, drag = null, seen = true, dirty = true, yaw = 0, time = 0, kept = 0, blink = 0, nextBlink = 2;
  const fit = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; if (w > 900) cam.setViewOffset(w, h, w * 0.135, -h * 0.13, w, h); else cam.setViewOffset(w, h, 0, -h * 0.1, w, h); cam.updateProjectionMatrix(); }; // on a wide page its computer sits to the right, so the frog sits left
  new ResizeObserver(fit).observe(box); fit(); new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { rootMargin: '80px' }).observe(box);
  box.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, turn }; box.setPointerCapture?.(e.pointerId); });
  box.addEventListener('pointermove', (e) => { if (drag) turn = drag.turn - (e.clientX - drag.x) * 0.008; });
  for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, () => { drag = null; });

  return {
    jump() { kept = 0; },
    draw(world, dt, fresh) {
      if (fresh) dirty = true; if (!seen) return;
      if (dirty) { bx.drawImage(screen, 0, 0, big.width, big.height); tex.needsUpdate = true; dirty = false; }
      const f = world.frog; time += dt;
      if (!kept) { yaw = f.heading; eye.set(f.x, 8, f.y); }
      yaw += near(yaw, f.heading) * Math.min(1, dt * 18);
      frog.root.position.set(f.x, f.z, f.y); frog.root.rotation.y = -yaw;
      if (time > nextBlink) { nextBlink = time + 2 + Math.random() * 4; blink = 1; } blink = Math.max(0, blink - dt * 7);
      let at = null;
      if (f.hit && f.ext > 0) { // the tongue goes to where it is tapping, in the frog's own space
        const k = ease(f.ext), m = f.mouth(); hit.set(lerp(m.x, f.hit.x, k), 0.25, lerp(m.y, f.hit.y, k)); frog.root.updateMatrixWorld(true); at = frog.body.worldToLocal(hit.clone());
      }
      frog.pose({ crouch: f.crouch, tongue: at, breathe: (Math.sin(time * 5.2) + 1) / 2, blink: blink > 0.5 ? 1 : blink * 2 });
      /* the camera keeps the frog and what it is going for in view */
      want.set(clamp(f.aim ? lerp(f.x, f.aim.x, 0.35) : f.x, 14, 106), 6.5, clamp(f.aim ? lerp(f.y, f.aim.y, 0.3) : f.y, 6, 80)); eye.lerp(want, kept ? 1 - Math.exp(-dt * 2.2) : 1); kept += 1;
      const a = 0.32 + turn + Math.sin(time * 0.11) * 0.05, dist = cam.aspect < 1.3 ? 84 : 104; cam.position.set(eye.x + Math.sin(a) * dist * 0.86, 30, eye.z + Math.cos(a) * dist * 0.86); cam.lookAt(eye.x, 6, eye.z);
      key.position.set(eye.x - 22, 58, eye.z + 30); key.target.position.copy(eye); back.position.set(eye.x + 30, 30, eye.z - 46); back.target.position.copy(eye);
      r.render(scene, cam);
    },
  };
}
