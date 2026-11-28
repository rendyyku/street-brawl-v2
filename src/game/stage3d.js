/**
 * Menu backdrop in WebGL: the roster stands in an arc on a glossy arena floor under volumetric
 * spotlights, embers rising, the night city behind. The loading bar drives it (fighters power on
 * one by one as assets arrive); the title screen keeps it as a living background.
 * Returns null when WebGL is unavailable, so callers fall back to the flat CSS backdrop.
 */
import {
  AdditiveBlending,
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SpotLight,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
} from '../vendor/three.js';
import { FIGHTER_ORDER, FIGHTERS } from '../characters.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** Soft round sprite used by glows, floor pools and embers. */
function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const BEAM_VERT = `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = `
uniform vec3 color; uniform float intensity;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  float edge = pow(abs(dot(vN, vV)), 2.0);   // bright core, soft sides
  float fall = pow(vUv.y, 1.4);              // fades away from the lamp
  gl_FragColor = vec4(color * intensity, edge * fall * 0.55 * intensity);
}`;

export function createStage3D(canvas) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, matchMedia('(hover: none)').matches ? 1.5 : 2));
  renderer.setClearColor(0x07060f);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Arena Street Brawl: tujuh petarung berdiri di bawah sorot lampu');

  const scene = new Scene();
  scene.fog = new FogExp2(0x0b0716, 0.028);
  const camera = new PerspectiveCamera(35, 16 / 9, 0.1, 200);
  const look = { x: 0, y: 2.6, z: 0 };
  const loader = new TextureLoader();
  const tex = (src) => {
    const t = loader.load(src);
    t.colorSpace = SRGBColorSpace;
    return t;
  };

  // Night city far behind the arena
  const city = new Mesh(new PlaneGeometry(96, 54), new MeshBasicMaterial({ map: tex('assets/ui/menu_bg.webp'), color: 0x6b6585, fog: false }));
  city.position.set(0, 13, -46);
  scene.add(city);

  // Glossy floor: transparent so the mirrored fighters show through like a reflection
  const floor = new Mesh(new PlaneGeometry(90, 60), new MeshStandardMaterial({ color: 0x150f28, roughness: 0.22, metalness: 0.65, transparent: true, opacity: 0.86 }));
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = 1;
  scene.add(floor);
  scene.add(new AmbientLight(0x6a5acd, 0.35));

  const glowTex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);

  // Spotlights: real lights for the floor + additive cones for the visible beams
  const lamps = [
    { color: 0x38bdf8, pos: [-11, 16, 4], aim: [-3, 0, -1] },
    { color: 0xf43f5e, pos: [11, 16, 4], aim: [3, 0, -1] },
    { color: 0xfacc15, pos: [0, 19, 2], aim: [0, 0, 0] },
  ].map((l, i) => {
    const light = new SpotLight(l.color, 0, 60, 0.38, 0.6, 1.2);
    light.position.set(...l.pos);
    light.target.position.set(...l.aim);
    scene.add(light, light.target);
    // Cone hanging from the lamp (narrow end at the origin) so it can be aimed with lookAt
    const cone = new CylinderGeometry(0.15, 3.4, 20, 32, 1, true);
    cone.translate(0, -10, 0);
    const beam = new Mesh(
      cone,
      new ShaderMaterial({ uniforms: { color: { value: new Color(l.color) }, intensity: { value: 0 } }, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
    );
    beam.position.set(...l.pos);
    beam.renderOrder = 5;
    scene.add(beam);
    const pool = new Mesh(new PlaneGeometry(9, 9), new MeshBasicMaterial({ map: glowTex, color: l.color, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(l.aim[0], 0.02, l.aim[2]);
    pool.renderOrder = 2;
    scene.add(pool);
    return { ...l, light, beam, pool, phase: i * 2.1 };
  });

  // The roster: an arc of splash-art cards with a rim glow and a floor reflection each
  const n = FIGHTER_ORDER.length;
  const mid = (n - 1) / 2;
  const fighters = FIGHTER_ORDER.map((id, i) => {
    const d = (i - mid) / mid; // -1 .. 1
    const h = 4.9 - Math.abs(d) * 0.9;
    const group = new Group();
    group.position.set(d * 8.6, 0, -Math.abs(d) * 3.2);
    group.rotation.y = -d * 0.28;
    const map = tex(`assets/fighters/${id}/splash.webp`);
    const geo = new PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const card = new Mesh(geo, new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04, opacity: 0, depthWrite: true }));
    card.renderOrder = 3;
    const mirror = new Mesh(geo, new MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false }));
    mirror.renderOrder = 0;
    const glow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: glowTex, color: FIGHTERS[id].theme.primary, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
    glow.renderOrder = 2;
    group.add(glow, mirror, card);
    if (d > 0) group.scale.x = -1; // right side faces the centre
    scene.add(group);
    // Size the card to the art's real aspect once it has loaded
    const fit = () => {
      const img = map.image;
      if (!img?.width) return requestAnimationFrame(fit);
      const w = h * (img.width / img.height);
      card.scale.set(w, h, 1);
      mirror.scale.set(w, -h, 1);
      glow.scale.set(w * 1.7, h * 1.25, 1);
      glow.position.set(0, h * 0.5, -0.05);
      fighter.loaded = true;
    };
    const fighter = { id, group, card, mirror, glow, at: -1, loaded: false, i };
    fit();
    return fighter;
  });

  // Embers rising through the light
  const COUNT = reduced ? 220 : matchMedia('(hover: none)').matches ? 520 : 900;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const vel = new Float32Array(COUNT);
  const palette = [new Color(0xf97316), new Color(0xfacc15), new Color(0xfb7185), new Color(0x7dd3fc)];
  const respawn = (k, anywhere) => {
    pos[k * 3] = (Math.random() - 0.5) * 34;
    pos[k * 3 + 1] = anywhere ? Math.random() * 16 : -0.5;
    pos[k * 3 + 2] = (Math.random() - 0.6) * 18;
    vel[k] = 0.012 + Math.random() * 0.03;
    const c = palette[(Math.random() * palette.length) | 0];
    col.set([c.r, c.g, c.b], k * 3);
  };
  for (let k = 0; k < COUNT; k++) respawn(k, true);
  const emberGeo = new BufferGeometry();
  emberGeo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  emberGeo.setAttribute('color', new Float32BufferAttribute(col, 3));
  const embers = new Points(emberGeo, new PointsMaterial({ size: 0.16, map: glowTex, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: AdditiveBlending }));
  embers.renderOrder = 6;
  scene.add(embers);

  // --- state driven by the UI ---------------------------------------------------------------
  let progress = 0;
  let power = 0; // 0..1 how lit the arena is
  let mode = 'boot'; // boot | ready | title
  let active = true;
  let raf = 0;
  const pointer = { x: 0, y: 0 };
  const cam = { x: 0, y: 1.5, z: 19.5 };
  const t0 = performance.now();
  let nextEntrance = 0; // fighters step in one at a time, never all at once

  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / innerWidth - 0.5;
    pointer.y = e.clientY / innerHeight - 0.5;
  });

  function resize() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow screens pull back so the whole roster stays in frame
    camera.fov = camera.aspect < 1.5 ? 44 : camera.aspect > 2 ? 38 : 35;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function frame(now) {
    raf = 0;
    if (!active) return;
    const t = (now - t0) / 1000;
    // Each fighter powers on once their art has arrived, at least 0.28 s after the previous one
    fighters.forEach((f, i) => {
      if (f.loaded && f.at < 0 && t >= nextEntrance) {
        f.at = t;
        nextEntrance = t + 0.28;
      }
      const k = f.at < 0 ? 0 : reduced ? 1 : ease((t - f.at) / 0.7);
      f.card.material.opacity = k;
      f.mirror.material.opacity = k * 0.2;
      f.glow.material.opacity = k * (0.32 + (f.at >= 0 && t - f.at < 0.5 ? (0.5 - (t - f.at)) * 1.6 : 0));
      f.group.position.y = (1 - k) * -1.4 + (reduced ? 0 : Math.sin(t * 1.4 + i) * 0.05);
    });
    const target = mode === 'boot' ? 0.25 + progress * 0.45 : 1;
    power += (target - power) * 0.04;
    for (const l of lamps) {
      const sway = reduced ? 0 : Math.sin(t * 0.35 + l.phase) * 1.6;
      l.light.target.position.x = l.aim[0] + sway;
      l.light.intensity = power * 900;
      l.beam.material.uniforms.intensity.value = power;
      // lookAt points +Z at the target; turning -90 deg about X brings the cone's -Y onto it
      l.beam.lookAt(l.light.target.position);
      l.beam.rotateX(-Math.PI / 2);
      l.pool.position.x = l.aim[0] + sway;
      l.pool.material.opacity = power * 0.55;
    }
    // Embers drift up and sideways, then start again at the floor
    for (let k = 0; k < COUNT; k++) {
      pos[k * 3 + 1] += vel[k];
      pos[k * 3] += Math.sin(t * 0.8 + k) * 0.004;
      if (pos[k * 3 + 1] > 16) respawn(k, false);
    }
    emberGeo.attributes.position.needsUpdate = true;
    // Camera: slow push-in while loading, settles for the title, leans toward the pointer
    // Title: higher and further back, so the roster frames the menu instead of hiding behind it
    const goal = mode === 'boot' ? { x: 0, y: 1.6, z: 19.5 - progress * 3.5 } : mode === 'ready' ? { x: 0, y: 1.9, z: 15 } : { x: 0, y: 3.4, z: 17.5 };
    const lean = reduced ? 0 : 1;
    cam.x += (goal.x + pointer.x * 1.6 * lean - cam.x) * 0.035;
    cam.y += (goal.y - pointer.y * 0.6 * lean - cam.y) * 0.035;
    cam.z += (goal.z - cam.z) * 0.03;
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(look.x, look.y, look.z);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => setActive(!document.hidden && active));

  function setActive(on) {
    active = on;
    canvas.style.visibility = on ? 'visible' : 'hidden';
    if (on && !raf) raf = requestAnimationFrame(frame);
  }
  setActive(true);

  return {
    setProgress: (k) => (progress = Math.max(progress, Math.min(1, k))),
    ready: () => (mode = 'ready'),
    toTitle: () => (mode = 'title'),
    setActive,
  };
}
