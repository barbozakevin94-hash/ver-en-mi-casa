// El cielo en celulares chicos, medianos y grandes: la cota de abajo nunca queda detrás del botón y la de alto entra.
// Contra wrangler dev en :8787. Uso: node pruebas/prueba-cotas.mjs
// ¿La cota de abajo queda arriba del botón y la de alto entra en pantalla, en distintos tamaños de celular?
import { createRequire } from 'module';
const require = createRequire(process.env.PLAYWRIGHT_DIR || '/opt/npm-tools/node_modules/');
const { webkit, chromium, devices } = require('playwright');
const ok = (c, m) => console.log((c ? 'OK   ' : 'FALLA') + ' ' + m);
const b = await webkit.launch(); const bc = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const [n, nav, d] of [['iPhone SE', b, devices['iPhone SE']], ['iPhone 13 (Safari)', b, devices['iPhone 13']], ['iPhone 15 Pro Max', b, devices['iPhone 15 Pro Max']], ['Android chico 360×640', bc, { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['Android alto 412×915', bc, devices['Pixel 7']], ['iPad', b, devices['iPad (gen 7)']], ['Compu 1366×768', bc, { viewport: { width: 1366, height: 768 } }]]) {
  const ctx = await nav.newContext(d); const p = await ctx.newPage(); await p.route(/posthog/, r => r.abort());
  await p.goto('http://127.0.0.1:8787/', { waitUntil: 'load' }); await p.waitForTimeout(3500);
  for (const k of ['sillon', 'rack', 'estante']) {
    if (k !== 'sillon') { await p.click(`[data-demo=${k}]`); await p.waitForTimeout(2200); }
    const r = await p.evaluate(() => {
      const R = (id) => document.getElementById(id).getBoundingClientRect(), vac = document.getElementById('vacia').getBoundingClientRect();
      const an = R('pillAncho'), al = R('pillAlto'), cta = document.querySelector('.demoCta').getBoundingClientRect(), ob = R('escenaObj');
      return { anchoSobreBoton: an.bottom <= cta.top + 1, altoAdentro: al.right <= vac.right && al.left >= vac.left, objAdentro: ob.left >= vac.left - 1 && ob.right <= vac.right + 1 && ob.top >= vac.top, h: Math.round(vac.height), w: Math.round(vac.width) };
    });
    ok(r.anchoSobreBoton && r.altoAdentro && r.objAdentro, `${n} ${k} (visor ${r.w}×${r.h}): cota de abajo sobre el botón ${r.anchoSobreBoton}, cota de alto adentro ${r.altoAdentro}, objeto adentro ${r.objAdentro}`);
  }
  if (n === 'iPhone 13 (Safari)') { await p.click('[data-demo=sillon]'); await p.waitForTimeout(2200);  }
  await ctx.close();
}
await b.close(); await bc.close();
