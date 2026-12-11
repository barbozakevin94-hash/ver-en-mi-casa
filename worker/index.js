// Servidor de «Lo veo en mi casa».
// Convierte fotos reales de un objeto en un modelo 3D con Meshy, lo copia a nuestro
// almacenamiento (Meshy borra sus archivos a los 3 días) y lo sirve a la app.
//
// GET  /api/estado?d=<dispositivo>   motor conectado y cupo que le queda a ese celular
// POST /api/generar                  { dispositivo, fotos[1-4], medidas{l,p,h}, nombre?, hash?, admin? }
// GET  /api/trabajo/:id              estado real del trabajo (en_cola, creando, listo, fallo)
// GET  /api/modelo/:id               el GLB terminado (la versión liviana si ya existe)
// POST /api/aligerado/:id            versión liviana que sube quien creó el objeto (misma forma, texturas en JPEG)
// GET  /api/miniatura/:id            vista previa PNG
// POST /api/opinion/:id              { parecido: true|false }
// POST /api/link                     { url } → fotos del producto en esa página

const H_JSON = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: H_JSON });
const error = (status, codigo, mensaje) => json({ error: codigo, mensaje }, status);

const RE_DISP = /^[A-Za-z0-9-]{16,64}$/;
const RE_ID = /^[A-Za-z0-9]{12}$/;
const RE_HASH = /^[a-f0-9]{64}$/;
const MAX_FOTO = 8_000_000; // caracteres de una foto en base64 (~6 MB)
const MAX_GLB = 24_000_000; // KV acepta hasta 25 MiB por valor
const hoy = () => new Date().toISOString().slice(0, 10);
const num = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));

// Parámetros de generación: Meshy 7.5 con textura de color 2K, malla rehecha a ~30.000 caras
// y moderación de imágenes porque la app es pública. Sin mapas PBR (relieve y rugosidad):
// pesaban 5,7 MB de los 9,4 MB de un objeto y en la pantalla del celular casi no se notan.
const PARAMETROS_MESHY = {
  ai_model: 'meshy-7.5',
  should_texture: true,
  texture_model: 'meshy-7',
  enable_pbr: false,
  target_formats: ['glb'],
  should_remesh: true,
  target_polycount: 30000,
  moderation: true,
};

const MENSAJES_FALLO = {
  sin_modelo: 'El generador terminó pero no devolvió el objeto. Probá de nuevo.',
  muy_grande: 'El objeto quedó demasiado pesado para el celular. Probá con otras fotos.',
  motor: 'No pudimos crear el objeto con esas fotos. Probá con fotos del objeto entero, de frente y con el fondo despejado.',
};

function nuevoId() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const a = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(a, (b) => abc[b % abc.length]).join('');
}

function medidasValidas(m) {
  if (!m || typeof m !== 'object') return null;
  const r = {};
  for (const k of ['l', 'p', 'h']) {
    const v = Number(m[k]);
    if (!Number.isFinite(v) || v < 1 || v > 500) return null;
    r[k] = Math.round(v * 10) / 10;
  }
  return r;
}

