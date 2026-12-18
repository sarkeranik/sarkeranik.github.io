// The project's architecture in 3D (project-detail.html #architecture): each tier of arch.tiers is a plate,
// each node a block on it, each edge a curve with a pulse running along it. Drag turns it, pointing at a
// block shows what it does. One WebGL context; it draws only while on screen. Reduced motion: no sway and
// no pulses, drawn again only when dragged. The same content is in the HTML list under the stage.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let ctx = null;

function setup(root) {
  const canvas = root.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb6bdc8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(6, 12, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
  controls.minPolarAngle = 0.6; controls.maxPolarAngle = 1.45;

  const c = {
    root, renderer, scene, camera, sun, controls, group: null, nodes: [], edges: [], pulses: [], labels: [],
    raycaster: new THREE.Raycaster(), pointer: new THREE.Vector2(9, 9), hover: null, visible: false,
    paused: false, dragging: false, t0: performance.now(), needs: true,
    tip: root.querySelector('.cs-stage__tip'), layer: root.querySelector('.cs-stage__labels'),
    pause: root.querySelector('.cs-stage__pause'),
  };
  controls.addEventListener('start', () => { c.dragging = true; });
  controls.addEventListener('end', () => { c.dragging = false; });
  controls.addEventListener('change', () => { c.needs = true; });

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    c.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    c.px = e.clientX - r.left; c.py = e.clientY - r.top; c.needs = true;
  });
  canvas.addEventListener('pointerleave', () => { c.pointer.set(9, 9); c.needs = true; });

  c.pause.addEventListener('click', () => {
    c.paused = !c.paused;
    c.pause.setAttribute('aria-label', c.paused ? 'Play the animation' : 'Pause the animation'); c.pause.title = c.pause.getAttribute('aria-label');
    c.pause.innerHTML = c.paused
      ? '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 3l8 5-8 5z" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 3v10M11 3v10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  });

  new ResizeObserver(() => resize(c)).observe(root);
  new IntersectionObserver(([e]) => { c.visible = e.isIntersecting; }, { rootMargin: '200px' }).observe(root);
  requestAnimationFrame(function loop(now) { frame(c, now); requestAnimationFrame(loop); });
  return c;
}

function resize(c) {
  const w = c.root.clientWidth, h = c.root.clientHeight;
  if (!w || !h) return;
  c.renderer.setSize(w, h, false);
  c.camera.aspect = w / h; c.camera.updateProjectionMatrix();
  fit(c); c.needs = true;
}

function fit(c) {
  if (!c.bounds) return;
  const { size, center } = c.bounds;
  const r = size.length() * 0.5;
  const v = THREE.MathUtils.degToRad(c.camera.fov) / 2;
  const hfov = Math.atan(Math.tan(v) * c.camera.aspect);
  const d = (r / Math.sin(Math.min(v, hfov))) * 0.8;
  const dir = new THREE.Vector3(0.45, 0.42, 1).normalize();
  c.camera.position.copy(center).addScaledVector(dir, d);
  c.controls.target.copy(center); c.controls.update();
}

function clear(c) {
  if (c.group) {
    c.group.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    c.scene.remove(c.group);
  }
  c.layer.replaceChildren(); c.nodes = []; c.edges = []; c.pulses = []; c.labels = [];
}

function build(c, arch) {
  clear(c);
  const accent = new THREE.Color(css('--p-accent') || '#1f2de6');
  const tiers = arch?.tiers || [];
  const group = new THREE.Group(); c.group = group; c.scene.add(group);
  const step = 1.25, gapY = 1.25, plateD = 2.0;
  const maxN = Math.max(1, ...tiers.map((t) => t.nodes.length));
  const plateW = maxN * step + 0.7;
  const plateMat = [new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.55 }), new THREE.MeshStandardMaterial({ color: 0xdfe3e9, roughness: 0.6 })];
  const nodeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const nodeDark = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.4 });
  const plateGeo = new RoundedBoxGeometry(plateW, 0.07, plateD, 4, 0.035);
  const nodeGeo = new RoundedBoxGeometry(0.92, 0.34, 0.92, 4, 0.09);
  const byId = {};

  tiers.forEach((t, i) => {
    const y = (tiers.length - 1 - i) * gapY;
    const plate = new THREE.Mesh(plateGeo, plateMat[i % 2]);
    plate.position.set(0, y, 0); plate.receiveShadow = true; plate.castShadow = true; group.add(plate);
    const tl = document.createElement('span'); tl.className = 'cs-stage__tier'; tl.textContent = t.group; c.layer.append(tl);
    c.labels.push({ el: tl, pos: new THREE.Vector3(-plateW / 2, y + 0.06, plateD / 2) });
    t.nodes.forEach((n, j) => {
      const x = (j - (t.nodes.length - 1) / 2) * step;
      const m = new THREE.Mesh(nodeGeo, (i + j) % 3 === 2 ? nodeDark.clone() : nodeMat.clone());
      m.position.set(x, y + 0.205, 0); m.castShadow = true; m.receiveShadow = true;
      m.userData = { node: n, base: m.material.color.clone() }; group.add(m); c.nodes.push(m); byId[n.id] = m;
      const nl = document.createElement('span'); nl.className = 'cs-stage__node'; nl.textContent = n.label; c.layer.append(nl);
      c.labels.push({ el: nl, pos: new THREE.Vector3(x, y + 0.42, 0.46) });
    });
  });

  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: 0.5 });
  const pulseMat = new THREE.MeshBasicMaterial({ color: accent });
  const pulseGeo = new THREE.SphereGeometry(0.055, 16, 12);
  (arch?.edges || []).forEach(([a, b], k) => {
    const A = byId[a], B = byId[b];
    if (!A || !B) return;
    const pa = A.position.clone().add(new THREE.Vector3(0, -0.05, 0.47));
    const pb = B.position.clone().add(new THREE.Vector3(0, 0.05, 0.47));
    const bow = 0.55 + Math.abs(pa.y - pb.y) * 0.25;
    const curve = new THREE.CubicBezierCurve3(pa, pa.clone().add(new THREE.Vector3(0, 0, bow)), pb.clone().add(new THREE.Vector3(0, 0, bow)), pb);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.014, 6, false), edgeMat.clone());
    tube.userData = { a: A, b: B }; group.add(tube); c.edges.push(tube);
    const pulse = new THREE.Mesh(pulseGeo, pulseMat); pulse.userData = { curve, phase: (k * 0.37) % 1 };
    group.add(pulse); c.pulses.push(pulse);
  });

  const box = new THREE.Box3().setFromObject(group);
  c.bounds = { size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()) };
  c.sun.target.position.copy(c.bounds.center);
  const s = Math.max(c.bounds.size.x, c.bounds.size.z) * 0.8;
  Object.assign(c.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 60 });
  c.sun.shadow.camera.updateProjectionMatrix();
  c.accent = accent;
  fit(c); c.needs = true;
}

