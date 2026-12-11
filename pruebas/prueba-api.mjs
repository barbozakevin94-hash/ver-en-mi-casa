// Prueba de punta a punta del servidor contra el Meshy simulado.
import assert from 'node:assert/strict';
const B = 'http://127.0.0.1:8787/api/';
const foto = 'data:image/jpeg;base64,' + Buffer.alloc(3000, 7).toString('base64');
const post = (r, b) => fetch(B + r, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const disp = () => 'prueba-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0; const bien = (m) => { ok++; console.log('✔', m); };

async function hastaTerminar(id) {
  const vistos = [];
  for (let i = 0; i < 30; i++) {
    const t = await (await fetch(B + 'trabajo/' + id)).json();
    vistos.push(`${t.estado}:${t.progreso}`);
    if (t.estado === 'listo' || t.estado === 'fallo') return { t, vistos };
    await espera(1000);
  }
  throw new Error('no terminó');
}

// 1. Validaciones
let r = await post('generar', { dispositivo: 'corto', fotos: [foto], medidas: { l: 100, p: 50, h: 80 } });
assert.equal(r.status, 400); bien('rechaza dispositivo inválido');
r = await post('generar', { dispositivo: disp(), fotos: [], medidas: { l: 100, p: 50, h: 80 } });
assert.equal(r.status, 400); bien('rechaza sin fotos');
r = await post('generar', { dispositivo: disp(), fotos: [foto, foto, foto, foto, foto], medidas: { l: 100, p: 50, h: 80 } });
assert.equal(r.status, 400); bien('rechaza más de 4 fotos');
r = await post('generar', { dispositivo: disp(), fotos: ['javascript:alert(1)'], medidas: { l: 100, p: 50, h: 80 } });
assert.equal(r.status, 400); bien('rechaza foto que no es imagen ni https');
r = await post('generar', { dispositivo: disp(), fotos: [foto], medidas: { l: 0, p: 50, h: 80 } });
assert.equal(r.status, 400); bien('rechaza medida 0');
r = await post('generar', { dispositivo: disp(), fotos: [foto], medidas: { l: 12.35, p: 0.5, h: 80 } });
assert.equal(r.status, 400); bien('rechaza medida menor a 1 cm');

// 2. Flujo completo con 1 foto y decimales
const d1 = disp();
r = await post('generar', { dispositivo: d1, fotos: [foto], medidas: { l: 12.35, p: 3, h: 40.5 }, nombre: 'Cuadro <b>', hash: 'a'.repeat(64) });
assert.equal(r.status, 202); const g1 = await r.json(); assert.match(g1.id, /^[A-Za-z0-9]{12}$/); bien('crea trabajo (202) con id corto');
const { t: t1, vistos } = await hastaTerminar(g1.id);
assert.equal(t1.estado, 'listo'); assert.deepEqual(t1.medidas, { l: 12.4, p: 3, h: 40.5 }); assert.equal(t1.nombre, 'Cuadro b');
assert.ok(vistos.some((v) => v.startsWith('en_cola')) && vistos.some((v) => v.startsWith('creando')), vistos.join(' '));
bien('pasa por en_cola → creando → listo con progreso real: ' + vistos.join(' '));
r = await fetch(B + 'modelo/' + g1.id); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'model/gltf-binary');
const glb = Buffer.from(await r.arrayBuffer()); assert.equal(glb.subarray(0, 4).toString(), 'glTF'); bien('sirve el GLB copiado (' + glb.length + ' bytes)');
r = await fetch(B + 'miniatura/' + g1.id); assert.equal(r.status, 200); bien('sirve la miniatura');

// 3. Cupo por dispositivo y reutilización por hash
let e = await (await fetch(B + 'estado?d=' + d1)).json(); assert.equal(e.gratis_restantes, 0); bien('estado: al dispositivo no le queda gratis');
r = await post('generar', { dispositivo: d1, fotos: [foto], medidas: { l: 50, p: 50, h: 50 }, hash: 'b'.repeat(64) });
assert.equal(r.status, 429); assert.equal((await r.json()).error, 'sin_cupo'); bien('bloquea el segundo objeto del mismo celular');
r = await post('generar', { dispositivo: disp(), fotos: [foto], medidas: { l: 50, p: 50, h: 50 }, hash: 'a'.repeat(64) });
const reu = await r.json(); assert.equal(reu.id, g1.id); assert.equal(reu.reutilizado, true); bien('mismas fotos → reutiliza el objeto sin pagar de nuevo');
r = await post('generar', { dispositivo: d1, fotos: [foto], medidas: { l: 50, p: 50, h: 50 }, hash: 'c'.repeat(64), admin: 'admin-prueba' });
assert.equal(r.status, 202); bien('la clave de administrador saltea el cupo del celular');