function fotoValida(f) {
  if (typeof f !== 'string') return false;
  if (f.startsWith('data:')) return f.length <= MAX_FOTO && /^data:image\/(jpeg|png|webp);base64,/.test(f.slice(0, 32));
  return f.length <= 2048 && /^https:\/\/[^\s"'<>]+$/.test(f);
}

async function meshy(env, ruta, init = {}) {
  const res = await fetch(env.MESHY_BASE + ruta, {
    ...init,
    headers: { authorization: `Bearer ${env.MESHY_API_KEY}`, 'content-type': 'application/json' },
  });
  let cuerpo = null;
  try { cuerpo = await res.json(); } catch (e) { /* sin cuerpo */ }
  return { res, cuerpo };
}

const leer = async (env, id) => (RE_ID.test(id) ? env.DATOS.get('t:' + id, { type: 'json' }) : null);
const contar = async (env, clave) => Number(await env.DATOS.get(clave)) || 0;

function publico(t, disp) {
  return {
    aligerar: t.estado === 'listo' && !t.liviano && !!disp && disp === t.dispositivo,
    id: t.id,
    estado: t.estado,
    progreso: t.progreso ?? 0,
    nombre: t.nombre,
    medidas: t.medidas,
    creado: t.creado,
    listo: t.listo ?? null,
    miniatura: !!t.miniatura,
    mensaje: t.estado === 'fallo' ? (MENSAJES_FALLO[t.codigo] || MENSAJES_FALLO.motor) : undefined,
  };
}

async function estado(url, env) {
  const disp = url.searchParams.get('d') || '';
  const gratis = num(env.GRATIS_POR_DISPOSITIVO, 1);
  const usados = RE_DISP.test(disp) ? await contar(env, 'disp:' + disp) : 0;
  const delDia = await contar(env, 'dia:' + hoy());
  return json({
    motor: !!env.MESHY_API_KEY,
    gratis_restantes: Math.max(0, gratis - usados),
    hay_lugar_hoy: delDia < num(env.TOPE_GLOBAL_DIA, 15),
  });
}

async function generar(req, env) {
  if (!env.MESHY_API_KEY) return error(503, 'sin_motor', 'El creador de objetos todavía no está conectado.');
  if (Number(req.headers.get('content-length') || 0) > 26_000_000) return error(413, 'muy_grande', 'Las fotos pesan demasiado.');
  let b;
  try { b = await req.json(); } catch (e) { return error(400, 'invalido', 'Pedido inválido.'); }

  const disp = String(b.dispositivo || '');
  const fotos = Array.isArray(b.fotos) ? b.fotos : [];
  const med = medidasValidas(b.medidas);
  if (!RE_DISP.test(disp)) return error(400, 'invalido', 'Pedido inválido.');
  if (fotos.length < 1 || fotos.length > 4 || !fotos.every(fotoValida)) return error(400, 'fotos', 'Mandá de 1 a 4 fotos (JPG, PNG o WebP).');
  if (!med) return error(400, 'medidas', 'Las medidas tienen que estar entre 1 y 500 cm.');
  const nombre = String(b.nombre || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || 'Mi objeto';
  const hash = RE_HASH.test(b.hash || '') ? b.hash : null;

  // Mismas fotos que un objeto ya creado: se reutiliza y no se paga de nuevo.
  if (hash) {
    const previo = await env.DATOS.get('hash:' + hash);
    const t = previo && (await leer(env, previo));
    if (t && t.estado !== 'fallo') return json({ id: previo, estado: t.estado, reutilizado: true });
  }

  const admin = !!env.CLAVE_ADMIN && b.admin === env.CLAVE_ADMIN;
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const fecha = hoy();
  const kDisp = 'disp:' + disp, kIp = `ip:${ip}:${fecha}`, kDia = 'dia:' + fecha;
  const [usDisp, usIp, usDia] = await Promise.all([contar(env, kDisp), contar(env, kIp), contar(env, kDia)]);
  if (usDia >= num(env.TOPE_GLOBAL_DIA, 15)) return error(429, 'tope_dia', 'Hoy ya se crearon todos los objetos disponibles. Probá mañana.');
  if (!admin && usDisp >= num(env.GRATIS_POR_DISPOSITIVO, 1)) return error(429, 'sin_cupo', 'Ya usaste el objeto gratis de este celular.');
  if (!admin && usIp >= num(env.GRATIS_POR_IP_DIA, 3)) return error(429, 'sin_cupo', 'Desde esta conexión ya se crearon varios objetos hoy. Probá mañana.');

  const una = fotos.length === 1;
  const { res, cuerpo: tarea } = await meshy(env, una ? '/openapi/v2/image-to-3d' : '/openapi/v2/multi-image-to-3d', {
    method: 'POST',
    body: JSON.stringify(una ? { image_url: fotos[0], ...PARAMETROS_MESHY } : { image_urls: fotos, ...PARAMETROS_MESHY }),
  });
  if (!res.ok || !tarea?.id) {
    console.error('meshy crear', res.status, JSON.stringify(tarea)?.slice(0, 600));
    if (res.status === 401) return error(503, 'motor_clave', 'El creador de objetos no está bien conectado.');
    if (res.status === 402) return error(503, 'sin_creditos', 'El creador de objetos se quedó sin créditos por ahora.');
    if (res.status === 403) return error(422, 'moderacion', 'Esa foto no se puede usar. Probá con otra.');
    if (res.status === 400) return error(422, 'fotos', 'No pudimos usar esas fotos. Probá con fotos del objeto entero y de frente.');
    if (res.status === 429) return error(503, 'ocupado', 'Hay mucha gente creando objetos. Probá en un minuto.');
    return error(502, 'motor', 'El creador de objetos no respondió. Probá de nuevo en un rato.');
  }

  const id = nuevoId();
  const t = {
    id, meshy: tarea.id, ruta: una ? 'image-to-3d' : 'multi-image-to-3d',
    estado: 'en_cola', progreso: 0, creado: Date.now(), medidas: med, nombre,
    fotos: fotos.length, origen: fotos.some((f) => f.startsWith('https://')) ? 'link' : 'foto',
    dispositivo: disp, ip, hash, admin,
  };
  await env.DATOS.put('t:' + id, JSON.stringify(t));
  await Promise.all([
    env.DATOS.put(kDisp, String(usDisp + 1)),
    env.DATOS.put(kIp, String(usIp + 1), { expirationTtl: 2 * 86400 }),
    env.DATOS.put(kDia, String(usDia + 1), { expirationTtl: 40 * 86400 }),
    hash ? env.DATOS.put('hash:' + hash, id) : null,
  ]);
  return json({ id, estado: 'en_cola', progreso: 0, esperar: num(res.headers.get('retry-after'), 5) }, 202);
}

// Consulta a Meshy solo mientras el trabajo no terminó. No escribe en KV en cada consulta
// (solo al terminar), para no gastar el cupo gratis de escrituras.
async function trabajo(env, id, disp) {
  const t = await leer(env, id);
  if (!t) return error(404, 'no_existe', 'Ese objeto no existe.');
  if (t.estado === 'listo' || t.estado === 'fallo') return json(publico(t, disp));

  const { res, cuerpo: tarea } = await meshy(env, '/openapi/v2/tasks/' + encodeURIComponent(t.meshy));
  if (!res.ok || !tarea) {
    console.error('meshy leer', res.status);
    return json({ ...publico(t), esperar: 6 });
  }
  const esperar = Math.min(Math.max(num(res.headers.get('retry-after'), 5), 2), 10);

  if (tarea.status === 'SUCCEEDED') {
    const out = tarea.output || {};
    const urlGlb = out.model_urls?.glb;
    if (!urlGlb) return terminarConFallo(env, t, 'sin_modelo');
    const g = await fetch(urlGlb);
    if (!g.ok) return json({ ...publico(t), estado: 'guardando', progreso: 100, esperar: 3 });
    const glb = await g.arrayBuffer();
    if (glb.byteLength > MAX_GLB) return terminarConFallo(env, t, 'muy_grande');
    await env.DATOS.put('glb:' + id, glb);
    let miniatura = false;
    if (out.thumbnail_url) {
      const m = await fetch(out.thumbnail_url);
      if (m.ok) { await env.DATOS.put('img:' + id, await m.arrayBuffer()); miniatura = true; }
    }
    Object.assign(t, {
      estado: 'listo', progreso: 100, listo: Date.now(), miniatura,
      caras: out.face_count ?? null, creditos: tarea.consumed_credits ?? null, bytes: glb.byteLength,
    });
    await env.DATOS.put('t:' + id, JSON.stringify(t));
    return json(publico(t, disp));
  }
  if (tarea.status === 'FAILED' || tarea.status === 'CANCELED') {
    console.error('meshy fallo', t.meshy, JSON.stringify(tarea.task_error)?.slice(0, 300));
    return terminarConFallo(env, t, 'motor', tarea.task_error?.message);
  }
  return json({
    ...publico(t),
    estado: tarea.status === 'PENDING' ? 'en_cola' : 'creando',
    progreso: Math.max(0, Math.min(99, Number(tarea.progress) || 0)),
    cola: tarea.preceding_tasks || 0,
    esperar,
  });
}

// Meshy no cobra los trabajos fallidos: se devuelve el cupo y se libera el hash para reintentar.
async function terminarConFallo(env, t, codigo, detalle) {
  Object.assign(t, { estado: 'fallo', codigo, detalle: String(detalle || '').slice(0, 200), listo: Date.now() });
  await env.DATOS.put('t:' + t.id, JSON.stringify(t));
  const kDisp = 'disp:' + t.dispositivo;
  const usados = await contar(env, kDisp);
  await Promise.all([
    usados > 0 ? env.DATOS.put(kDisp, String(usados - 1)) : null,
    t.hash ? env.DATOS.delete('hash:' + t.hash) : null,
  ]);
  return json(publico(t));
}

async function archivo(env, clave, tipo) {
  const v = await env.DATOS.get(clave, { type: 'stream' });
  if (!v) return error(404, 'no_existe', 'No existe.');
  return new Response(v, { headers: { 'content-type': tipo, 'cache-control': 'public, max-age=31536000, immutable' } });
}

// Sirve la versión liviana si existe (fija para siempre); si no, la original por 5 minutos,
// para que al aparecer la liviana la tomen todos.
async function modelo(env, id) {
  const liviano = await env.DATOS.get('glbl:' + id, { type: 'stream' });
  if (liviano) return new Response(liviano, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=31536000, immutable', 'x-liviano': '1' } });
  const v = await env.DATOS.get('glb:' + id, { type: 'stream' });
  if (!v) return error(404, 'no_existe', 'No existe.');
  return new Response(v, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=300', 'x-liviano': '0' } });
}

function partesGLB(ab) {
  const dv = new DataView(ab);
  if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) return null;
  let o = 12, json = null, bin = null;
  while (o + 8 <= dv.byteLength) {
    const largo = dv.getUint32(o, true), tipo = dv.getUint32(o + 4, true);
    if (o + 8 + largo > dv.byteLength) return null;
    if (tipo === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, o + 8, largo)));
    else if (tipo === 0x004e4942) bin = new Uint8Array(ab, o + 8, largo);
    o += 8 + largo;
  }
  return json && bin ? { json, bin } : null;
}
const huella = async (u8) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u8)), (b) => b.toString(16).padStart(2, '0')).join('');

