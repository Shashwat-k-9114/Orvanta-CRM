// node render.mjs stills 0.5,1.2,...   |   node render.mjs frames
import { chromium } from 'file:///C:/Users/kashy/AppData/Local/Temp/claude/0986fbf76975ddf7/e8e5928a-61b5-4706-ab7d-05a64f2d6e93/scratchpad/tools/node_modules/playwright-core/index.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const here = fileURLToPath(new URL('.', import.meta.url));
const [mode, list] = process.argv.slice(2);
const FPS = 30, DUR = 23;
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await p.goto(pathToFileURL(here + 'video.html').href, { waitUntil: 'networkidle' });
await p.evaluate(() => window.ready);
if (mode === 'stills') {
  mkdirSync(here + 'stills', { recursive: true });
  for (const t of list.split(',').map(Number)) {
    await p.evaluate((t) => window.render(t), t);
    await p.screenshot({ path: `${here}stills/t${t.toFixed(2)}.jpg`, quality: 85, type: 'jpeg' });
  }
} else {
  mkdirSync(here + 'frames', { recursive: true });
  for (let f = 0; f < FPS * DUR; f++) {
    await p.evaluate((t) => window.render(t), f / FPS);
    await p.screenshot({ path: `${here}frames/f${String(f).padStart(4, '0')}.jpg`, quality: 93, type: 'jpeg' });
    if (f % 90 === 0) console.log('frame', f);
  }
}
await b.close();
