// Glossy 3D objects rendered once in the browser and cached as images.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let kit;
const cache = new Map();
const SIZE = 360;

function setup() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(4.2, 3.4, 6.2);
  camera.lookAt(0, 0, 0);
  return { renderer, env, camera };
}

const glossy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, ...extra });
const metal = (color) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.25 });

function shapeFrom(points, curve = 0.18) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelThickness: curve, bevelSize: curve, bevelSegments: 8, curveSegments: 24 });
}

const BUILD = {
  phone: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(1.5, 2.9, 0.22, 8, 0.24), metal(0x2a3138)));
    const s = new THREE.Mesh(new RoundedBoxGeometry(1.34, 2.72, 0.04, 6, 0.18), glossy(0x0f8a5f, { emissive: 0x0a5a3e, emissiveIntensity: 0.35 }));
    s.position.z = 0.11; g.add(s);
    [0.7, 0.2, -0.3].forEach((y, i) => { const r = new THREE.Mesh(new RoundedBoxGeometry(i ? 1.0 : 1.08, 0.3, 0.05, 4, 0.08), glossy(0xffffff)); r.position.set(0, y, 0.15); g.add(r); });
    g.rotation.set(-0.15, 0.45, 0.08);
    return g;
  },
  coins: () => {
    const g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(0.75, 0.75, 0.16, 64);
    const m = metal(0xdaa543);
    for (let i = 0; i < 4; i += 1) { const c = new THREE.Mesh(geo, m); c.position.set(i % 2 ? 0.05 : -0.04, -0.6 + i * 0.17, 0); g.add(c); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const x = c.getContext('2d');
    const grad = x.createRadialGradient(100, 90, 20, 128, 128, 128); grad.addColorStop(0, '#ffe7a3'); grad.addColorStop(0.6, '#e2ad44'); grad.addColorStop(1, '#b07d1e');
    x.fillStyle = grad; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(120,80,10,0.55)'; x.lineWidth = 8; x.beginPath(); x.arc(128, 128, 104, 0, Math.PI * 2); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 140px Geist, system-ui, sans-serif'; x.fillStyle = '#8a5a07'; x.fillText('₹', 128, 136);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.85, roughness: 0.3 });
    const front = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 72), [m, face, face]);
    front.position.set(0.95, 0.05, 0.75); front.rotation.set(Math.PI / 2, 0, 0.12); front.rotateZ(0);
    g.add(front);
    g.rotation.y = -0.35;
    return g;
  },
  parcel: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(1.9, 1.4, 1.5, 6, 0.12), new THREE.MeshPhysicalMaterial({ color: 0xc8955a, roughness: 0.55, clearcoat: 0.3 })));
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.43, 1.53), glossy(0x0f8a5f));
    g.add(tape);
    g.rotation.y = 0.2;
    return g;
  },
  chat: () => {
    const g = new THREE.Group();
    const b = shapeFrom([[-1, -0.55], [-0.55, -0.55], [-0.9, -1.05], [-0.15, -0.55], [1, -0.55], [1, 0.8], [-1, 0.8]], 0.22);
    b.center();
    g.add(new THREE.Mesh(b, glossy(0x0f8a5f)));
    [-0.45, 0, 0.45].forEach((x) => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 16), glossy(0xffffff)); d.position.set(x, 0.12, 0.42); g.add(d); });
    g.rotation.set(-0.1, 0.35, 0);
    return g;
  },
  shield: () => {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(0, 1.25); s.quadraticCurveTo(0.6, 1.0, 1.05, 1.0); s.lineTo(1.05, 0.1);
    s.quadraticCurveTo(1.0, -0.9, 0, -1.35); s.quadraticCurveTo(-1.0, -0.9, -1.05, 0.1); s.lineTo(-1.05, 1.0); s.quadraticCurveTo(-0.6, 1.0, 0, 1.25);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.14, bevelSegments: 8, curveSegments: 32 });
    geo.center();
    g.add(new THREE.Mesh(geo, glossy(0x0f8a5f)));
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.45, 0.05, 0.4), new THREE.Vector3(-0.1, -0.3, 0.4), new THREE.Vector3(0.5, 0.4, 0.4)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.11, 16), glossy(0xffffff)));
    g.rotation.set(-0.1, 0.35, 0);
    return g;
  },
  calendar: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(2, 1.9, 0.34, 6, 0.16), glossy(0xf8f6f0)));
    const top = new THREE.Mesh(new RoundedBoxGeometry(2, 0.5, 0.36, 6, 0.16), glossy(0x0f8a5f)); top.position.y = 0.7; g.add(top);
    [-0.5, 0.5].forEach((x) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 16, 32), metal(0xc9ced6)); r.position.set(x, 1.0, 0.05); g.add(r); });
    for (let i = 0; i < 6; i += 1) { const d = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.26, 0.06, 3, 0.05), glossy(i === 4 ? 0xdaa543 : 0xd7ddd9)); d.position.set(-0.55 + (i % 3) * 0.55, 0.05 - Math.floor(i / 3) * 0.45, 0.19); g.add(d); }
    g.rotation.set(-0.1, 0.4, 0);
    return g;
  },
};

/** Returns a PNG data URL of the object, rendered once. */
export function renderObject(kind) {
  if (cache.has(kind)) return cache.get(kind);
  kit ||= setup();
  const scene = new THREE.Scene();
  scene.environment = kit.env;
  const key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(3, 5, 4); scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const obj = BUILD[kind]();
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()).length();
  obj.position.sub(box.getCenter(new THREE.Vector3()));
  obj.scale.setScalar(3.1 / size);
  scene.add(obj);
  kit.renderer.render(scene, kit.camera);
  const url = kit.renderer.domElement.toDataURL('image/png');
  scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose?.()); });
  cache.set(kind, url);
  return url;
}
