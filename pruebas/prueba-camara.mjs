// «Cámara de una»: con una cámara 3D simulada (Android/WebXR) verifica que «Ver en mi casa» la abra en el mismo toque.
// Contra wrangler dev en :8787. Uso: node pruebas/prueba-camara.mjs
import { createRequire } from 'module';
// Playwright del proyecto o el instalado en el sistema
const require = createRequire(process.env.PLAYWRIGHT_DIR || '/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
await ctx.addInitScript(() => {
  window.__xr = [];
  class XRSession {} XRSession.prototype.requestHitTestSource = function () {};
  window.XRSession = XRSession;
  Object.defineProperty(navigator, 'xr', { configurable: true, value: {
    isSessionSupported: async () => true,
    requestSession: () => { window.__xr.push({ t: performance.now(), activa: navigator.userActivation.isActive, src: document.getElementById('mv').src }); return Promise.reject(new Error('cámara simulada')); },
    addEventListener() {}, removeEventListener() {},
  } });
});
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message));
await p.route(/posthog/, r => r.abort());
const ok = (c, m) => console.log((c ? 'OK   ' : 'FALLA') + ' ' + m);
await p.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await p.waitForTimeout(4500);
let e = await p.evaluate(() => { const mv = document.getElementById('mv'); return { vacio: document.getElementById('visor').classList.contains('vacio'), src: !!mv.src, loaded: mv.loaded, ar: mv.canActivateAR, btn: document.getElementById('demoProbar').textContent }; });
ok(e.vacio && e.src && e.loaded && e.ar, `con el cielo a la vista, el sillón ya está armado y la cámara disponible ${JSON.stringify(e)}`);
ok(e.btn.trim() === 'Ver en mi casa', 'el botón dice «Ver en mi casa» (con ícono)');
const src0 = await p.evaluate(() => document.getElementById('mv').src);
const t0 = await p.evaluate(() => performance.now());
await p.click('#demoProbar'); await p.waitForTimeout(300);
let xr = await p.evaluate(() => window.__xr);
ok(xr.length === 1 && xr[0].activa && xr[0].t - t0 < 300, `un toque → pide la cámara al instante (${xr.length ? Math.round(xr[0].t - t0) + ' ms, toque activo: ' + xr[0].activa : 'no se pidió'})`);
await p.waitForTimeout(1500);
e = await p.evaluate(() => ({ src: document.getElementById('mv').src, vacio: document.getElementById('visor').classList.contains('vacio'), modo: document.getElementById('modoMedidas').getAttribute('aria-pressed'), ficha: document.getElementById('medidaGrande').innerText, ar: document.getElementById('arBtn').getAttribute('aria-disabled') }));
ok(e.src === src0, 'no se recarga el modelo después (la cámara no se corta)');
ok(!e.vacio && e.modo === 'true' && e.ficha.includes('190 × 85 × 80') && e.ar === null, 'al salir de la cámara queda el sillón en 3D con sus medidas y el botón activo');
// Rack (página nueva: la cámara simulada falla a propósito y model-viewer no reintenta en la misma página)
const pB = await ctx.newPage(); await pB.route(/posthog/, r => r.abort());
await pB.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await pB.waitForTimeout(3000);
await pB.click('[data-demo=rack]'); await pB.waitForTimeout(2500);
await pB.evaluate(() => { window.__xr = []; window.__t = performance.now(); });
await pB.click('#demoProbar'); await pB.waitForTimeout(300);
xr = await pB.evaluate(() => window.__xr.map(x => ({ ms: Math.round(x.t - window.__t), activa: x.activa })));
ok(xr.length === 1 && xr[0].activa && xr[0].ms < 300, `Rack de TV: un toque → cámara (${JSON.stringify(xr)})`);
await pB.waitForTimeout(1200);
ok((await pB.innerText('#medidaGrande')).includes('160 × 40 × 50'), 'queda el rack con 160 × 40 × 50 cm');
// Heladera de la lista (no estaba armada): se arma y se abre apenas carga, dentro del toque
const pC = await ctx.newPage(); await pC.route(/posthog/, r => r.abort());
await pC.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await pC.waitForTimeout(3000);
await pC.locator('[data-caja=Heladera]').scrollIntoViewIfNeeded();
await pC.evaluate(() => { window.__xr = []; window.__t = performance.now(); });
await pC.click('[data-caja=Heladera]'); await pC.waitForTimeout(3000);
xr = await pC.evaluate(() => window.__xr.map(x => ({ ms: Math.round(x.t - window.__t), activa: x.activa })));
ok(xr.length === 1 && xr[0].activa, `Heladera (de la lista): se arma y abre la cámara en ${xr[0]?.ms} ms, todavía dentro del toque`);
// Cambiar de objeto y tocar enseguida (antes de que termine de armarse): se abre apenas carga
const pD = await ctx.newPage(); await pD.route(/posthog/, r => r.abort());
await pD.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await pD.waitForTimeout(3000);
await pD.evaluate(() => { window.__xr = []; });
await pD.click('[data-demo=estante]'); await pD.click('#demoProbar'); await pD.waitForTimeout(2500);
let d = await pD.evaluate(() => ({ xr: window.__xr.length, activa: window.__xr[0]?.activa, vacio: document.getElementById('visor').classList.contains('vacio'), ficha: document.getElementById('medidaGrande').innerText }));
ok(d.xr === 1 && d.activa && !d.vacio && d.ficha.includes('90 × 35 × 180'), `tocar enseguida después de cambiar a Estantería: abre la cámara igual ${JSON.stringify(d)}`);
// Barra de abajo: con el cielo, bajando por la página, abre la cámara con el objeto del cielo
const pE = await ctx.newPage(); await pE.route(/posthog/, r => r.abort());
await pE.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await pE.waitForTimeout(3000);
await pE.evaluate(() => { window.__xr = []; window.scrollTo(0, 1600); }); await pE.waitForTimeout(800);
const barra = await pE.evaluate(() => ({ hidden: document.getElementById('barraAR').hidden, txt: document.getElementById('barraAR').innerText.replace(/\n/g, ' · ') }));
ok(!barra.hidden && barra.txt.includes('Sillón'), `bajando, aparece la barra «Ver en mi casa» con el sillón (${barra.txt})`);
await pE.click('#barraBtn'); await pE.waitForTimeout(400);
d = await pE.evaluate(() => ({ xr: window.__xr.length, activa: window.__xr[0]?.activa }));
ok(d.xr === 1 && d.activa, 'la barra abre la cámara en un toque');
console.log('errores:', errs.join(' | ') || 'ninguno');
// Computadora: sin cambios
const c2 = await b.newContext({ viewport: { width: 1366, height: 860 } }); const p2 = await c2.newPage(); await p2.route(/posthog/, r => r.abort());
await p2.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await p2.waitForTimeout(2500);
const dPc = await p2.evaluate(() => ({ btn: document.getElementById('demoProbar').textContent.trim(), src: !!document.getElementById('mv').src }));
ok(dPc.btn === 'Probarlo en mi casa' && !dPc.src, 'en la compu no arma nada de antemano y el botón sigue igual');
await b.close();
