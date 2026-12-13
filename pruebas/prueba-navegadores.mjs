// Pruebas en celulares: Safari (WebKit) y Chrome como iPhone, iPad, Android, apps (Instagram, WhatsApp, Facebook) y navegadores viejos.
// Contra wrangler dev en :8787. Uso: node pruebas/prueba-navegadores.mjs
// La app en Safari (WebKit) y Chrome como distintos celulares, apps y navegadores viejos.
import { createRequire } from 'module';
// Playwright del proyecto o el instalado en el sistema
const require = createRequire(process.env.PLAYWRIGHT_DIR || '/opt/npm-tools/node_modules/');
const { webkit, chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8787/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) process.exitCode = 1; };
const IOS = (extra) => `Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${extra}`;
const AND = (extra) => `Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) ${extra}`;
const casos = [
  ['iPhone Safari', webkit, devices['iPhone 13'], null, null],
  ['iPhone Chrome', webkit, devices['iPhone 13'], IOS('CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'), null],
  ['iPhone dentro de Instagram', webkit, devices['iPhone 13'], IOS('Mobile/15E148 Instagram 321.0.0.32.111 (iPhone14,5; iOS 17_4; es_UY)'), 'app'],
  ['iPhone dentro de WhatsApp', webkit, devices['iPhone 13'], IOS('Mobile/15E148 WhatsApp/24.1.0'), 'app'],
  ['iPhone Firefox', webkit, devices['iPhone 13'], IOS('FxiOS/131.0 Mobile/15E148 Safari/605.1.15'), 'navegador'],
  ['iPad Safari', webkit, devices['iPad (gen 7)'], null, null],
  ['Android Chrome (Samsung A53)', chromium, devices['Galaxy S9+'], AND('Chrome/131.0.0.0 Mobile Safari/537.36'), null],
  ['Android dentro de Instagram', chromium, devices['Galaxy S9+'], AND('Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 321.0.0.32.111 Android'), 'app'],
  ['Android dentro de Facebook', chromium, devices['Galaxy S9+'], 'Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0]', 'app'],
  ['Huawei (navegador propio)', chromium, devices['Galaxy S9+'], AND('Chrome/114.0.0.0 HuaweiBrowser/14.0.4 Mobile Safari/537.36'), null],
  ['Compu Safari (Mac)', webkit, devices['Desktop Safari'], null, null],
];
const sinFunciones = () => { delete Object.hasOwn; delete window.structuredClone; delete Array.prototype.at; delete window.ResizeObserver; };
for (const [nombre, tipo, disp, ua, salidaEsperada] of casos) {
  const b = await tipo.launch(tipo === chromium ? { executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] } : {});
  const ctx = await b.newContext({ ...disp, ...(ua ? { userAgent: ua } : {}) });
  // Celular viejo: sin Object.hasOwn, structuredClone, Array.at ni ResizeObserver (iOS 15.0–15.3, Chrome < 93)
  if (nombre.startsWith('Huawei') || nombre === 'iPhone Safari') await ctx.addInitScript(sinFunciones);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/posthog|Failed to load resource/i.test(m.text())) errs.push(m.text().slice(0, 160)); });
  await p.route(/posthog|i\.posthog\.com/, (r) => r.abort());
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(5000);
  const e = await p.evaluate(() => {
    const cs = (s, k) => { const el = document.querySelector(s); return el ? getComputedStyle(el)[k] : null; };
    const esc = document.getElementById('escena').getBoundingClientRect(), vac = document.getElementById('vacia').getBoundingClientRect();
    const obj = document.getElementById('escenaObj').getBoundingClientRect();
    return {
      vacio: document.getElementById('visor').classList.contains('vacio'),
      app: !!window.customElements.get('model-viewer') && document.getElementById('modos').querySelectorAll('[aria-pressed=true]').length === 1,
      cielo: getComputedStyle(document.querySelector('.fondo')).opacity, escenaAncho: Math.round(esc.width), visorAncho: Math.round(vac.width),
      objetoDentro: obj.left >= vac.left - 1 && obj.right <= vac.right + 1 && obj.width > 100,
      palabra: parseFloat(cs('#palabra', 'fontSize')),
      botonFondo: cs('#buscarBtn', 'backgroundColor'), botonTexto: cs('#buscarBtn', 'color'), fondo: cs('body', 'backgroundColor'),
      salida: document.getElementById('salida').hidden ? null : document.getElementById('salida').innerText.split('\n')[0],
      demoBtn: document.getElementById('demoProbar').textContent.trim(),
    };
  });
  const visible = e.botonFondo && e.botonFondo !== 'rgba(0, 0, 0, 0)' && e.botonFondo !== e.botonTexto;
  ok(e.app && e.vacio && e.cielo === '1' && e.objetoDentro && e.palabra > 40 && visible && !errs.length,
    `${nombre}: abre, cielo y objeto bien ubicados (escena ${e.escenaAncho}px en visor ${e.visorAncho}px, palabra ${Math.round(e.palabra)}px), botones visibles${errs.length ? ' — ERRORES: ' + errs.join(' | ') : ''}`);
  const salio = salidaEsperada ? !!e.salida && /Safari|Chrome/.test(e.salida) : !e.salida || /realidad|cámara 3D/.test(e.salida);
  ok(salio, `${nombre}: aviso para abrir en el navegador ${salidaEsperada ? `→ «${e.salida}»` : e.salida ? `(después del 3D: «${e.salida}»)` : '(no hace falta)'} · botón: «${e.demoBtn}»`);
  if (salidaEsperada) {
    const href = await p.evaluate(() => { const a = document.getElementById('salidaAbrir'); a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return a.getAttribute('href'); });
    ok(nombre.startsWith('iPhone') ? href.startsWith('x-safari-http://127.0.0.1:8787/') : href.startsWith('intent://127.0.0.1:8787/') && href.includes('package=com.android.chrome') && href.includes('browser_fallback_url'),
      `${nombre}: «Abrir en …» lleva a ${href.slice(0, 70)}…`);
    await p.click('#demoProbar'); await p.waitForTimeout(2500);
    const tras = await p.evaluate(() => ({ y: Math.round(document.getElementById('salida').getBoundingClientRect().top), vacio: document.getElementById('visor').classList.contains('vacio') }));
    ok(tras.y >= -5 && tras.y < 200 && !tras.vacio, `${nombre}: al tocar el botón muestra el mueble en 3D y lleva al aviso`);
  }
  await b.close();
}
