// Real-time 3D: a phone running the morning list, floating notifications and gold coins.
// Loaded only when the scene scrolls into view.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const W = 640;
const H = 1360;
const FONT = (weight, size) => `${weight} ${size}px Geist, 'Noto Sans Devanagari', system-ui, sans-serif`;
const COLORS = { money: '#d92d20', stock: '#dc8a0c', booking: '#3e63dd', date: '#3e63dd', care: '#3e63dd', sales: '#0f8a5f', task: '#98a2b3' };
const rs = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fit(ctx, text, max) {
  let s = String(text);
  while (ctx.measureText(s).width > max && s.length > 3) s = `${s.slice(0, -2)}…`;
  return s;
}

/* ---------- the phone screen, drawn per frame ---------- */
function drawScreen(ctx, d, beat, t) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  rr(ctx, 0, 0, W, H, 78); ctx.clip();
  const dark = beat === 0;
  ctx.fillStyle = dark ? '#0b1a14' : beat === 2 ? '#efeae2' : '#f4f6f5';
  ctx.fillRect(0, 0, W, H);
  if (dark) {
    const g = ctx.createRadialGradient(W * 0.3, H * 0.2, 40, W * 0.5, H * 0.5, H * 0.8);
    g.addColorStop(0, '#16402f'); g.addColorStop(1, '#07130e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // status bar and camera island
  ctx.fillStyle = dark || beat !== 2 ? (dark ? '#fff' : '#fff') : '#fff';
  ctx.font = FONT(600, 26);
  ctx.fillText(dark ? '9:40' : beat === 3 ? '1:30' : '8:01', 52, 64);
  rr(ctx, W / 2 - 92, 24, 184, 54, 27); ctx.fillStyle = '#000'; ctx.fill();

  if (dark) {
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = FONT(300, 168); ctx.fillText('9:40', W / 2, 380);
    ctx.font = FONT(400, 30); ctx.globalAlpha = 0.75; ctx.fillText('Closing time', W / 2, 430); ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    const a = ease(t * 1.2);
    ctx.globalAlpha = a;
    rr(ctx, 34, 560 + (1 - a) * 40, W - 68, 178, 38); ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fill();
    rr(ctx, 62, 592 + (1 - a) * 40, 64, 64, 16); ctx.fillStyle = '#0f8a5f'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = FONT(600, 27); ctx.fillText(fit(ctx, d.sign, 380), 148, 620 + (1 - a) * 40);
    ctx.font = FONT(400, 25); ctx.globalAlpha = a * 0.85;
    ctx.fillText(`${d.moves.length} things will need you tomorrow.`, 148, 660 + (1 - a) * 40);
    ctx.fillText('Your list will be ready at 8:00.', 148, 696 + (1 - a) * 40);
    ctx.globalAlpha = 1;
    ctx.restore();
    return t < 1.5;
  }

  if (beat === 2) { // WhatsApp-style conversation
    ctx.fillStyle = '#0e6b4f'; ctx.fillRect(0, 0, W, 200);
    ctx.fillStyle = '#fff'; ctx.font = FONT(600, 26); ctx.fillText('8:01', 52, 64);
    rr(ctx, W / 2 - 92, 24, 184, 54, 27); ctx.fillStyle = '#000'; ctx.fill();
    ctx.beginPath(); ctx.arc(108, 146, 34, 0, Math.PI * 2); ctx.fillStyle = '#cde9dd'; ctx.fill();
    ctx.fillStyle = '#0e6b4f'; ctx.font = FONT(600, 30); ctx.textAlign = 'center'; ctx.fillText(d.to[0], 108, 157); ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = FONT(600, 32); ctx.fillText(fit(ctx, d.to, 420), 160, 142);
    ctx.font = FONT(400, 22); ctx.globalAlpha = 0.8; ctx.fillText('online', 160, 174); ctx.globalAlpha = 1;
    const out = ease((t - 0.2) * 2.5);
    if (out > 0) {
      ctx.font = FONT(400, 27);
      const lines = d.message;
      const bw = Math.min(W - 120, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 64);
      const by = 270 + (1 - out) * 30;
      ctx.globalAlpha = out;
      rr(ctx, W - 40 - bw, by, bw, 64 + lines.length * 38, 22); ctx.fillStyle = '#d9fdd3'; ctx.fill();
      ctx.fillStyle = '#103b24'; lines.forEach((l, i) => ctx.fillText(l, W - 40 - bw + 26, by + 50 + i * 38));
      ctx.strokeStyle = t > 1.4 ? '#34b7f1' : '#8696a0'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      const tx = W - 86; const ty = by + 32 + lines.length * 38;
      [0, 10].forEach((o) => { ctx.beginPath(); ctx.moveTo(tx + o, ty); ctx.lineTo(tx + o + 7, ty + 7); ctx.lineTo(tx + o + 20, ty - 8); ctx.stroke(); });
      ctx.globalAlpha = 1;
    }
    const inc = ease((t - 2.1) * 2.5);
    if (inc > 0) {
      ctx.globalAlpha = inc;
      ctx.font = FONT(400, 27);
      const bw = ctx.measureText(d.reply).width + 56;
      rr(ctx, 40, 470 + (1 - inc) * 30, bw, 82, 22); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.fillStyle = '#111b21'; ctx.fillText(d.reply, 66, 520 + (1 - inc) * 30);
      ctx.globalAlpha = 1;
    }
    // composer
    rr(ctx, 30, H - 130, W - 150, 84, 42); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.fillStyle = '#8696a0'; ctx.font = FONT(400, 26); ctx.fillText('Message', 70, H - 78);
    ctx.beginPath(); ctx.arc(W - 72, H - 88, 42, 0, Math.PI * 2); ctx.fillStyle = '#0f8a5f'; ctx.fill();
    ctx.restore();
    return t < 3.2;
  }

  // the app: list (beat 1) or all clear (beat 3)
  const paid = beat === 3;
  ctx.fillStyle = '#0e6b4f'; ctx.fillRect(0, 0, W, 340);
  ctx.fillStyle = '#fff'; ctx.font = FONT(600, 26); ctx.fillText(paid ? '1:30' : '8:01', 52, 64);
  rr(ctx, W / 2 - 92, 24, 184, 54, 27); ctx.fillStyle = '#000'; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.font = FONT(500, 26); ctx.fillText(fit(ctx, d.sign, 520), 52, 152);
  ctx.fillStyle = '#fff'; ctx.font = FONT(600, 50);
  ctx.fillText(paid ? 'All clear' : d.total ? `${rs(d.total)} to collect` : `${d.moves.length} to do today`, 52, 220);
  rr(ctx, 52, 260, W - 104, 12, 6); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill();
  const share = paid ? ease(t * 1.2) : 0;
  if (share > 0) { rr(ctx, 52, 260, (W - 104) * share, 12, 6); ctx.fillStyle = '#6ee7b7'; ctx.fill(); }
  if (paid) {
    const b = ease((t - 0.2) * 2);
    ctx.globalAlpha = b;
    rr(ctx, 32, 370 - (1 - b) * 40, W - 64, 120, 28); ctx.fillStyle = '#dcfae6'; ctx.fill();
    ctx.beginPath(); ctx.arc(92, 430 - (1 - b) * 40, 26, 0, Math.PI * 2); ctx.fillStyle = '#0f8a5f'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(80, 431 - (1 - b) * 40); ctx.lineTo(89, 440 - (1 - b) * 40); ctx.lineTo(105, 420 - (1 - b) * 40); ctx.stroke();
    ctx.fillStyle = '#05603a'; ctx.font = FONT(600, 28);
    ctx.fillText(d.total ? `${rs(d.total)} received by UPI` : 'Confirmed by WhatsApp', 136, 422 - (1 - b) * 40);
    ctx.font = FONT(400, 23); ctx.fillText(d.total ? `From ${d.to}, just now` : `${d.to} replied, just now`, 136, 456 - (1 - b) * 40);
    ctx.globalAlpha = 1;
  }
  d.moves.forEach((m, i) => {
    const y = (paid ? 520 : 380) + i * 226;
    const a = paid ? 1 : ease(t * 2.4 - i * 0.45);
    if (a <= 0) return;
    const x = (1 - a) * 140;
    ctx.globalAlpha = a * (paid ? 0.55 : 1);
    ctx.save(); ctx.shadowColor = 'rgba(16,24,40,0.10)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
    rr(ctx, 32 + x, y, W - 64, 200, 28); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
    rr(ctx, 56 + x, y + 32, 10, 136, 5); ctx.fillStyle = COLORS[m.kind] || '#0f8a5f'; ctx.fill();
    ctx.fillStyle = '#101828'; ctx.font = FONT(600, 29);
    ctx.fillText(fit(ctx, m.title, m.amount ? 330 : 470), 90 + x, y + 70);
    ctx.fillStyle = '#667085'; ctx.font = FONT(400, 24); ctx.fillText(fit(ctx, m.why, 450), 90 + x, y + 108);
    if (m.amount) { ctx.fillStyle = '#d92d20'; ctx.font = FONT(600, 28); ctx.textAlign = 'right'; ctx.fillText(rs(m.amount), W - 60 + x, y + 70); ctx.textAlign = 'left'; }
    if (paid) {
      ctx.strokeStyle = '#98a2b3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(90, y + 60); ctx.lineTo(90 + Math.min(ctx.measureText(m.title).width + 60, 440), y + 60); ctx.stroke();
    } else {
      rr(ctx, 90 + x, y + 132, 168, 46, 23); ctx.fillStyle = i === 0 ? '#128c4a' : '#eef2f1'; ctx.fill();
      ctx.fillStyle = i === 0 ? '#fff' : '#344054'; ctx.font = FONT(600, 22); ctx.fillText(i === 0 ? 'WhatsApp' : 'Open', 124 + x, y + 163);
      rr(ctx, 272 + x, y + 132, 110, 46, 23); ctx.strokeStyle = '#d0d5dd'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#344054'; ctx.fillText('Done', 300 + x, y + 163);
    }
    ctx.globalAlpha = 1;
  });
  // tab bar
  ctx.fillStyle = '#fff'; ctx.fillRect(0, H - 120, W, 120);
  ctx.fillStyle = '#e4e7ec'; ctx.fillRect(0, H - 120, W, 2);
  ['Today', 'Inbox', 'Bills', 'Menu'].forEach((label, i) => {
    ctx.fillStyle = i === 0 ? '#0f8a5f' : '#98a2b3'; ctx.font = FONT(600, 21); ctx.textAlign = 'center';
    ctx.fillText(label, 80 + i * 160, H - 52);
    rr(ctx, 64 + i * 160, H - 100, 32, 26, 8); ctx.fill();
  });
  ctx.textAlign = 'left';
  ctx.restore();
  return t < 2.8;
}

/* ---------- small floating notification cards ---------- */
function cardTexture(title, body, color) {
  const c = document.createElement('canvas'); c.width = 620; c.height = 190;
  const ctx = c.getContext('2d');
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
  rr(ctx, 20, 14, 580, 150, 34); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
  rr(ctx, 46, 44, 90, 90, 22); ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(70, 90); ctx.lineTo(86, 106); ctx.lineTo(114, 74); ctx.stroke();
  ctx.fillStyle = '#101828'; ctx.font = FONT(600, 32); ctx.fillText(fit(ctx, title, 420), 160, 82);
  ctx.fillStyle = '#667085'; ctx.font = FONT(400, 27); ctx.fillText(fit(ctx, body, 420), 160, 124);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

function coinFace() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(100, 90, 20, 128, 128, 128);
  g.addColorStop(0, '#ffe7a3'); g.addColorStop(0.6, '#e2ad44'); g.addColorStop(1, '#b07d1e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(120,80,10,0.55)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(128, 128, 104, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 136px Geist, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,240,200,0.75)'; ctx.fillText('₹', 124, 132);
  ctx.fillStyle = '#8a5a07'; ctx.fillText('₹', 128, 136);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScene(container, data) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, -0.2, 13);

  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(4, 7, 6); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ff5cf, 1.2); rim.position.set(-6, 3, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xe6fff4, 0x0b2a1f, 0.5));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.32 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -2.4; ground.receiveShadow = true;
  scene.add(ground);

  // phone
  const phone = new THREE.Group();
  scene.add(phone);
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.24, 4.56, 0.28, 10, 0.36), new THREE.MeshPhysicalMaterial({ color: 0x1d2329, metalness: 0.8, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }));
  body.castShadow = true;
  phone.add(body);
  const glass = new THREE.Mesh(new RoundedBoxGeometry(2.1, 4.42, 0.02, 6, 0.3), new THREE.MeshPhysicalMaterial({ color: 0x030405, roughness: 0.04, clearcoat: 1 }));
  glass.position.z = 0.135; phone.add(glass);
  [[0.42, 1.0], [0.62, 0.45], [0.62, -0.25]].forEach(([h, y], i) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.05, h, 0.1, 3, 0.02), body.material);
    b.position.set(i ? -1.13 : 1.13, y, 0); phone.add(b);
  });
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = W; screenCanvas.height = H;
  const sctx = screenCanvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 1.98 * H / W), new THREE.MeshBasicMaterial({ map: screenTex, transparent: true, toneMapped: false }));
  screen.position.z = 0.148; phone.add(screen);

  // floating notifications
  const cards = data.cards.map(([title, body, color], i) => {
    const mat = new THREE.MeshBasicMaterial({ map: cardTexture(title, body, color), transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.705), mat);
    mesh.userData = { home: [[-2.15, 1.35, 0.9], [2.05, -0.55, 1.2], [2.05, 1.55, 0.6]][i], beat: [1, 2, 3][i] };
    scene.add(mesh);
    return mesh;
  });

  // coins
  const face = coinFace();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.26 });
  const faceMat = new THREE.MeshStandardMaterial({ map: face, metalness: 0.9, roughness: 0.32 });
  const coinGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.075, 72);
  const coins = Array.from({ length: 9 }, (_, i) => {
    const c = new THREE.Mesh(coinGeo, [gold, faceMat, faceMat]);
    c.castShadow = true; c.visible = false;
    c.userData.stack = new THREE.Vector3(-1.95 + (i > 5 ? 0.55 : 0), -2.36 + 0.04 + (i > 5 ? i - 6 : i) * 0.078, 1.0);
    scene.add(c);
    return c;
  });
  const from = new THREE.Vector3(3.2, 3.2, 1.6);
  const ctrl = new THREE.Vector3(0.6, 4.2, 2.4);
  const bez = (a, b, c, t) => a.clone().multiplyScalar((1 - t) ** 2).add(b.clone().multiplyScalar(2 * (1 - t) * t)).add(c.clone().multiplyScalar(t * t));

  let beat = 0; let beatStart = performance.now(); let active = true; let raf = 0;
  const pointer = { x: 0, y: 0 }; const look = { x: 0, y: 0 };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w / h < 1 ? 11.6 : 10.4;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  const move = (e) => { const r = container.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width - 0.5; pointer.y = (e.clientY - r.top) / r.height - 0.5; };
  container.addEventListener('pointermove', move);

  let dirty = true;
  function frame(now) {
    raf = active ? requestAnimationFrame(frame) : 0;
    const t = still ? 10 : (now - beatStart) / 1000;
    const time = now / 1000;
    if (dirty || drawScreen.lastBeat !== beat || t < 3.6) {
      drawScreen(sctx, data, beat, t);
      screenTex.needsUpdate = true;
      drawScreen.lastBeat = beat; dirty = false;
    }
    const k = Math.min(1, camera.aspect / 1.25);
    look.x += (pointer.x - look.x) * 0.06; look.y += (pointer.y - look.y) * 0.06;
    phone.rotation.y = -0.32 + (still ? 0 : Math.sin(time * 0.5) * 0.06) + look.x * 0.5;
    phone.rotation.x = -0.04 + look.y * 0.25;
    phone.position.y = still ? 0 : Math.sin(time * 0.9) * 0.06;
    cards.forEach((m, i) => {
      const on = m.userData.beat === beat;
      const mat = m.material;
      mat.opacity += ((on ? 1 : 0) - mat.opacity) * 0.08;
      const [hx, hy, hz] = m.userData.home;
      m.position.set(hx * k + look.x * 0.4, hy + (still ? 0 : Math.sin(time * 1.1 + i * 2) * 0.08) + (on ? 0 : -0.3) * (1 - mat.opacity), hz);
      m.lookAt(camera.position.x * 0.3, camera.position.y, camera.position.z);
      m.visible = mat.opacity > 0.01;
    });
    coins.forEach((c, i) => {
      if (beat !== 3) { c.visible = false; return; }
      const p = Math.min(1, Math.max(0, (t - 0.5 - i * 0.2) / 0.9));
      c.visible = p > 0;
      if (!c.visible) return;
      const e = ease(p);
      const to = c.userData.stack.clone(); to.x *= k;
      c.position.copy(bez(from, ctrl, to, e));
      c.rotation.set((1 - e) * Math.PI * 5, (1 - e) * 2, (1 - e) * 1.5);
    });
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    setBeat(i) { beat = i; beatStart = performance.now(); dirty = true; },
    setActive(on) { if (on === active) return; active = on; if (on && !raf) raf = requestAnimationFrame(frame); },
    dispose() {
      active = false; cancelAnimationFrame(raf); ro.disconnect(); container.removeEventListener('pointermove', move);
      scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
      pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}