function frame(c, now) {
  if (!c.visible || !c.group) return;
  const still = reduce.matches;
  const moving = !still && !c.paused;
  if (!moving && !c.needs && !c.dragging) return;
  const t = (now - c.t0) / 1000;
  if (moving && !c.dragging) c.group.rotation.y = Math.sin(t * 0.22) * 0.32;
  c.controls.update();

  c.pulses.forEach((p) => {
    p.visible = !still;
    if (moving) p.position.copy(p.userData.curve.getPoint((t * 0.32 + p.userData.phase) % 1));
    else if (!still) p.position.copy(p.userData.curve.getPoint(p.userData.phase));
  });

  c.raycaster.setFromCamera(c.pointer, c.camera);
  const hit = c.raycaster.intersectObjects(c.nodes, false)[0]?.object || null;
  if (hit !== c.hover) {
    c.hover = hit;
    c.nodes.forEach((m) => { m.material.color.copy(m === hit ? c.accent : m.userData.base); });
    c.edges.forEach((e) => { const on = hit && (e.userData.a === hit || e.userData.b === hit); e.material.color.set(on ? c.accent : 0x9aa3b0); });
    if (hit) {
      const n = hit.userData.node;
      c.tip.innerHTML = '';
      const b = document.createElement('b'); b.textContent = n.label;
      const s = document.createElement('span'); s.textContent = n.sub || '';
      const p = document.createElement('p'); p.textContent = n.desc || '';
      c.tip.append(b, s, p); c.tip.hidden = false;
    } else c.tip.hidden = true;
  }
  if (c.hover && c.px != null) {
    const w = c.root.clientWidth;
    c.tip.style.transform = `translate(${Math.min(c.px + 16, w - 300)}px, ${c.py + 16}px)`;
  }

  const w = c.root.clientWidth, h = c.root.clientHeight, v = new THREE.Vector3();
  c.labels.forEach((l) => {
    v.copy(l.pos); c.group.localToWorld(v); v.project(c.camera);
    l.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
  });

  c.renderer.render(c.scene, c.camera);
  c.needs = false;
  if (!c.shown) { c.shown = true; c.root.classList.add('is-live'); if (!still) setTimeout(() => { c.pause.hidden = false; }, 600); }
}

export function show(root, arch) {
  if (!root) return;
  try {
    ctx = ctx || setup(root);
    build(ctx, arch);
    resize(ctx);
  } catch (e) {
    root.classList.add('is-still');
  }
}