// La versión liviana tiene que tener exactamente la misma forma que la original:
// mismos accesores, mallas, nodos y materiales, y los mismos bytes en todo lo que no es imagen.
// Solo cambian las imágenes, que tienen que ser JPEG o PNG reales.
async function aligerado(req, env, id) {
  const t = await leer(env, id);
  if (!t || t.estado !== 'listo') return error(404, 'no_existe', 'Ese objeto no existe.');
  const admin = !!env.CLAVE_ADMIN && req.headers.get('x-admin') === env.CLAVE_ADMIN;
  if (!admin && req.headers.get('x-dispositivo') !== t.dispositivo) return error(403, 'no_es_tuyo', 'Solo quien creó el objeto puede hacer esto.');
  if (t.liviano) return json({ ok: true, ya: true });
  if (Number(req.headers.get('content-length') || 0) > 12_000_000) return error(413, 'muy_grande', 'Demasiado grande.');
  const nuevoAb = await req.arrayBuffer();
  const origAb = await env.DATOS.get('glb:' + id, { type: 'arrayBuffer' });
  if (!origAb) return error(404, 'no_existe', 'Ese objeto no existe.');
  if (nuevoAb.byteLength >= origAb.byteLength) return error(422, 'no_aligera', 'No es más liviano.');
  const a = partesGLB(origAb), b = partesGLB(nuevoAb);
  if (!a || !b) return error(422, 'invalido', 'Archivo inválido.');
  const igual = (k) => JSON.stringify(a.json[k] ?? null) === JSON.stringify(b.json[k] ?? null);
  if (!['accessors', 'meshes', 'nodes', 'scenes', 'materials', 'textures', 'samplers'].every(igual)) return error(422, 'distinto', 'La forma no coincide.');
  const imgA = (a.json.images || []).map((i) => i.bufferView), imgB = (b.json.images || []).map((i) => i.bufferView);
  if (JSON.stringify(imgA) !== JSON.stringify(imgB) || (a.json.bufferViews || []).length !== (b.json.bufferViews || []).length) return error(422, 'distinto', 'La forma no coincide.');
  const vista = (g, v) => g.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  for (let k = 0; k < a.json.bufferViews.length; k++) {
    const va = a.json.bufferViews[k], vb = b.json.bufferViews[k];
    if ((vb.byteOffset || 0) + vb.byteLength > b.bin.length) return error(422, 'invalido', 'Archivo inválido.');
    if (imgA.includes(k)) {
      const d = vista(b, vb);
      const jpeg = d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff;
      const png = d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47;
      if (!jpeg && !png) return error(422, 'imagen', 'Imagen inválida.');
      continue;
    }
    if (va.byteLength !== vb.byteLength || (va.byteStride ?? 0) !== (vb.byteStride ?? 0) || (va.target ?? 0) !== (vb.target ?? 0)) return error(422, 'distinto', 'La forma no coincide.');
    if (await huella(vista(a, va)) !== await huella(vista(b, vb))) return error(422, 'distinto', 'La forma no coincide.');
  }
  await env.DATOS.put('glbl:' + id, nuevoAb);
  t.liviano = { bytes: nuevoAb.byteLength, antes: origAb.byteLength, en: Date.now() };
  await env.DATOS.put('t:' + id, JSON.stringify(t));
  return json({ ok: true, bytes: nuevoAb.byteLength });
}