// 4. Varias fotos → multi-image
r = await post('generar', { dispositivo: disp(), fotos: [foto, foto, 'https://ejemplo.com/a.jpg'], medidas: { l: 190, p: 85, h: 80 } });
assert.equal(r.status, 202);
const log = await (await fetch('http://127.0.0.1:9010/_log')).json();
const ult = log.at(-1); assert.equal(ult.ruta, '/openapi/v2/multi-image-to-3d'); assert.equal(ult.n_fotos, 3); assert.equal(ult.texture_model, 'meshy-7'); assert.equal(ult.ai_model, 'meshy-7.5');
assert.equal(log[0].ruta, '/openapi/v2/image-to-3d');
bien('1 foto → image-to-3d; 3 fotos → multi-image-to-3d, con meshy-7.5 y texture_model');

// 5. Cupo por IP (3 por día desde la misma conexión: ya van 3 sin admin)
r = await post('generar', { dispositivo: disp(), fotos: [foto], medidas: { l: 50, p: 50, h: 50 } });
assert.equal(r.status, 429); bien('bloquea por conexión después de 3 en el día');

// 6. Fallo: devuelve el cupo
const d2 = disp();
r = await post('generar', { dispositivo: d2, fotos: ['data:image/png;base64,FALLA'], medidas: { l: 50, p: 50, h: 50 }, admin: 'admin-prueba' });
const g2 = await r.json(); const { t: t2 } = await hastaTerminar(g2.id);
assert.equal(t2.estado, 'fallo'); assert.ok(t2.mensaje); bien('fallo de Meshy → estado fallo con mensaje claro');
e = await (await fetch(B + 'estado?d=' + d2)).json(); assert.equal(e.gratis_restantes, 1); bien('el fallo devuelve el cupo del celular');

// 7. Opinión y rutas inexistentes
r = await post('opinion/' + g1.id, { parecido: false }); assert.equal(r.status, 200); bien('guarda la opinión «se parece / no»');
r = await fetch(B + 'trabajo/xxxxxxxxxxxx'); assert.equal(r.status, 404); bien('trabajo inexistente → 404');
r = await fetch(B + 'nada'); assert.equal(r.status, 404); bien('ruta inexistente → 404');


