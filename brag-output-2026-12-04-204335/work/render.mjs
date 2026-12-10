// Drives the system Chrome over the DevTools protocol: render(t) then screenshot, one frame at a time.
// usage: node render.mjs stills 0.5,3.2,...   |   node render.mjs frames
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9337;
const [mode, list] = process.argv.slice(2);
const FPS = 30, DUR = 22;

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(here, 'chrome-profile')}`, '--allow-file-access-from-files', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (m) => m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: pathToFileURL(path.join(here, 'video.html')).href });
for (let i = 0; i < 100; i++) { await sleep(100); try { if (await evaluate('window.ready && window.ready.then(()=>true)')) break; } catch {} }
await evaluate('document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status==="loaded").length)').then((n) => console.log('fonts loaded', n));

const shot = async (t, file) => {
  await evaluate(`render(${t}); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } });
  writeFileSync(file, Buffer.from(data, 'base64'));
};

if (mode === 'stills') {
  const dir = path.join(here, 'stills'); mkdirSync(dir, { recursive: true });
  for (const t of list.split(',').map(Number)) await shot(t, path.join(dir, `t${t.toFixed(3)}.png`));
} else {
  const dir = path.join(here, 'frames'); mkdirSync(dir, { recursive: true });
  const n = FPS * DUR;
  for (let f = 0; f < n; f++) { await shot(f / FPS, path.join(dir, `f${String(f).padStart(4, '0')}.png`)); if (f % 60 === 0) console.log('frame', f); }
}
ws.close(); chrome.kill();
console.log('done');