async function opinion(req, env, id) {
  const t = await leer(env, id);
  if (!t || t.estado !== 'listo') return error(404, 'no_existe', 'Ese objeto no existe.');
  let b;
  try { b = await req.json(); } catch (e) { return error(400, 'invalido', 'Pedido inválido.'); }
  if (typeof b.parecido !== 'boolean') return error(400, 'invalido', 'Pedido inválido.');
  t.opinion = { parecido: b.parecido, en: Date.now() };
  await env.DATOS.put('t:' + id, JSON.stringify(t));
  return json({ ok: true });
}

// Lee la página de un producto y devuelve sus fotos (og:image, JSON-LD y galerías tipo Mercado Libre).
async function link(req, env) {
  let b;
  try { b = await req.json(); } catch (e) { return error(400, 'invalido', 'Pedido inválido.'); }
  let u;
  try { u = new URL(String(b.url || '').trim()); } catch (e) { return error(400, 'link', 'Ese link no es válido.'); }
  if (!/^https?:$/.test(u.protocol)) return error(400, 'link', 'Ese link no es válido.');
  const fotos = [];
  let titulo = '', jsonld = '';
  const agregar = (src, base) => {
    if (!src || typeof src !== 'string') return;
    try {
      const abs = new URL(src.trim().replace(/^\/\//, 'https://'), base || u).toString().replace(/^http:/, 'https:');
      if (/^https:\/\//.test(abs) && !/\.(svg|gif)(\?|$)/i.test(abs) && !fotos.includes(abs)) fotos.push(abs);
    } catch (e) { /* ignorar */ }
  };
  const BLOQUEAN = /(^|\.)(mercadolibre|mercadolivre)\.|(^|\.)(instagram|facebook)\.com$/i;
  const sinFotos = () => BLOQUEAN.test(u.hostname)
    ? error(404, 'sin_fotos', 'Esa página no deja que otras apps lean sus fotos. Abrila en tu celular, guardá 2 o 3 fotos del producto (mantené apretada la foto y elegí «Guardar», o sacá una captura) y subilas acá.')
    : error(404, 'sin_fotos', 'No encontramos fotos en esa página. Subí fotos del producto.');

  // Tiendas Shopify: /products/<producto>.js trae todas las fotos del producto.
  const prod = u.pathname.match(/^(.*\/products\/[^/]+?)\/?$/);
  if (prod) {
    try {
      const r = await fetch(u.origin + prod[1] + '.js', { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
      if (r.ok) {
        const p = await r.json();
        (p.images || []).forEach((x) => agregar(typeof x === 'string' ? x : x?.src));
        if (p.title) titulo = String(p.title);
        if (fotos.length) return json({ titulo: titulo.slice(0, 80), fotos: fotos.slice(0, 8) });
      }
    } catch (e) { /* sigue con la página */ }
  }
  let res;
  try {
    res = await fetch(u.toString(), {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; LoVeoEnMiCasa/1.0)', accept: 'text/html' },
      redirect: 'follow',
      signal: AbortSignal.timeout(9000),
    });
  } catch (e) { return BLOQUEAN.test(u.hostname) ? sinFotos() : error(502, 'link', 'No pudimos abrir esa página. Subí fotos del producto.'); }
  if (!res.ok || !(res.headers.get('content-type') || '').includes('html')) return BLOQUEAN.test(u.hostname) ? sinFotos() : error(502, 'link', 'No pudimos leer esa página. Subí fotos del producto.');

  const base = res.url || u;
  const meta = (el) => {
    const p = (el.getAttribute('property') || el.getAttribute('name') || el.getAttribute('itemprop') || '').toLowerCase();
    if (p === 'og:image' || p === 'og:image:secure_url' || p === 'twitter:image' || p === 'image') agregar(el.getAttribute('content'), base);
    if (p === 'og:title' && !titulo) titulo = el.getAttribute('content') || '';
  };
  await new HTMLRewriter()
    .on('meta', { element: meta })
    .on('link[rel="image_src"]', { element: (el) => agregar(el.getAttribute('href'), base) })
    .on('img[data-zoom]', { element: (el) => agregar(el.getAttribute('data-zoom'), base) })
    .on('script[type="application/ld+json"]', { text: (t) => { if (jsonld.length < 200_000) jsonld += t.text; } })
    .transform(res)
    .arrayBuffer();
  for (const m of jsonld.matchAll(/"image"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) {
    try { const v = JSON.parse(m[1]); (Array.isArray(v) ? v : [v]).forEach((x) => agregar(typeof x === 'string' ? x : x?.url, base)); } catch (e) { /* ignorar */ }
  }
  if (!fotos.length) return sinFotos();
  return json({ titulo: titulo.slice(0, 80), fotos: fotos.slice(0, 8) });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const [, , ruta, id = ''] = url.pathname.split('/');
    try {
      if (req.method === 'GET' && ruta === 'estado') return await estado(url, env);
      if (req.method === 'POST' && ruta === 'generar') return await generar(req, env);
      if (req.method === 'GET' && ruta === 'trabajo') return await trabajo(env, id, url.searchParams.get('d') || '');
      if (req.method === 'GET' && ruta === 'modelo' && RE_ID.test(id)) return await modelo(env, id);
      if (req.method === 'POST' && ruta === 'aligerado' && RE_ID.test(id)) return await aligerado(req, env, id);
      if (req.method === 'GET' && ruta === 'miniatura' && RE_ID.test(id)) return await archivo(env, 'img:' + id, 'image/png');
      if (req.method === 'POST' && ruta === 'opinion') return await opinion(req, env, id);
      if (req.method === 'POST' && ruta === 'link') return await link(req, env);
      return error(404, 'no_existe', 'No existe.');
    } catch (e) {
      console.error('error interno', e?.stack || e);
      return error(500, 'interno', 'Algo falló de nuestro lado. Probá de nuevo.');
    }
  },
};