// 8. Versión liviana: solo quien lo creó, misma forma, imágenes reales; después se sirve la liviana
{
  const { leerGLB, escribirGLB } = await import('../src/glb.js');
  const fs = await import('node:fs');
  const d3 = disp();
  let r = await post('generar', { dispositivo: d3, fotos: [foto], medidas: { l: 100, p: 200, h: 115 }, admin: 'admin-prueba' });
  const g3 = await r.json(); await hastaTerminar(g3.id);
  let t = await (await fetch(B + `trabajo/${g3.id}?d=${d3}`)).json(); assert.equal(t.aligerar, true);
  t = await (await fetch(B + `trabajo/${g3.id}?d=otro-dispositivo-123456`)).json(); assert.equal(t.aligerar, false);
  bien('el servidor le pide la versión liviana solo a quien creó el objeto');
  const orig = await (await fetch(B + 'modelo/' + g3.id)).arrayBuffer();
  const g = leerGLB(orig);
  const jpeg = fs.readFileSync(new URL('./datos/chica.jpg', import.meta.url));
  const armar = (modificar) => {
    const j = structuredClone(g.json); const vistas = j.bufferViews.map((v) => g.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
    const imgs = new Set(j.images.map((i) => i.bufferView));
    const datos = vistas.map((d, k) => (imgs.has(k) ? new Uint8Array(jpeg) : modificar ? modificar(k, d) : d));
    let total = 0; const pos = datos.map((d) => { total = (total + 3) & ~3; const p = total; total += d.length; return p; });
    const bin = new Uint8Array(total); datos.forEach((d, k) => { bin.set(d, pos[k]); j.bufferViews[k].byteOffset = pos[k]; j.bufferViews[k].byteLength = d.length; });
    j.images.forEach((i) => (i.mimeType = 'image/jpeg')); j.buffers = [{ byteLength: total }];
    return escribirGLB({ json: j, bin });
  };
  const subir = (cuerpo, dispo) => fetch(B + 'aligerado/' + g3.id, { method: 'POST', headers: { 'content-type': 'model/gltf-binary', 'x-dispositivo': dispo }, body: cuerpo });
  r = await subir(armar(), 'otro-dispositivo-123456'); assert.equal(r.status, 403); bien('otro celular no puede reemplazar el objeto');
  r = await subir(armar((k, d) => { const c = new Uint8Array(d); c[0] ^= 1; return c; }), d3); assert.equal(r.status, 422); bien('si cambia un solo byte de la forma, se rechaza');
  r = await subir(new Uint8Array([1, 2, 3]), d3); assert.equal(r.status, 422); bien('basura → rechazada');
  const liviano = armar();
  r = await subir(liviano, d3); assert.equal(r.status, 200, await r.clone().text());
  r = await fetch(B + 'modelo/' + g3.id);
  assert.equal(r.headers.get('x-liviano'), '1'); assert.match(r.headers.get('cache-control'), /immutable/);
  const lb = (await r.arrayBuffer()).byteLength; assert.equal(lb, liviano.byteLength);
  bien(`se guarda y se sirve la liviana: ${(orig.byteLength / 1e6).toFixed(1)} MB → ${(lb / 1e3).toFixed(0)} KB, con caché permanente`);
  t = await (await fetch(B + `trabajo/${g3.id}?d=${d3}`)).json(); assert.equal(t.aligerar, false); bien('después ya no la vuelve a pedir');
}

// 9. Link de producto: Mercado Libre explica qué hacer
{
  const r = await post('link', { url: 'https://articulo.mercadolibre.com.uy/MLU-123456789-sillon-_JM' });
  const b = await r.json(); assert.ok(!r.ok && /captura de pantalla/.test(b.mensaje), JSON.stringify(b));
  bien('link de Mercado Libre → pide una captura de la publicación');
}
// 10. Revisar una publicación: link legible, captura, Facebook (no se puede leer) y caché
{
  const d = disp();
  let r = await post('revisar', { dispositivo: d, url: 'http://127.0.0.1:9020/producto' });
  let b = await r.json();
  assert.equal(r.status, 200, JSON.stringify(b));
  assert.equal(b.producto.nombre, 'Sillón Nórdico 3 cuerpos'); assert.equal(b.producto.precio, 12990); assert.equal(b.producto.moneda, 'UYU');
  assert.deepEqual(b.fotos, ['https://tienda-prueba.com.uy/sillon.jpg', 'https://tienda-prueba.com.uy/sillon-2.jpg']); assert.equal(b.producto.medidas, null);
  bien('link legible → producto exacto con precio y fotos de la página, sin inventar medidas');
  r = await post('revisar', { dispositivo: d, url: 'http://127.0.0.1:9020/producto' }); b = await r.json();
  assert.equal(b.guardado, true); bien('el mismo link se responde desde la caché (no vuelve a gastar)');

  const captura = 'data:image/jpeg;base64,' + Buffer.alloc(2000, 9).toString('base64');
  r = await post('revisar', { dispositivo: d, captura }); b = await r.json();
  assert.equal(r.status, 200, JSON.stringify(b));
  assert.deepEqual(b.producto.medidas, { l: 190, p: 85, h: 80, fuente: 'publicacion' }); assert.deepEqual(b.recorte, [0.1, 0.2, 0.9, 0.6]);
  bien('captura → nombre, precio, medidas de la publicación y dónde recortar la foto');

  r = await post('revisar', { dispositivo: d, url: 'https://www.facebook.com/share/abc123/' }); b = await r.json();
  assert.equal(r.status, 422); assert.match(b.mensaje, /iniciar sesión/);
  const log = await (await fetch('http://127.0.0.1:9020/_log')).json();
  assert.ok(log.some((x) => x.forzado), 'tenía que pedirle el resultado de nuevo');
  bien('Facebook sin captura → explica el motivo (y el servidor le exige el resultado a la IA si no lo da)');

  const usado = log.find((x) => x.conImagen); assert.equal(usado.modelo, 'claude-haiku-5-5');
  assert.ok(log.find((x) => x.herramientas.includes('web_fetch_20250910')).herramientas.includes('web_search_20250305'));
  bien('usa claude-haiku-5-5 con búsqueda web y lectura de páginas');

  r = await post('revisar', { dispositivo: d }); assert.equal(r.status, 400); bien('sin link ni captura → pide uno de los dos');
}

// 11. Buscar más barato: solo links que salieron de la búsqueda, ordenados, en pesos
{
  const d = disp();
  const producto = { nombre: 'Sillón Nórdico 3 cuerpos', marca: 'Nordik', precio: 12990, moneda: 'UYU', tienda: 'Marketplace', url: 'https://www.facebook.com/marketplace/item/1' };
  let r = await post('comparar', { dispositivo: d, producto }); let b = await r.json();
  assert.equal(r.status, 200, JSON.stringify(b));
  const tiendas = b.ofertas.map((o) => o.tienda);
  assert.ok(!tiendas.includes('Inventada'), 'no puede aparecer un link que no salió de la búsqueda');
  assert.deepEqual(tiendas, ['Tienda A', 'Tienda B'], 'primero el mismo producto, después el parecido');
  const a = b.ofertas.find((o) => o.tienda === 'Tienda A'); assert.equal(a.ahorro_uyu, 3000); assert.equal(a.coincidencia, 'mismo');
  const tb = b.ofertas.find((o) => o.tienda === 'Tienda B'); assert.equal(tb.precio_uyu, Math.round(230 * b.cotizacion));
  bien(`descarta el link inventado y el repetido, pasa dólares a pesos (dólar ${b.cotizacion}) y calcula el ahorro`);
  r = await post('comparar', { dispositivo: d, producto }); b = await r.json(); assert.equal(b.guardado, true); bien('la misma búsqueda sale de la caché');
  for (let i = 0; i < 5; i++) await post('comparar', { dispositivo: d, producto: { ...producto, precio: 13000 + i } });
  r = await post('comparar', { dispositivo: d, producto: { ...producto, precio: 20000 } }); assert.equal(r.status, 429); bien('tope de 5 búsquedas de precio por celular por día');
}

// 12. Compartir desde Android: link + captura → abre la app y se revisa sola
{
  const f = new FormData();
  f.append('title', 'Mirá esto'); f.append('text', 'Sillón https://www.facebook.com/share/xyz/ lindo');
  f.append('captura', new Blob([Buffer.alloc(500, 1)], { type: 'image/jpeg' }), 'c.jpg');
  const r = await fetch('http://127.0.0.1:8787/compartir', { method: 'POST', body: f, redirect: 'manual' });
  assert.equal(r.status, 303);
  const destino = new URL(r.headers.get('location'));
  assert.equal(destino.searchParams.get('link'), 'https://www.facebook.com/share/xyz/');
  const id = destino.searchParams.get('compartido'); assert.match(id, /^[A-Za-z0-9]{12}$/);
  const img = await fetch(B + 'compartido/' + id); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/jpeg');
  bien('«Compartir → Lo veo en mi casa» trae el link y la captura a la app');
}
// 13. Asistente de compras: opciones reales, en pesos, con presupuesto, espacio y foto de cada una
{
  const d = disp();
  const pedido = { dispositivo: d, consulta: 'sillón 3 cuerpos gris', presupuesto: 20000, espacio: { l: 210, p: 95, h: 90 } };
  let r = await post('buscar', pedido); let b = await r.json();
  assert.equal(r.status, 200, JSON.stringify(b));
  assert.deepEqual(b.opciones.map((o) => o.tienda), ['Tienda C', 'Tienda B', 'Tienda A'], 'de menor a mayor precio y sin la inventada');
  const [c, bb, a] = b.opciones;
  assert.equal(bb.precio_uyu, Math.round(350 * b.cotizacion)); assert.ok(b.opciones.every((o) => o.en_presupuesto === true));
  assert.equal(a.entra, true); assert.equal(c.entra, null); assert.deepEqual(a.medidas, { l: 200, p: 90, h: 85 }); assert.equal(c.medidas, null);
  bien('busca opciones reales, descarta la inventada, ordena por precio en pesos y marca si entran en el espacio');
  assert.ok(b.opciones.every((o) => o.foto && o.foto.startsWith('/api/imagen?u=')), JSON.stringify(b.opciones.map((o) => o.foto)));
  const img = await fetch('http://127.0.0.1:8787' + a.foto); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/jpeg');
  bien('cada opción trae su foto, servida desde la app para poder usarla en 3D');
  const trucha = await fetch(B + 'imagen?u=' + encodeURIComponent('https://cualquiera.com/x.jpg') + '&f=000000'); assert.equal(trucha.status, 403);
  bien('el proxy de fotos no sirve fotos que no firmó el servidor');
  r = await post('buscar', pedido); b = await r.json(); assert.equal(b.guardado, true); bien('la misma búsqueda sale de la caché');
  r = await post('buscar', { dispositivo: d, consulta: 'x' }); assert.equal(r.status, 400); bien('búsqueda vacía → pide qué busca');
}
console.log(`\n${ok} pruebas OK`);
