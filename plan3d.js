import * as THREE from './three.module.min.js';
(function () {
  const host = document.getElementById('v3d'); if (!host) return;
  const labelsEl = document.getElementById('v3labels'), infoEl = document.getElementById('v3info');
  const M = 0.001, T = 140, WH_FULL = 2400, WH_CUT = 800;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
  catch (e) {
    host.innerHTML = '<img src="images/floorplan-source.png" style="width:100%;height:100%;object-fit:contain" alt="평면도"><p style="position:absolute;bottom:10px;left:14px;margin:0;font-size:13px;color:#666">이 기기에서는 3D를 표시할 수 없어 평면도 이미지를 보여드려요.</p>';
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';

  const scene = new THREE.Scene();
  const W = 10200, D = 6600, CX = W / 2 * M, CZ = D / 2 * M;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd8d2, 1.7));
  const sun = new THREE.DirectionalLight(0xfff6e8, 1.5); sun.position.set(-6, 12, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -10; sc.right = 10; sc.top = 10; sc.bottom = -10; sc.near = 1; sc.far = 40; sun.shadow.bias = -0.0005;
  sun.target.position.set(CX, 0, CZ); scene.add(sun, sun.target);

  const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o));
  const mWall = mat(0xf6f3ec), mGlass = mat(0x9ec9e6, { transparent: true, opacity: 0.45, roughness: 0.1 }), mGround = mat(0xe6ebe7);
  function box(g, x0, z0, x1, z1, y0, y1, m, cast = true) {
    if (y1 <= y0 || x1 <= x0 || z1 <= z0) return null;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * M, (y1 - y0) * M, (z1 - z0) * M), m);
    mesh.position.set((x0 + x1) / 2 * M, (y0 + y1) / 2 * M, (z0 + z1) / 2 * M);
    mesh.castShadow = cast; mesh.receiveShadow = true; g.add(mesh); return mesh;
  }
  const slab = new THREE.Mesh(new THREE.BoxGeometry((W + 1600) * M, 0.2, (D + 1600) * M), mGround);
  slab.position.set(CX, -0.1, CZ); slab.receiveShadow = true; scene.add(slab);

  const R = [
    { n: '거실', x: 0, z: 0, w: 4500, d: 3600, c: 0xe8cfa3 }, { n: '주방·식당', x: 4500, z: 0, w: 2700, d: 3600, c: 0xe8cfa3 },
    { n: '침실1', x: 7200, z: 0, w: 3000, d: 3600, c: 0xe8cfa3 }, { n: '침실2', x: 0, z: 3600, w: 3300, d: 3000, c: 0xe8cfa3 },
    { n: '현관', x: 3300, z: 3600, w: 1200, d: 3000, c: 0xdfe3e1 }, { n: '욕실', x: 4500, z: 3600, w: 2100, d: 3000, c: 0xdfe3e1 },
    { n: '침실3', x: 6600, z: 3600, w: 3600, d: 3000, c: 0xe8cfa3 }];
  const floorG = new THREE.Group(); scene.add(floorG);
  R.forEach((r, i) => { r.mat = mat(r.c, { roughness: 0.7 }); r.mesh = box(floorG, r.x, r.z, r.x + r.w, r.z + r.d, 0, 40, r.mat, false); r.mesh.userData.i = i; r.area = r.w * r.d / 1e6; });

  let wallG = null, wallH = WH_CUT;
  function seg(g, dir, c, a1, a2, ops = []) {
    const h = wallH, tt = T / 2;
    const P = (a, b, y0, y1, m = mWall) => {
      y1 = Math.min(y1, h); if (y1 <= y0 || b <= a) return;
      dir === 'h' ? box(g, a, c - tt, b, c + tt, y0, y1, m) : box(g, c - tt, a, c + tt, b, y0, y1, m);
    };
    ops = [...ops].sort((p, q) => p.a - q.a); let cur = a1 - tt;
    for (const o of ops) {
      P(cur, o.a, 0, h);
      if (o.t === 'window') { P(o.a, o.b, 0, 900); P(o.a, o.b, 900, 2100, mGlass); P(o.a, o.b, 2100, h); }
      else if (o.t === 'door') { P(o.a, o.b, 2100, h); }
      cur = o.b;
    }
    P(cur, a2 + tt, 0, h);
  }
  const hWall = (g, z, x1, x2, ops) => seg(g, 'h', z, x1, x2, ops);
  const vWall = (g, x, z1, z2, ops) => seg(g, 'v', x, z1, z2, ops);
  function buildWalls() {
    if (wallG) { scene.remove(wallG); wallG.traverse(o => { o.geometry && o.geometry.dispose(); }); }
    wallG = new THREE.Group(); scene.add(wallG);
    hWall(wallG, 0, 0, W, [{ a: 925, b: 3600, t: 'window' }, { a: 7780, b: 9560, t: 'window' }]);
    hWall(wallG, D, 0, W, [{ a: 720, b: 2610, t: 'window' }, { a: 3600, b: 4500, t: 'door' }, { a: 7480, b: 9280, t: 'window' }]);
    vWall(wallG, 0, 0, D); vWall(wallG, W, 0, D);
    hWall(wallG, 3600, 0, W, [{ a: 2200, b: 3130, t: 'door' }, { a: 3300, b: 4500, t: 'gap' }, { a: 5000, b: 5800, t: 'door' }, { a: 7880, b: 8780, t: 'door' }]);
    vWall(wallG, 7200, 0, 3600, [{ a: 2650, b: 3550, t: 'door' }]);
    vWall(wallG, 4500, 0, 570); vWall(wallG, 4500, 2680, 3600);
    vWall(wallG, 3300, 3600, D); vWall(wallG, 4500, 3600, D); vWall(wallG, 6600, 3600, D);
  }
  let fG = null;
  function buildFurn() {
  if (fG) { scene.remove(fG); fG.traverse(o => { o.geometry && o.geometry.dispose(); }); }
  fG = new THREE.Group(); scene.add(fG);
  const cap = wallH === WH_CUT ? 1250 : 1e9;
  const F = (x0, z0, x1, z1, h, c, y0 = 0) => box(fG, x0, z0, x1, z1, y0, y0 === 0 && h > 1500 ? Math.min(h, cap) : h, mat(c));
  // 거실
  F(700, 2450, 3000, 3350, 420, 0xe9e2d4); F(700, 2450, 3000, 2650, 850, 0xe0d8c8); F(1400, 1450, 2500, 2050, 380, 0xc6a374); F(80, 1200, 480, 2500, 520, 0x8b6b4a);
  // 주방·식당
  F(5350, 30, 7140, 650, 900, 0xd2ab78); F(5350, 30, 7140, 650, 930, 0xf7f7f4, 900); F(4560, 60, 5250, 700, 1900, 0xd9dbd9);
  F(5300, 1650, 6700, 2450, 740, 0xcfa670);
  [[5400, 1400], [6100, 1400], [5400, 2500], [6100, 2500]].forEach(([x, z]) => F(x, z, x + 350, z + 200, 450, 0xb08a5a));
  // 침실
  F(8300, 600, 9900, 2650, 450, 0xf1eee8); F(8300, 600, 9900, 800, 1000, 0xc9a678); F(7400, 300, 7950, 1900, 2000, 0xe5e1d8);
  F(200, 4300, 2200, 5800, 450, 0xf1eee8); F(200, 4300, 400, 5800, 1000, 0xc9a678); F(2650, 4900, 3250, 6500, 2000, 0xe5e1d8);
  F(8000, 4600, 10000, 6100, 450, 0xf1eee8); F(9800, 4600, 10000, 6100, 1000, 0xc9a678); F(6700, 4900, 7300, 6500, 2000, 0xe5e1d8);
  // 욕실·현관
  F(4650, 5750, 6450, 6450, 520, 0xffffff); F(5950, 4150, 6450, 4700, 420, 0xffffff); F(4650, 4400, 5150, 5000, 850, 0xe7e7e3);
  F(3350, 4300, 3750, 5500, 1000, 0xcfa670);
  }

  let az = -Math.PI / 4, el = Math.atan(1 / Math.SQRT2), zoom = 1, auto = false, dirty = true, tween = null;
  const aspect = () => host.clientWidth / Math.max(1, host.clientHeight);
  function resize() { renderer.setSize(host.clientWidth, host.clientHeight, false); dirty = true; }
  function placeCam() {
    const a = aspect(); const half = 5.6; // 가로 방향 기준 반폭(m)
    let hw = Math.max(half * 1.55, 0), hh = hw / a;
    if (hh < 5.2) { hh = 5.2; hw = hh * a; }
    cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.zoom = zoom;
    const Rr = 30; cam.position.set(CX + Rr * Math.sin(az) * Math.cos(el), Rr * Math.sin(el), CZ + Rr * Math.cos(az) * Math.cos(el));
    cam.lookAt(CX, 0.6, CZ); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  R.forEach((r, i) => {
    const d = document.createElement('button'); d.className = 'v3l'; d.type = 'button';
    d.innerHTML = '<b>' + r.n + '</b><small>' + r.area.toFixed(1) + '㎡</small>'; d.onclick = () => select(i);
    labelsEl.appendChild(d); r.el = d;
  });
  const vv = new THREE.Vector3();
  function updLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    R.forEach(r => {
      vv.set((r.x + r.w / 2) * M, 0.05, (r.z + r.d / 2) * M).project(cam);
      r.el.style.left = ((vv.x * .5 + .5) * w) + 'px'; r.el.style.top = ((-vv.y * .5 + .5) * h) + 'px';
    });
  }
  let sel = -1;
  function info() {
    if (sel < 0) { infoEl.innerHTML = '<div class="big">10.2 × 6.6 m <span>전체 67.32㎡ (약 20.4평)</span></div><p>방을 누르면 면적과 치수를 볼 수 있어요. 드래그로 회전, 휠·핀치로 확대해 보세요.</p>'; return; }
    const r = R[sel];
    infoEl.innerHTML = '<div class="big">' + r.n + ' <span>' + r.area.toFixed(2) + '㎡ · 약 ' + (r.area / 3.3058).toFixed(1) + '평</span></div><p>가로 ' + r.w.toLocaleString() + ' × 세로 ' + r.d.toLocaleString() + 'mm · 둘레 ' + (2 * (r.w + r.d) / 1000).toFixed(1) + 'm</p>';
  }
  function select(i) {
    sel = (sel === i ? -1 : i);
    R.forEach((r, k) => { r.mat.emissive.setHex(k === sel ? 0x2f7d5e : 0x000000); r.mat.emissiveIntensity = k === sel ? 0.45 : 0; r.el.classList.toggle('on', k === sel); });
    info(); dirty = true;
  }
  info();

  const c0 = renderer.domElement, ptrs = new Map(); let moved = 0, pd = 0;
  const $b = id => document.getElementById(id);
  function setAutoBtn() { $b('v3auto').classList.toggle('on', auto); }
  c0.addEventListener('pointerdown', e => {
    c0.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; auto = false; tween = null; setAutoBtn(); c0.style.cursor = 'grabbing';
    if (ptrs.size === 2) { const [p, q] = [...ptrs.values()]; pd = Math.hypot(p.x - q.x, p.y - q.y); }
  });
  c0.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); az -= dx * 0.0075; el = Math.min(1.5, Math.max(0.2, el + dy * 0.006)); }
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pd) zoom = Math.min(3, Math.max(0.6, zoom * d / pd)); pd = d; moved += 10; }
    dirty = true;
  });
  const up = e => { ptrs.delete(e.pointerId); c0.style.cursor = 'grab'; if (e.type === 'pointerup' && moved < 6 && ptrs.size === 0) pick(e); };
  c0.addEventListener('pointerup', up); c0.addEventListener('pointercancel', up);
  c0.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.min(3, Math.max(0.6, zoom * (e.deltaY < 0 ? 1.1 : 0.91))); dirty = true; }, { passive: false });
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  function pick(e) {
    const b = c0.getBoundingClientRect(); nd.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(nd, cam); const hit = ray.intersectObjects(floorG.children, false)[0]; if (hit) select(hit.object.userData.i);
  }
  function go(a, e) { tween = { a0: az, e0: el, a1: a, e1: e, t: 0 }; auto = false; setAutoBtn(); }
  $b('v3iso').onclick = () => { go(-Math.PI / 4, Math.atan(1 / Math.SQRT2)); zoom = 1; };
  $b('v3top').onclick = () => go(0, 1.5);
  $b('v3rot').onclick = () => go(az - Math.PI / 2, el);
  $b('v3auto').onclick = () => { auto = !auto; setAutoBtn(); dirty = true; };
  $b('v3wall').onclick = function () { wallH = (wallH === WH_CUT ? WH_FULL : WH_CUT); this.textContent = wallH === WH_CUT ? '벽 높이: 낮게' : '벽 높이: 2.4m'; buildWalls(); buildFurn(); dirty = true; };

  buildWalls(); buildFurn(); resize(); addEventListener('resize', resize); new ResizeObserver(resize).observe(host);
  let last = performance.now();
  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (tween) { tween.t = Math.min(1, tween.t + dt / 0.7); const k = 1 - Math.pow(1 - tween.t, 3); az = tween.a0 + (tween.a1 - tween.a0) * k; el = tween.e0 + (tween.e1 - tween.e0) * k; if (tween.t >= 1) tween = null; dirty = true; }
    if (auto) { az += dt * 0.35; dirty = true; }
    if (dirty) { placeCam(); renderer.render(scene, cam); updLabels(); dirty = false; }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
