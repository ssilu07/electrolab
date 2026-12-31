// node render.cjs <buildDir> <outDir> stills t1 t2 ...   |   node render.cjs <buildDir> <outDir> range <fps> <part> <parts>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const [, , dir, out, mode, ...a] = process.argv; fs.mkdirSync(out, { recursive: true });
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url === '/' ? 'index.html' : q.url)); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': f.endsWith('html') ? 'text/html' : f.endsWith('js') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 540, height: 960 } });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600))); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(`http://localhost:${srv.address().port}/`); const D = await p.evaluate(() => window.boot());
  const save = async (t, f) => fs.writeFileSync(f, Buffer.from((await p.evaluate((t) => window.shot(t), t)).split(',')[1], 'base64'));
  if (mode === 'stills') for (const t of a) { const s = Date.now(); await save(+t, `${out}/s_${(+t).toFixed(2).padStart(5, '0')}.jpg`); console.log(t, Date.now() - s, 'ms'); }
  else { const [fps, part, parts] = a.map(Number), N = Math.round(D * fps); for (let i = part; i < N; i += parts) { const f = `${out}/f_${String(i).padStart(5, '0')}.jpg`; if (!fs.existsSync(f)) await save(i / fps, f); } }
  await b.close(); srv.close();
})();
