// index.html. Motion layer over a page that already reads in full without it:
// a 3D map of the stack in the hero, pinned chapters whose beats play as you scroll, a horizontal
// career timeline, the skills lines and the counters. Desktop with motion allowed only; phones and
// reduced motion keep the finished, stacked page (css/home.css).
// Three.js is loaded by the hero only when it is built (see start, below), so nothing else waits for it
let THREE, RoundedBoxGeometry;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 1024px)').matches;
const MOTION = wide && !reduce && window.gsap && window.ScrollTrigger;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- live links, from the dossier (sync.py writes #live-map) ---------- */
let live = {};
try { live = JSON.parse($('#live-map')?.textContent || '{}'); } catch { live = {}; }
$$('[data-live]').forEach((a) => { const u = live[a.dataset.live]; if (u) { a.href = u; a.hidden = false; a.rel = 'noopener'; } });

/* ---------- hero: the stack as a 3D map, every block named, requests running through it ---------- */
async function hero() {
  const canvas = $('#stack3d'), labels = $('#stack-labels');
  if (!canvas) return;
  try { [THREE, { RoundedBoxGeometry }] = await Promise.all([import('three'), import('three/addons/geometries/RoundedBoxGeometry.js')]); }
  catch { return; }   // no 3D: the page reads in full without it
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, wide ? 2 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c0cb, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-6, 14, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 8;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10 }); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.ShadowMaterial({ opacity: .1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const world = new THREE.Group(); scene.add(world);

  const COLS = [
    { name: 'Frontend', x: -8.4, nodes: [['Angular', 'v9 to 17 · NgRx'], ['React', 'TypeScript · Ørsted']] },
    { name: 'Gateway', x: -4.2, nodes: [['API gateway', 'OAuth2 / OIDC · JWT']] },
    { name: '.NET 8 services', x: 0, nodes: [['ASP.NET Core API', 'Clean Architecture'], ['CQRS · MediatR', 'DDD domain'], ['SignalR hub', 'real-time']] },
    { name: 'Messaging', x: 4.2, nodes: [['Kafka', 'event streams'], ['RabbitMQ', 'async jobs']] },
    { name: 'Data', x: 8.4, nodes: [['SQL Server', 'EF Core · Dapper'], ['PostgreSQL', 'EF Core'], ['Redis', 'cache']] },
  ];
  const box = new RoundedBoxGeometry(2.3, .42, 1.25, 5, .14);
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35 });
  const accent = new THREE.Color('#1f2de6');
  const nodes = {}, tags = [];
  COLS.forEach((c) => {
    const n = c.nodes.length;
    const g = document.createElement('div'); g.className = 'coltag'; g.textContent = c.name; g.setAttribute('aria-hidden', 'true'); labels.append(g);
    tags.push({ el: g, pos: new THREE.Vector3(c.x, .05, 3.2) });
    c.nodes.forEach(([label, sub], i) => {
      const z = (i - (n - 1) / 2) * 2.5;
      const m = new THREE.Mesh(box, white.clone()); m.position.set(c.x, .21, z); m.castShadow = true; m.receiveShadow = true; m.userData.label = label; world.add(m);
      // each label is a button: point at it, focus it or tap it to see the projects behind the block
      const t = document.createElement('button'); t.type = 'button'; t.className = 'tag'; t.innerHTML = `${label}<small>${sub}</small>`;
      t.setAttribute('aria-expanded', 'false'); t.setAttribute('aria-controls', 'stack-card'); labels.append(t);
      tags.push({ el: t, pos: new THREE.Vector3(c.x, .5, z) });
      nodes[label] = { mesh: m, tag: t, sub, col: c.name };
    });
  });
  const wire = new THREE.MeshStandardMaterial({ color: 0xb9c1cc, roughness: .6, transparent: true }), curves = {}, edges = [];
  for (let ci = 0; ci < COLS.length - 1; ci++) COLS[ci].nodes.forEach(([a]) => COLS[ci + 1].nodes.forEach(([b]) => {
    const A = nodes[a].mesh.position.clone().add(new THREE.Vector3(1.15, -.05, 0)), B = nodes[b].mesh.position.clone().add(new THREE.Vector3(-1.15, -.05, 0));
    const mid = (A.x + B.x) / 2;
    const curve = new THREE.CubicBezierCurve3(A, new THREE.Vector3(mid, A.y, A.z), new THREE.Vector3(mid, B.y, B.z), B);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .022, 6), wire.clone()); world.add(tube); curves[a + '>' + b] = curve;
    edges.push({ a, b, mesh: tube });
  }));

  const ROUTES = [
    ['Angular', 'API gateway', 'ASP.NET Core API', 'Kafka', 'PostgreSQL'],
    ['React', 'API gateway', 'CQRS · MediatR', 'RabbitMQ', 'SQL Server'],
    ['Angular', 'API gateway', 'SignalR hub', 'Kafka', 'Redis'],
    ['React', 'API gateway', 'ASP.NET Core API', 'RabbitMQ', 'SQL Server'],
  ];
  const pulseGeo = new THREE.SphereGeometry(.12, 20, 14), pulseMat = new THREE.MeshBasicMaterial({ color: accent });
  const glow = (name) => {
    if (active) return;   // someone is looking at a block: the demo requests stand aside
    const n = nodes[name]; n.tag.classList.add('on');
    gsap.to(n.mesh.material.color, { r: accent.r, g: accent.g, b: accent.b, duration: .25 });
    gsap.to(n.mesh.position, { y: .45, duration: .25, ease: 'power2.out' });
    gsap.delayedCall(.9, () => { if (active) return; n.tag.classList.remove('on'); gsap.to(n.mesh.material.color, { r: 1, g: 1, b: 1, duration: .6 }); gsap.to(n.mesh.position, { y: .21, duration: .6, ease: 'power2.out' }); });
  };

  /* ---- point at a block, or tap it: where I used it, read from the skills matrix further down ---- */
  // the matrix row behind each block (named as the matrix names it)
  const ROW = { 'API gateway': 'OAuth2 / OIDC', 'ASP.NET Core API': '.NET', 'CQRS · MediatR': 'DDD and CQRS', 'SignalR hub': 'SignalR' };
  const heads = {}; $$('.mx__projs th[data-col]').forEach((th) => { const a = $('a', th); heads[th.dataset.col] = { name: $('span', th)?.textContent || '', year: $('em', th)?.textContent || '', href: a ? a.getAttribute('href') : '' }; });
  const facts = {};
  Object.keys(nodes).forEach((label) => {
    const name = ROW[label] || label;
    const tr = $$('.mx tbody tr[data-row]').find((r) => $('.mx__tool', r)?.textContent.trim() === name);
    facts[label] = tr ? { name, tr, cols: $$('td.on', tr).map((td) => td.dataset.col).filter((k) => heads[k]), n: $('.mx__n b', tr)?.textContent || '', since: $('.mx__n span', tr)?.textContent || '' } : null;
  });
  // blocks used in at least one of the same projects
  // the blocks it ran with most often: the three sharing the most projects with it (shared counts kept for the card)
  const shared = (label) => { const mine = new Set(facts[label]?.cols || []); return Object.keys(nodes).filter((o) => o !== label)
    .map((o) => [o, (facts[o]?.cols || []).filter((k) => mine.has(k)).length]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3); };
  const related = (label) => new Set(shared(label).map(([o]) => o));
  const card = document.createElement('div'); card.className = 'stackcard'; card.id = 'stack-card'; card.hidden = true; card.setAttribute('role', 'region'); card.setAttribute('aria-live', 'polite');
  canvas.parentElement.append(card);
  let active = null, hover = null, pinned = null, cardAt = null, quiet = false;
  // closing hands focus back to the label; that focus must not open the card again
  const giveBack = (t) => { quiet = true; t?.focus(); quiet = false; };
  const tint = new THREE.Color('#c9cefc'), whiteC = new THREE.Color('#ffffff'), wireC = new THREE.Color('#b9c1cc');
  const D = reduce ? 0 : .3;
  const paint = (mat, c, opacity) => {
    mat.transparent = true;
    if (!window.gsap) { mat.color.copy(c); mat.opacity = opacity; return; }
    gsap.to(mat.color, { r: c.r, g: c.g, b: c.b, duration: D, overwrite: true }); gsap.to(mat, { opacity, duration: D, overwrite: true });
  };
  const lift = (m, y) => { if (window.gsap) gsap.to(m.position, { y, duration: D, ease: 'power2.out', overwrite: true }); else m.position.y = y; };
  const fill = (label) => {
    const f = facts[label], n = nodes[label];
    const list = f ? f.cols.map((k) => heads[k]) : [];
    card.innerHTML = `
      <button class="stackcard__x" type="button" aria-label="Close">${'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'}</button>
      <p class="stackcard__k"></p><h3 class="stackcard__h"></h3><p class="stackcard__sub"></p>
      <p class="stackcard__n"></p><p class="stackcard__with"></p><ul class="stackcard__list"></ul>
      <p class="stackcard__foot"><a class="link" href="#skills">See it in the skills matrix</a><span class="stackcard__hint">Click the block to keep this open</span></p>`;
    $('.stackcard__k', card).textContent = n.col; $('.stackcard__h', card).textContent = label; $('.stackcard__sub', card).textContent = n.sub;
    $('.stackcard__n', card).innerHTML = f ? `<b></b> ${+f.n === 1 ? 'project' : 'projects'} ${f.since}${f.name !== label ? ` <span></span>` : ''}` : 'Across my work';
    if (f) { $('.stackcard__n b', card).textContent = f.n; const s = $('.stackcard__n span', card); if (s) s.textContent = `as ${f.name}`; }
    // the three it ran with most, as chips: name and the number of projects they share
    const w = shared(label), wl = $('.stackcard__with', card);
    if (w.length) { wl.innerHTML = '<span class="stackcard__wk">Most often with</span>'; w.forEach(([o, k]) => { const c = document.createElement('span'); c.className = 'stackcard__chip'; c.innerHTML = '<b></b><i></i>'; c.firstChild.textContent = o; c.lastChild.textContent = k; wl.append(c); }); } else wl.remove();
    const ul = $('.stackcard__list', card); ul.classList.toggle('is-long', list.length > 5); card.scrollTop = 0;
    list.forEach((pj) => { const li = document.createElement('li'), a = document.createElement('a'); a.href = pj.href; a.innerHTML = '<span></span><em></em>'; a.firstChild.textContent = pj.name; a.lastChild.textContent = pj.year; li.append(a); ul.append(li); });
    $('.stackcard__x', card).addEventListener('click', () => { const t = nodes[pinned]?.tag; unpin(); giveBack(t); });
    // glides to this tool's row in the matrix and traces it there for a few seconds
    $('.stackcard__foot a', card).addEventListener('click', (e) => { e.preventDefault(); const tr = f?.tr; unpin(); if (!tr) { glide($('#skills').getBoundingClientRect().top + scrollY); return; } glide(tr.getBoundingClientRect().top + scrollY - innerHeight * .45); window.__traceHold?.(tr); });
    // a project shown on this page glides there; the others open their case study
    $$('.stackcard__list a', card).forEach((a) => a.addEventListener('click', (e) => { const h = a.getAttribute('href'); if (h.startsWith('#') && $(h)) { e.preventDefault(); unpin(); glide($(h).getBoundingClientRect().top + scrollY); } }));
  };
  const apply = (label) => {
    if (label === active) return;
    active = label;
    const rel = label ? related(label) : new Set();
    Object.entries(nodes).forEach(([k, n]) => {
      const me = k === label, near = rel.has(k);
      n.tag.classList.toggle('on', me); n.tag.classList.toggle('is-rel', near); n.tag.classList.toggle('is-dim', !!label && !me && !near);
      n.tag.setAttribute('aria-expanded', String(me && pinned === k));
      paint(n.mesh.material, me ? accent : near ? tint : whiteC, !label || me || near ? 1 : .35);
      lift(n.mesh, me ? .5 : near ? .32 : .21);
    });
    edges.forEach((e) => { const lit = label && (e.a === label || e.b === label || rel.has(e.a)) && (e.a === label || e.b === label || rel.has(e.b)); paint(e.mesh.material, lit ? accent : wireC, !label || lit ? 1 : .18); });
    $('.hero').classList.toggle('looking', !!label);
    if (label) { fill(label); delete card.dataset.side; card.hidden = false; card.classList.toggle('is-pinned', pinned === label); cardAt = label; requestAnimationFrame(() => card.classList.add('is-on')); }
    else { card.classList.remove('is-on'); cardAt = null; setTimeout(() => { if (!active) card.hidden = true; }, 180); }
    if (reduce || !window.gsap) draw();   // a still page draws only when something changes
  };
  // force: redraw even when the same block stays in view (it changes between preview and kept open)
  const update = (force) => { if (force) active = undefined; apply(pinned || hover); };
  const pin = (label) => { pinned = pinned === label ? null : label; update(true); };
  const unpin = () => { pinned = null; update(true); };
  Object.entries(nodes).forEach(([k, n]) => {
    n.tag.addEventListener('pointerenter', () => { hover = k; update(); });
    n.tag.addEventListener('pointerleave', () => { hover = null; update(); });
    n.tag.addEventListener('focus', () => { if (quiet) return; hover = k; update(); });
    n.tag.addEventListener('blur', () => { hover = null; setTimeout(update, 0); });
    n.tag.addEventListener('click', () => pin(k));
  });
  // pointing at the blocks themselves (the labels are small targets)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), meshes = Object.values(nodes).map((n) => n.mesh);
  const hit = (e) => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.intersectObjects(meshes)[0]?.object.userData.label || null; };
  canvas.addEventListener('pointermove', (e) => { const h = hit(e); canvas.style.cursor = h ? 'pointer' : ''; if (h !== hover) { hover = h; update(); } });
  canvas.addEventListener('pointerleave', () => { hover = null; canvas.style.cursor = ''; update(); });
  canvas.addEventListener('click', (e) => { const h = hit(e); if (h) pin(h); else if (pinned) unpin(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && (pinned || hover)) { const t = nodes[pinned || hover]?.tag; hover = null; unpin(); if (document.activeElement === t) return; giveBack(t); } });
  // the card sits beside its block, on whichever side has room, and grows from that side
  // the card goes to the stage edge that hides the fewest lit blocks (on a tie, the side away from the block),
  // chosen once per block so it never flips while the scene sways; it grows from the side it came from
  const screenX = (k, w) => { v.copy(nodes[k].mesh.position); world.localToWorld(v); v.project(cam); return (v.x + 1) / 2 * w; };
  const placeCard = (w, h) => {
    if (!cardAt) return;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    if (!card.dataset.side) {
      const lit = [cardAt, ...related(cardAt)].map((k) => screenX(k, w)), reach = cw + 140;
      const onLeft = lit.filter((x) => x < reach).length, onRight = lit.filter((x) => x > w - reach).length;
      card.dataset.side = onLeft < onRight ? 'left' : onRight < onLeft ? 'right' : screenX(cardAt, w) < w / 2 ? 'right' : 'left';
    }
    const side = card.dataset.side;
    card.style.left = `${side === 'left' ? 16 : w - cw - 16}px`;
    card.style.top = `${Math.min(Math.max(12, (h - ch) / 2), Math.max(12, h - ch - 12))}px`;   // always wholly inside the stage
    card.style.transformOrigin = side === 'left' ? 'left center' : 'right center';
  };

  let ri = 0, on = true;
  const fire = () => {
    if (!on || active) return;
    const route = ROUTES[ri++ % ROUTES.length], p = new THREE.Mesh(pulseGeo, pulseMat); world.add(p);
    const tl = gsap.timeline({ onComplete: () => world.remove(p) }); glow(route[0]);
    for (let k = 0; k < route.length - 1; k++) {
      const c = curves[route[k] + '>' + route[k + 1]], o = { t: 0 };
      tl.to(o, { t: 1, duration: .42, ease: 'none', onUpdate: () => p.position.copy(c.getPoint(o.t)), onComplete: () => glow(route[k + 1]) });
    }
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < 900 ? 44 : 26;
    // fit: the camera starts close and backs off along its line of sight until every block, with room
    // for the labels above the back row and the column names in front, sits inside the stage
    const corners = []; [-9.7, 9.7].forEach((x) => [-3.2, 3.5].forEach((z) => [0, .9].forEach((y) => corners.push(new THREE.Vector3(x, y, z)))));
    const p = new THREE.Vector3();
    for (let k = .7; k < 3; k *= 1.03) {
      cam.position.set(0, 9.5 * k, 15.5 * k); cam.lookAt(0, -.2, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      if (corners.every((c) => { p.copy(c).project(cam); return Math.abs(p.x) < .93 && p.y < .74 && p.y > -.9; })) break;
    }
  };
  addEventListener('resize', resize); resize();
  let mx = 0, my = 0; addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
  const v = new THREE.Vector3();
  const draw = (time = 0) => {
    world.rotation.y = (reduce ? 0 : Math.sin(time * .18) * .06) + mx * .12; world.rotation.x = my * .04;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    tags.forEach((t) => { v.copy(t.pos); world.localToWorld(v); v.project(cam); t.el.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px)`; });
    placeCard(w, h);
    renderer.render(scene, cam);
  };
  if (reduce || !window.gsap) { draw(); addEventListener('resize', () => draw()); return; }
  new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe($('.hero'));
  gsap.ticker.add((time) => { if (on) draw(time); });
  gsap.delayedCall(1.1, fire); setInterval(fire, 1700);
}

/* ---------- counters ---------- */
const fmt = (n) => Math.round(n).toLocaleString('en-US');
function count(el, to, opts = {}) {
  const o = { v: 0 }, pre = opts.pre || '', post = opts.post || '';
  return gsap.to(o, { v: to, ease: 'power2.out', duration: opts.duration || 1.4, delay: opts.delay || 0, onUpdate: () => { el.textContent = pre + fmt(o.v) + post; }, ...(opts.st ? { scrollTrigger: opts.st } : {}) });
}

/* ---------- the reconciliation grid (Ørsted, beat 2): the count is the real result ---------- */
const DAYS = 365, ROWS = 56, MISMATCHES = 2368;
const bad = new Uint8Array(DAYS * ROWS), cum = new Uint32Array(DAYS + 1);
{ let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let c = 0;
  while (c < MISMATCHES) { const r = Math.floor(rnd() * ROWS), d = Math.floor(rnd() * DAYS), len = 1 + Math.floor(rnd() * 14);
    for (let j = 0; j < len && c < MISMATCHES; j++) { const i = r * DAYS + Math.min(DAYS - 1, d + j); if (!bad[i]) { bad[i] = 1; c++; } } }
  for (let d = 0; d < DAYS; d++) { let s = 0; for (let r = 0; r < ROWS; r++) s += bad[r * DAYS + d]; cum[d + 1] = cum[d] + s; } }
function drawGrid(p) {
  const gc = $('#recon-grid'); if (!gc) return; const g = gc.getContext('2d');
  const W = gc.clientWidth, H = gc.clientHeight, dpr = Math.min(devicePixelRatio, 2);
  if (gc.width !== Math.round(W * dpr)) { gc.width = Math.round(W * dpr); gc.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const cw = W / DAYS, ch = H / ROWS, upto = Math.floor(p * DAYS);
  for (let r = 0; r < ROWS; r++) for (let d = 0; d < DAYS; d++) {
    g.fillStyle = d >= upto ? '#e4e8ee' : bad[r * DAYS + d] ? '#1f2de6' : '#b4c1d4';
    g.fillRect(d * cw, r * ch, Math.max(cw - .25, .6), ch - .8);
  }
  if (p > 0 && p < 1) { const x = upto * cw; g.fillStyle = 'rgba(31,45,230,.16)'; g.fillRect(x - 12, 0, 12, H); g.fillStyle = '#1f2de6'; g.fillRect(x, 0, 2, H); }
  const n = $('#recon-n'); if (n) n.textContent = fmt(cum[upto]);
}

/* ---------- the face mesh (banking) ---------- */
function faceMesh() {
  const svg = $('#face-mesh'); if (!svg) return;
  // a head and shoulders, and the landmarks a face matcher reads: brow, eyes, nose, mouth, jaw
  const pts = [[90,40],[68,52],[112,52],[60,76],[120,76],[76,70],[104,70],[90,74],[90,90],[80,103],[100,103],[90,106],[70,114],[110,114],[90,124]];
  const edges = [[0,1],[0,2],[1,3],[2,4],[1,5],[2,6],[5,7],[6,7],[5,9],[6,10],[7,8],[8,9],[8,10],[9,11],[10,11],[3,12],[4,13],[12,9],[13,10],[12,14],[13,14],[11,14],[3,5],[4,6]];
  svg.innerHTML = '<path d="M28 180 C 34 146, 58 136, 90 136 C 122 136, 146 146, 152 180 Z" fill="#aab3c0"/>'
    + '<rect x="78" y="112" width="24" height="30" rx="8" fill="#bcc4cf"/>'
    + '<ellipse cx="90" cy="80" rx="34" ry="46" fill="#cdd4dd"/>'
    + edges.map(([a, b]) => `<line class="me" x1="${pts[a][0]}" y1="${pts[a][1]}" x2="${pts[b][0]}" y2="${pts[b][1]}" stroke="#4d5cff" stroke-width="1"/>`).join('')
    + pts.map(([x, y]) => `<circle class="md" cx="${x}" cy="${y}" r="2.6" fill="#1f2de6"/>`).join('');
}

/* ---------- the chapters: each pins, and its beats play across its scroll ---------- */
const BUILD = {
  ai(tl) {
    const hits = $$('#ai .rag__docs .hit');
    gsap.set(hits, { className: '' });
    tl.from('#ai .rag .msg--me', { opacity: 0, y: 14, duration: .15 }, .05)
      .from('#ai .rag__docs span', { opacity: .25, stagger: .04, duration: .08 }, .2);
    hits.forEach((h, i) => tl.set(h, { className: 'hit' }, .45 + i * .1));
    tl.from('#ai .rag .msg--bot', { opacity: 0, y: 14, duration: .15 }, .78)
      .from('#ai .agent__core', { scale: .85, opacity: 0, duration: .15 }, 1.05)
      .from('#ai .agent__tools li', { x: 30, opacity: 0, stagger: .08, duration: .12 }, 1.15)
      .from('#ai .agent__log p', { opacity: 0, x: -10, stagger: .13, duration: .1 }, 1.45)
      // town planning: the drawing is read (a scan crosses it), parsed into parcels, zoned (each zone's
      // blocks rise) and the layout validated; the four steps above it light in turn
      .from('#ai .map__steps li', { opacity: .3, stagger: .17, duration: .06 }, 2.05)
      .from('#ai .map__cad', { opacity: 0, duration: .1 }, 2.05)
      .fromTo('#ai .map__scan', { x: 0, opacity: 1 }, { x: 520, duration: .32, ease: 'none' }, 2.12)
      .to('#ai .map__scan', { opacity: 0, duration: .04 }, 2.44)
      .from('#ai .lot__top', { opacity: 0, stagger: (i) => [0, .1, .2, 0, .06][i] * 1, duration: .08 }, 2.16)
      .fromTo('#ai .lot', { '--k': 0 }, { '--k': 1, stagger: .04, duration: .16, ease: 'power2.out' }, 2.34)
      .from('#ai .plot__legend > *', { opacity: 0, y: 8, stagger: .05, duration: .08 }, 2.56)
      .from('#ai .aiop__note', { opacity: 0, y: 14, duration: .12 }, 3.05)
      .from('#ai .aiop__arrow', { opacity: 0, scale: .8, duration: .1 }, 3.2)
      .from('#ai .aiop__tickets li', { opacity: 0, y: -16, stagger: .1, duration: .12 }, 3.3)
      .from('#ai .aiop__chips .chip', { opacity: 0, stagger: .05, duration: .08 }, 3.65);
  },
  security(tl) {
    tl.from('#security .idf__row > *', { opacity: 0, x: -14, stagger: .08, duration: .1 }, .05)
      .from('#security .jwt p', { opacity: 0, x: -10, stagger: .08, duration: .08 }, .45)
      .from('#security .idf__ok', { opacity: 0, scale: .8, duration: .1 }, .8)
      .from('#security .pol__req', { opacity: 0, x: 20, stagger: .12, duration: .1 }, 1.05)
      .from('#security .pol__res', { scale: 0, stagger: .12, duration: .08, ease: 'back.out(3)' }, 1.2)
      .from('#security .ten__t', { opacity: 0, y: 16, stagger: .08, duration: .1 }, 2.05)
      .from('#security .ten__wall', { scaleY: 0, duration: .15 }, 2.3)
      .from('#security .ten__ping', { opacity: 0, scale: .6, duration: .1 }, 2.5)
      .fromTo('#security .sec__icon', { rotate: -180 }, { rotate: 0, duration: .3 }, 3.05)
      .from('#security .sec .audit__log li', { opacity: 0, x: -16, stagger: .12, duration: .1 }, 3.25);
    // beat 5: each attacker step arrives, then its control strikes it out
    const atk = $$('#security .chain__atk'), fix = $$('#security .chain__fix');
    gsap.set(atk, { textDecorationColor: 'transparent', color: '#0b0c0e' });
    tl.from('#security .chain li', { opacity: 0, x: -24, stagger: .12, duration: .08 }, 4.05);
    atk.forEach((a, i) => {
      tl.from(fix[i], { opacity: 0, scale: .6, duration: .06, ease: 'back.out(3)' }, 4.12 + i * .12)
        .to(a, { textDecorationColor: '#e5484d', color: '#5d6470', duration: .05 }, 4.15 + i * .12);
    });
    tl.from('#security [data-beat="4"] .perf__how', { opacity: 0, duration: .1 }, 4.85);
  },
  orsted(tl) {
    const lis = $$('#orsted .mig__list li');
    gsap.set(lis, { attr: { 'data-fw': 'angular' } }); gsap.set('#orsted .fw__ng', { display: 'inline' }); gsap.set('#orsted .fw__re', { display: 'none' });
    gsap.set('#orsted .fw__name', { textContent: 'Angular' });
    tl.from('#tests i', { opacity: 0, scale: .2, stagger: { each: .003 }, duration: .1 }, 0.05)
      .fromTo('#tests-n', { textContent: 0 }, { textContent: 260, snap: { textContent: 1 }, duration: .85, ease: 'none' }, 0.05);
    lis.forEach((li, i) => tl.set(li, { attr: { 'data-fw': 'react' } }, .15 + i * .14));
    tl.set('#orsted .fw__ng', { display: 'none' }, .5).set('#orsted .fw__re', { display: 'inline' }, .5).set('#orsted .fw__name', { textContent: 'React + TypeScript' }, .5);
    const rec = { p: 0 }; tl.to(rec, { p: 1, duration: .85, ease: 'none', onUpdate: () => drawGrid(rec.p) }, 1.05);
    tl.from('#orsted .svc', { y: -110, opacity: 0, scale: .8, stagger: .1, duration: .3, ease: 'power2.out' }, 2.1)
      .from('#orsted .cloud--to', { boxShadow: '0 0 0 0px #dfe2ff', duration: .2 }, 2.6)
      .from('#orsted .move__note', { opacity: 0, y: 12, duration: .2 }, 2.7);
  },
  bmw(tl) {
    const steps = $$('#bmw .wiz__steps li'), cards = $$('#bmw .wiz__card');
    gsap.set(steps, { className: '' }); gsap.set(steps[0], { className: 'on' }); gsap.set(cards, { className: 'wiz__card' });
    [[.1, 0], [.3, 1], [.5, 2]].forEach(([t, i]) => tl.set(cards, { className: 'wiz__card' }, t).set(cards[i], { className: 'wiz__card is-on' }, t));
    [.6, .75, .9].forEach((t, i) => tl.set(steps, { className: '' }, t).set(steps[i + 1], { className: 'on' }, t));
    tl.fromTo('#bmw .perf__bar--after', { scaleX: 1 }, { scaleX: .75, duration: .5, ease: 'power2.inOut' }, 1.1)
      .from('#bmw [data-beat="1"] .perf__big', { opacity: 0, y: 20, duration: .25 }, 1.5)
      .from('#bmw .sprints__uptime', { scaleX: 0, duration: .7, ease: 'none' }, 2.05)
      .from('#bmw .rel', { scale: 0, stagger: .1, duration: .12, ease: 'back.out(3)' }, 2.1)
      .from('#bmw [data-beat="2"] .perf__big', { opacity: 0, y: 20, duration: .2 }, 2.6);
  },
  mira(tl, st) {
    const plan = $('#mira .plan'), W = [[18, 24], [18, 50], [50, 50], [50, 24], [82, 50], [82, 76], [50, 76], [18, 76]];
    const loops = $$('#mira .asset').map((a, i) => {
      const t = gsap.timeline({ repeat: -1, paused: true, delay: i * .6 });
      for (let k = 0; k < 6; k++) { const [x, y] = W[(i * 2 + k) % W.length]; t.to(a, { left: x + '%', top: y + '%', duration: 1.4, ease: 'power1.inOut' }).to({}, { duration: .5 }); }
      return t;
    });
    ScrollTrigger.create({ trigger: st, start: 'top bottom', end: 'bottom top', onToggle: (s) => loops.forEach((l) => (s.isActive ? l.play() : l.pause())) });
    tl.from('#mira .trace__row i', { scaleX: 0, stagger: .12, duration: .3, ease: 'power2.out' }, 1.05)
      .from('#mira .trace .perf__how', { opacity: 0, duration: .2 }, 1.7)
      .from('#mira .deliver__fill', { scaleX: 0, duration: .55, ease: 'power1.inOut' }, 2.05)
      .from('#mira .deliver__marks div:last-child', { opacity: 0, x: 20, duration: .2 }, 2.5)
      .from('#mira [data-beat="2"] .perf__big', { opacity: 0, y: 20, duration: .2 }, 2.65);
    void plan;
  },
  gsk(tl) {
    const lefts = [2, 35, 68];
    $$('#gsk .order').forEach((o, i) => { gsap.set(o, { left: lefts[0] + '%' }); tl.to(o, { left: lefts[1] + '%', duration: .25, ease: 'power2.inOut' }, .1 + i * .18).to(o, { left: lefts[2] + '%', duration: .25, ease: 'power2.inOut' }, .35 + i * .18); });
    const ys = $$('#gsk td.y'); gsap.set(ys, { className: 'n' }); ys.forEach((c, i) => tl.set(c, { className: 'y' }, 1.1 + i * .07));
    tl.from('#gsk .audit__log li', { opacity: 0, x: -20, stagger: .14, duration: .18 }, 2.05)
      .from('#gsk .toast', { opacity: 0, y: -20, scale: .9, duration: .2, ease: 'back.out(2)' }, 2.5);
  },
  clappit(tl) {
    tl.from('#clappit .msg', { opacity: 0, y: 16, stagger: .25, duration: .18 }, .1)
      .from('#clappit .pipe li', { opacity: .25, y: 10, stagger: .17, duration: .15 }, 1.1)
      .to({}, { duration: .6, ease: 'none', onUpdate() { $('#clappit [data-beat="2"] .perf__big').textContent = '+' + Math.round(70 * this.progress()) + '%'; } }, 2.1)
      .from('#clappit .eng .perf__how', { opacity: 0, y: 10, duration: .2 }, 2.6);
  },
  commerce(tl) {
    const line = $('#commerce .traffic__line'), L = line.getTotalLength();
    gsap.set(line, { strokeDasharray: L, strokeDashoffset: L });
    tl.to(line, { strokeDashoffset: 0, duration: .8, ease: 'none' }, .1)
      .from('#commerce .traffic__area', { opacity: 0, duration: .5 }, .4)
      .from('#commerce .srv--new', { scale: 0, opacity: 0, stagger: .12, duration: .15, ease: 'back.out(2)' }, 1.15)
      .from('#commerce .scale__data span', { opacity: 0, y: 10, stagger: .1, duration: .15 }, 1.65);
    $$('#commerce .stats3 b').forEach((b, i) => {
      const to = [100000, 10000, 98][i], suf = ['+', '', '%'][i];
      tl.fromTo(b, { textContent: '0' }, { duration: .4, ease: 'none', onUpdate() { b.textContent = fmt(to * this.progress()) + suf; } }, 2.1 + i * .15);
    });
  },
  banking(tl) {
    gsap.set('#banking .scr--scan', { opacity: 1 }); gsap.set('#banking .scr--face', { opacity: 0 });
    gsap.set('#banking .clock__now', { opacity: 0 }); gsap.set('#banking .clock__was', { textDecorationColor: 'transparent' });
    tl.from('#banking .idcard', { y: 170, rotate: -8, opacity: 0, duration: .25 }, .02)
      .to('#banking .scanline', { opacity: 1, duration: .02 }, .28)
      .fromTo('#banking .scanline', { top: 34 }, { top: 156, duration: .3, ease: 'none' }, .3)
      .to('#banking .scanline', { opacity: 0, duration: .02 }, .6)
      .from('#banking .field i', { scaleX: 0, stagger: .1, duration: .12 }, .55)
      .from('#banking .field em', { scale: 0, stagger: .1, duration: .08, ease: 'back.out(3)' }, .62)
      .to('#banking .scr--scan', { opacity: 0, x: -40, duration: .12 }, 1.02)
      .fromTo('#banking .scr--face', { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: .12 }, 1.02)
      .from('#banking .md', { opacity: 0, stagger: .015, duration: .05 }, 1.15)
      .from('#banking .me', { opacity: 0, stagger: .01, duration: .05 }, 1.25)
      .fromTo('#banking .face__ring circle', { strokeDashoffset: 584 }, { strokeDashoffset: 0, duration: .45, ease: 'none' }, 1.4)
      .from('#banking .chips .chip', { opacity: .2, stagger: .2, duration: .08 }, 1.55)
      .from('#banking .acct', { opacity: 0, y: 30, duration: .2 }, 2.1)
      .to('#banking .clock__was', { textDecorationColor: '#e5484d', duration: .1 }, 2.3)
      .to('#banking .clock__now', { opacity: 1, y: -2, duration: .2 }, 2.4)
      .from('#banking .mono__block', { scale: 1.15, duration: .2 }, 3.05)
      .from('#banking .mono__svcs span', { y: -90, scale: .5, opacity: 0, stagger: .06, duration: .25, ease: 'power3.out' }, 3.25)
      .from('#banking .panel--mono .perf__big', { opacity: 0, y: 20, duration: .15 }, 3.65);
  },
};

function chapters() {
  $$('.ch').forEach((ch) => {
    const beats = +ch.dataset.beats, panels = $$('[data-beat]', ch), items = $$('.beats li', ch);
    const sets = panels.map((p) => p.dataset.beat.split(' ').map(Number));
    gsap.set(panels, { autoAlpha: 0 }); panels.forEach((p, i) => { if (sets[i].includes(0)) gsap.set(p, { autoAlpha: 1 }); });
    let cur = -1;
    const show = (b) => {
      if (b === cur) return; cur = b;
      items.forEach((li, i) => { li.classList.toggle('on', i === b); li.classList.toggle('done', i < b); });
      panels.forEach((p, i) => gsap.to(p, { autoAlpha: sets[i].includes(b) ? 1 : 0, y: sets[i].includes(b) ? 0 : 16, duration: .35, overwrite: true }));
    };
    show(0);
    const tl = gsap.timeline({ defaults: { ease: 'power2.out' }, scrollTrigger: {
      trigger: ch, start: 'top top', end: () => '+=' + Math.round(innerHeight * (beats * 1.15)), scrub: .6, pin: $('.ch__pin', ch), anticipatePin: 1,
      onUpdate: (s) => show(Math.min(beats - 1, Math.floor(s.progress * beats * .999 + .0001))),
    } });
    BUILD[ch.id]?.(tl, ch);
    tl.to({}, { duration: Math.max(0, beats - tl.duration()) });
    gsap.from($$('.ch__text > *', ch), { y: 28, opacity: 0, stagger: .06, duration: .7, ease: 'expo.out', scrollTrigger: { trigger: ch, start: 'top 75%', once: true } });
  });
}

/* ---------- career: the timeline slides sideways as you scroll ---------- */
function career() {
  const tl = $('.tl'); if (!tl) return;
  gsap.to(tl, { x: () => -(tl.scrollWidth - innerWidth * .7), ease: 'none', scrollTrigger: {
    trigger: '.career', start: 'top top', end: () => '+=' + tl.scrollWidth * .9, scrub: .6, pin: '.career__pin', invalidateOnRefresh: true } });
  gsap.from('.tl__item', { opacity: 0, y: 30, stagger: .08, duration: .6, ease: 'expo.out', scrollTrigger: { trigger: '.career', start: 'top 70%', once: true } });
}

/* ---------- skills: the tools-by-project matrix ---------- */
// Point at a tool (a row) and its dots glow and its projects light up; point at a project (a column) and its
// whole stack lights down the column. Keyboard: the project links take focus and trace the same way.
function matrix() {
  const table = $('.mx'); if (!table) return;
  const rows = $$('tbody tr[data-row]', table), heads = $$('.mx__projs th[data-col]', table);
  const clear = () => { table.classList.remove('tracing'); $$('.hl, .hl-col', table).forEach((x) => x.classList.remove('hl', 'hl-col')); };
  const traceRow = (tr) => {
    clear(); table.classList.add('tracing'); tr.classList.add('hl');
    $$('td.on', tr).forEach((td) => $(`.mx__projs th[data-col="${td.dataset.col}"]`, table)?.classList.add('hl'));
  };
  const traceCol = (key) => {
    clear(); table.classList.add('tracing');
    $$(`[data-col="${key}"]`, table).forEach((c) => c.classList.add(c.tagName === 'TH' ? 'hl' : 'hl-col'));
    rows.forEach((tr) => { if ($(`td.on[data-col="${key}"]`, tr)) tr.classList.add('hl'); });
  };
  let holdUntil = 0; const free = () => Date.now() > holdUntil;
  window.__traceHold = (tr) => { holdUntil = Date.now() + 4000; traceRow(tr); setTimeout(() => { if (free()) clear(); }, 4100); };
  rows.forEach((tr) => { tr.addEventListener('pointerenter', () => { if (free()) traceRow(tr); }); tr.addEventListener('pointerleave', () => { if (free()) clear(); }); });
  heads.forEach((th) => {
    const a = $('a', th);
    th.addEventListener('pointerenter', () => { if (free()) traceCol(th.dataset.col); }); th.addEventListener('pointerleave', () => { if (free()) clear(); });
    a?.addEventListener('focus', () => traceCol(th.dataset.col)); a?.addEventListener('blur', clear);
  });
  $$('tbody td[data-col]', table).forEach((td) => {
    td.addEventListener('pointerenter', () => { if (free() && td.classList.contains('on')) { traceCol(td.dataset.col); td.parentElement.classList.add('hl'); } });
  });
}

// the stack grows over the years: a sweep runs left to right as the matrix scrolls in, dots appearing column by column
function matrixSweep() {
  const table = $('.mx'), sweep = $('.mx-sweep'); if (!table || !sweep) return;
  const heads = $$('.mx__projs th[data-col]', table); if (!heads.length) return;
  const box = $('.mx-scroll'), first = heads[0], last = heads[heads.length - 1];
  const x0 = () => first.offsetLeft, x1 = () => last.offsetLeft + last.offsetWidth;
  const tl = gsap.timeline({ scrollTrigger: { trigger: box, start: 'top 70%', end: 'bottom 75%', scrub: .6 } });
  tl.set(sweep, { opacity: 1 }, 0).fromTo(sweep, { x: x0 }, { x: x1, duration: heads.length, ease: 'none' }, 0);
  heads.forEach((th, i) => {
    // explicit end values: a refresh re-records from() tweens while the dots are hidden, leaving them at 0
    const dots = $$(`td.on[data-col="${th.dataset.col}"] i`, table);
    if (dots.length) tl.fromTo(dots, { scale: .4, opacity: 0 }, { scale: 1, opacity: 1, duration: .5, ease: 'expo.out' }, i + .1);
    tl.fromTo(th, { opacity: .25 }, { opacity: 1, duration: .3 }, i);
  });
  tl.to(sweep, { opacity: 0, duration: .5 }, heads.length);
}

/* ---------- start ---------- */
$$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  const label = b.textContent;
  // copied: the circle closes and the tick draws itself, and the label says so in words
  try { await navigator.clipboard.writeText(b.dataset.copy); b.innerHTML = '<svg class="check" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="8.5" pathLength="1"/><path d="M6 10.4l2.7 2.7L14.2 7.4" pathLength="1"/></svg><span>Copied</span>'; b.classList.add('done'); } catch { b.textContent = b.dataset.copy; }
  setTimeout(() => { b.textContent = label; b.classList.toggle('done', false); }, 1800);
}));
// a case study's back button returns here: remember the section and the scroll position a case study was opened from
const FROM = { ai: 'AI', security: 'Security', orsted: 'Ørsted', bmw: 'BMW', mira: 'MIRA', gsk: 'GSK', clappit: 'Clappit', commerce: 'E-commerce', banking: 'Banking', career: 'Career', skills: 'Skills', contact: 'Contact' };
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href*="project-detail.html"]'); if (!a) return;
  const sec = a.closest('section[id], footer[id]');
  try { sessionStorage.setItem('cs-from', JSON.stringify({ y: Math.round(scrollY), label: (sec && FROM[sec.id]) || 'all projects' })); } catch { /* storage off: the back button falls back to the projects */ }
});
// one glide for every jump on the page: a timed ease-out that grows with the distance, never a jump cut
const easeOut = (t) => 1 - Math.pow(1 - t, 4);
const easeInOut = (t) => (t < .5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
let veil = null;
function glide(y) {
  const L = window.__lenis; if (!L) { scrollTo({ top: y, behavior: 'smooth' }); return; }
  const d = Math.abs(y - scrollY), screen = innerHeight;
  if (d <= screen * 6) { L.scrollTo(y, { duration: Math.min(1.4, .7 + d / 6000), easing: easeInOut, force: true }); return; }
  // far away (past several pinned chapters): racing through them would be a blur, so the page fades
  // behind the top bar, moves to a screen short of the target, and glides the last screen into view
  if (!veil) { veil = document.createElement('div'); veil.className = 'veil'; veil.setAttribute('aria-hidden', 'true'); document.body.append(veil); }
  gsap.killTweensOf(veil);
  gsap.to(veil, { opacity: 1, duration: .22, ease: 'power2.out', onComplete: () => {
    const from = y > scrollY ? y - screen : y + screen;
    L.scrollTo(from, { immediate: true, force: true });
    ScrollTrigger.update();
    L.scrollTo(y, { duration: 1, easing: easeOut, force: true });
    gsap.to(veil, { opacity: 0, duration: .45, ease: 'power2.out', delay: .05 });
  } });
}
// arriving here: back from a case study (to the spot it was opened from), or with a section in the address
// (the case pages' top bar links to index.html#skills and the like)
function backTo() {
  let y = null; try { y = sessionStorage.getItem('cs-back'); sessionStorage.removeItem('cs-back'); } catch { /* storage off */ }
  // the case pages link with ?to=skills rather than #skills: the browser jumps to a #section on its own
  // while loading, which would land the visitor before the glide could bring them there
  const to_ = new URLSearchParams(location.search).get('to');
  const t = y === null && ((to_ && document.getElementById(to_)) || (location.hash.length > 1 && document.getElementById(location.hash.slice(1))));
  // a plain, shareable address again, once arrived: set any earlier and the browser jumps to it on load
  const settle = () => { if (to_) history.replaceState(null, '', location.pathname + (t ? '#' + t.id : '')); };
  // the page appears in place; if the skeleton was up (past a third of a second), the page sweeps in over it
  const show = () => {
    const html = document.documentElement; if (!html.classList.contains('arriving')) return;
    const shown = performance.now() > 300;
    html.classList.remove('arriving');
    if (shown && !reduce) { html.classList.add('handoff'); setTimeout(() => html.classList.remove('handoff'), 520); }
  };
  if (y === null && !t) { settle(); show(); return; }
  const L = window.__lenis;
  if (L) L.resize();   // after the pins have been measured: the page is its full height only then
  const to = y !== null ? +y : t.getBoundingClientRect().top + scrollY;
  if (!L) { scrollTo(0, to); settle(); show(); return; }
  // start a screen above the spot, then glide down to it, so the visitor sees where they are. The glide
  // starts once the transition into the page has ended (before then nothing is drawn), waiting a moment
  // for the page to load; if the load refresh comes mid-glide, the glide carries on to the re-measured spot
  L.scrollTo(Math.max(0, to - innerHeight * 1.1), { immediate: true, force: true });
  show();
  const at = () => (y !== null ? +y : t.getBoundingClientRect().top + scrollY);
  let gliding = false;
  const go = (duration) => { gliding = true; L.resize(); L.scrollTo(at(), { duration, easing: easeOut, force: true, onComplete: () => { gliding = false; settle(); } }); };
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => addEventListener('load', r, { once: true }));
  if (document.readyState !== 'complete') addEventListener('load', () => requestAnimationFrame(() => { if (gliding) go(.8); }), { once: true });
  Promise.all([window.__revealed, Promise.race([loaded, new Promise((r) => setTimeout(r, 600))])]).then(() => requestAnimationFrame(() => go(1.3)));
}
const testsGrid = $('#tests'); if (testsGrid) testsGrid.innerHTML = '<i></i>'.repeat(260);
faceMesh();
// arriving at a section further down: build the hero once the visitor is there, not before
if (document.documentElement.classList.contains('arriving')) addEventListener('load', () => setTimeout(hero, 1800), { once: true }); else hero();
matrix();
if (MOTION) {
  document.documentElement.classList.add('motion');
  gsap.registerPlugin(ScrollTrigger);
  if (window.Lenis) {
    const lenis = new Lenis({ lerp: .09 }); window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { const id = a.getAttribute('href'); if (id.length > 1 && $(id)) { e.preventDefault(); glide(id === '#top' ? 0 : $(id).getBoundingClientRect().top + scrollY); } }));
  }
  gsap.from('.hero h1 .line > span', { yPercent: 110, duration: 1.05, ease: 'expo.out', stagger: .09, delay: .1 });
  gsap.from('.hero__side > *', { y: 24, opacity: 0, duration: .8, ease: 'expo.out', stagger: .08, delay: .4 });
  $$('[data-count]').forEach((el) => count(el, +el.dataset.count, { delay: .7, duration: 1.6 }));
  gsap.to('.hero__stage', { yPercent: 16, opacity: .25, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  chapters();
  career();
  matrixSweep();
  ScrollTrigger.create({ trigger: '#chapters', start: 'top 60%', endTrigger: '#skills', end: 'bottom 40%', onToggle: (s) => $('.spine').classList.toggle('is-on', s.isActive) });
  const navDark = () => $('.nav').classList.toggle('nav--dark', $('#contact').getBoundingClientRect().top <= 68);
  addEventListener('scroll', navDark, { passive: true }); navDark();
  gsap.to('.spine__fill', { scaleY: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });
  gsap.to('.spine__dot', { top: '100%', ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });
  gsap.to('.nav__progress i', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });
  const name = $('.close__name'); name.innerHTML = [...name.textContent].map((c) => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  gsap.from('.close__name span', { yPercent: 100, opacity: 0, stagger: .04, duration: .9, ease: 'expo.out', scrollTrigger: { trigger: '.close', start: 'top 60%', once: true } });
  $$('.nav__links a').forEach((a) => { const t = $(a.getAttribute('href')); if (t) ScrollTrigger.create({ trigger: t, start: 'top 50%', end: 'bottom 50%', onToggle: (s) => a.classList.toggle('on', s.isActive) }); });
  // arrive as soon as the pins exist, not after every image has loaded; the load refresh keeps the place
  ScrollTrigger.refresh(); backTo();
  addEventListener('load', () => ScrollTrigger.refresh());
} else {
  backTo();
  drawGrid(1);
}
