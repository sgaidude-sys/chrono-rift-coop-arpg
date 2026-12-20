// Records the Cine Pilot to an MP4 (frame-stepped, so it is smooth whatever the machine).
// Usage: node tools/cine_pilot/capture.cjs [id] [cls] [fps] [width] [height]   (needs the local server on :3000)
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require(path.join(__dirname, 'node_modules', 'playwright-core'));

const id = process.argv[2] || 'last_time';
if(!/^[a-z_]+$/.test(id))throw Error('invalid scene id');
const cls = process.argv[3] || 'vanguard';
const fps = +(process.argv[4] || 30);
const W = +(process.argv[5] || 1280), H = +(process.argv[6] || 720);
const scratch = fs.mkdtempSync(path.join(process.env.CINE_SCRATCH || require('os').tmpdir(), 'cine-frames-'));
const outDir = path.join(__dirname, 'out');

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 200)); });
  await page.goto(`http://localhost:3000/cine.html?id=${id}&notrack&here=0&room=TEST-COVE&capture=1&cls=${cls}`);
  await page.waitForFunction(() => window.CR_CINE && window.CR_CINE.ready, null, { timeout: 90000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  const END = await page.evaluate(() => window.CR_CINE.END);
  const n = process.env.CINE_MAX ? +process.env.CINE_MAX : Math.ceil(END * fps);
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await page.evaluate((dt) => window.CR_CINE.step(dt), 1 / fps);
    await page.screenshot({ path: path.join(scratch, String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    if (i % (fps * 5) === 0) console.log(`frame ${i}/${n}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  console.log('rendering soundtrack…');
  const b64 = await page.evaluate(() => window.CR_CINE.renderAudio());
  fs.writeFileSync(path.join(scratch, 'audio.wav'), Buffer.from(b64, 'base64'));
  await browser.close();
  const out = path.join(outDir, `${id}_${cls}.mp4`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(scratch, '%05d.jpg'), '-i', path.join(scratch, 'audio.wav'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
  console.log('saved', out);
})().catch((e) => { console.error(e); process.exit(1); });
