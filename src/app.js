import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { armarModelo, cotas, fmt, TIPOS, MADERAS } from '../builder.js';
import { TIENDAS, GENERICA } from '../tiendas.js';
import { leerGLB, escribirGLB, cajaGLB, envolverGLB, combinarGLB, aligerarGLB } from './glb.js';
const LIM_MUEBLE = { l: [10, 400], p: [10, 400], h: [10, 300] };
const LIM_LIBRE = { l: [1, 500], p: [1, 500], h: [1, 500] };
const SIN_ESTRUCTURA = ['sillon', 'caja'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const mv = $('mv');
const ua = navigator.userAgent;
const esIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const esAndroid = /Android/i.test(ua);
const esMovil = esIOS || esAndroid;
// Navegadores dentro de apps (WhatsApp, Instagram, Facebook, TikTok, Pinterest, LinkedIn, Snapchat, Line, WeChat, la app de Google…):
// no abren la cámara 3D. En iPhone, además, cualquier vista web sin «Safari/» en el agente es de una app.
const enApp = /WhatsApp|FBAN|FBAV|FB_IAB|FBIOS|FB4A|Instagram|Messenger|musical_ly|BytedanceWebview|TikTok|Snapchat|Pinterest|LinkedInApp|Line\/|MicroMessenger|GSA\/|Twitter|; wv\)/i.test(ua) || (esIOS && !/Safari\//.test(ua));
// En iPhone, la cámara 3D (Quick Look) la abren Safari y Chrome; Firefox, Edge, Opera y otros no.
const otroNavIOS = esIOS && !enApp && /FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Ddg\/|YaBrowser/.test(ua);
// En Android la cámara 3D (WebXR) anda seguro en Chrome; en otros navegadores depende del celular.
const esChromeAndroid = esAndroid && /Chrome\/\d/.test(ua) && !/SamsungBrowser|EdgA|OPR\/|Firefox|UCBrowser|HuaweiBrowser|HeyTapBrowser|MiuiBrowser|XiaoMi|YaBrowser|Vivaldi|DuckDuckGo|; wv\)/i.test(ua);
const API = new URL('api/', location.href.split('?')[0].split('#')[0].replace(/[^/]*$/, ''));
const guardado = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const guardar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

// Estado inicial desde la URL (así el agente de WhatsApp puede armar el link). Todo se valida.
const q = new URLSearchParams(location.search);
if (q.get('admin')) guardar('lo-veo-admin', q.get('admin').slice(0, 64));
const admin = guardado('lo-veo-admin');
let dispositivo = guardado('lo-veo-dispositivo');
if (!dispositivo || !/^[A-Za-z0-9-]{16,64}$/.test(dispositivo)) {
  dispositivo = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  guardar('lo-veo-dispositivo', dispositivo);
}
const TIENDA = Object.hasOwn(TIENDAS, q.get('tienda') || '') ? TIENDAS[q.get('tienda')] : GENERICA;
if (TIENDA !== GENERICA) {
  document.documentElement.style.setProperty('--marca', TIENDA.color);
  document.documentElement.style.setProperty('--marca-claro', TIENDA.acento);
  document.documentElement.style.setProperty('--miel', TIENDA.color);
  document.documentElement.style.setProperty('--sobre-marca', '#fff'); // el color de la tienda es oscuro: texto blanco también en modo oscuro
  document.querySelector('meta[name=theme-color]').content = TIENDA.color;
  document.title = `${TIENDA.nombre} · Lo veo en mi casa`;
  document.body.classList.add('tienda'); // en la tienda arriba va solo su nombre; «Una app de Niebla» queda en el pie
  $('marcaNombre').textContent = TIENDA.nombre;
  $('marcaSub').textContent = TIENDA.sub;
  $('pie').textContent = TIENDA.pie;
  $('waTexto').textContent = 'Lo quiero: pedir precio por WhatsApp';
}
const objURL = /^[A-Za-z0-9]{12}$/.test(q.get('obj') || '') ? q.get('obj') : null;
const soloMedir0 = q.get('modo') === 'medir';
const tipo0 = soloMedir0 ? 'caja' : Object.hasOwn(TIPOS, q.get('t') || '') ? q.get('t') : 'mesa';
// Modos: «buscar» (asistente de compras), «foto» (crear desde fotos/página) y «medidas» (mueble o solo medir).
// Sin parámetros abre en «Desde una foto»; los links de muebles y de tiendas, en «Elegir un mueble».
// Sin nada en el link abre en «Buscar con IA» (si el asistente no está activado, pasa a «Desde una foto»).
const modoPedido = objURL || q.get('modo') === 'foto' ? 'foto' : q.get('modo') === 'buscar' ? 'buscar'
  : soloMedir0 || q.has('t') || TIENDA !== GENERICA || q.get('modo') === 'medidas' ? 'medidas' : null;
const modo0 = modoPedido || 'buscar';
const L0 = modo0 !== 'medidas' || tipo0 === 'caja' ? LIM_LIBRE : LIM_MUEBLE;
const medidaURL = (k, d) => { const v = Number(q.get(k)); return q.has(k) && Number.isFinite(v) && v >= L0[k][0] && v <= L0[k][1] ? Math.round(v * 10) / 10 : d; };
const def = modo0 === 'medidas' ? TIPOS[tipo0] : { l: null, p: null, h: null };
const st = {
  modo: modo0,
  tipo: tipo0,
  l: medidaURL('l', def.l), p: medidaURL('p', def.p), h: medidaURL('h', def.h),
  madera: Object.hasOwn(MADERAS, q.get('m') || '') ? q.get('m') : 'miel',
  hierro: ['hierro', 'madera'].includes(q.get('e')) ? q.get('e') === 'hierro' : TIPOS[tipo0].hierro,
  cotas: q.get('c') !== '0',
  ref: /^[A-Za-z0-9-]{1,24}$/.test(q.get('ref') || '') ? q.get('ref') : '',
  obj: null, // id del objeto creado desde fotos que está en pantalla
  ajuste: q.get('aj') === 'exacto' ? 'exacto' : 'forma',
  soloMedir: soloMedir0, // «Solo medir»: una caja con las medidas (y la foto, si querés) de algo que te gustó
};
const guardadas = { foto: null, medidas: null, buscar: null };
// Opciones para probar (del asistente de compras o de «Buscar más barato»)
let opciones = [];      // { titulo, tienda, precio, moneda, precio_uyu, url, foto, medidas, coincidencia?, entra?, en_presupuesto?, nota }
let opcionSel = -1;     // la que se está probando
let fotoOpcion = null;  // { tex, color } con la foto de la opción para la caja // medidas de cada modo al cambiar de pestaña
let foto = null, colorFoto = null;
const lim = () => (st.modo !== 'medidas' || st.tipo === 'caja' ? LIM_LIBRE : LIM_MUEBLE);
const medidasCompletas = () => ['l', 'p', 'h'].every((k) => typeof st[k] === 'number');

function track(evento, datos = {}) {
  const ev = { evento, comercio: TIENDA.id, ref: st.ref || null, tipo: st.modo === 'foto' ? 'foto' : st.tipo, modo: st.modo, ...datos };
  try { window.posthog?.capture(evento, ev); } catch (e) {}
  console.log('[evento]', ev);
}

// Controles
$('tipos').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button data-tipo="${k}" aria-pressed="${k === st.tipo}">${t.nombre}</button>`).join('');
$('maderas').innerHTML = Object.entries(MADERAS).map(([k, m]) => `<button class="madera" data-madera="${k}" aria-pressed="${k === st.madera}"><i style="background:linear-gradient(135deg,${m.base},${m.veta})"></i>${m.nombre}</button>`).join('');
const NOMBRES = { l: 'largo', p: 'profundidad', h: 'alto' };

// --- Modelo creado desde fotos (Meshy) ---
// El GLB se usa tal cual llega: se escala y se le suman las cotas editando su estructura,
// sin decodificar ni recomprimir sus texturas en el celular.
let modeloIA = null;   // { id, glb: {json, bin}, caja: {min, max}, nombre }
let abriendo = null;   // id del objeto que se está abriendo (mientras, se ve su foto de vista previa)
const precarga = window.__precarga || null; // la empezó index.html apenas abrió el link
let ajusteInfo = null; // { deforma, real: {l,p,h} } del último armado
let revelarProximo = false;

function pintarControles() {
  const foto_ = st.modo === 'foto', buscar_ = st.modo === 'buscar', mueble_ = st.modo === 'medidas';
  $('modoBuscar').setAttribute('aria-pressed', buscar_);
  $('modoFoto').setAttribute('aria-pressed', foto_);
  $('modoMedir').setAttribute('aria-pressed', mueble_ && st.soloMedir);
  $('modoMedidas').setAttribute('aria-pressed', mueble_ && !st.soloMedir);
  $('bloqueBuscar').hidden = !buscar_;
  visibilidadOpciones();
  for (const b of $('tipos').children) b.setAttribute('aria-pressed', b.dataset.tipo === st.tipo);
  for (const b of $('maderas').children) b.setAttribute('aria-pressed', b.dataset.madera === st.madera);
  for (const b of document.querySelectorAll('[data-est]')) b.setAttribute('aria-pressed', (b.dataset.est === 'hierro') === st.hierro);
  $('cotasBtn').setAttribute('aria-pressed', st.cotas);
  for (const k of ['l', 'p', 'h']) {
    if (document.activeElement !== $(k)) $(k).value = st[k] == null ? '' : fmt(st[k]);
  }
  // En «Buscar con IA» las medidas aparecen recién al probar una opción.
  $('bloqueMedidas').hidden = $('bloqueCotas').hidden = buscar_ && opcionSel < 0;
  $('bloqueTipos').hidden = !mueble_ || st.soloMedir;
  $('bloqueEstructura').hidden = !mueble_ || SIN_ESTRUCTURA.includes(st.tipo);
  $('bloqueMadera').hidden = !mueble_ || st.tipo === 'caja';
  $('bloqueFoto').hidden = !mueble_ || st.tipo !== 'caja';
  $('bloqueRevisar').hidden = !foto_;
  $('bloqueFotos').hidden = !foto_;
  $('bloqueNombre').hidden = !foto_;
  $('bloqueCrear').hidden = !foto_;
  // «¿Se parece?» y el aviso de ajuste son para quien creó el objeto, no para quien abre un link compartido.
  $('bloqueResultado').hidden = !(foto_ && modeloIA && st.obj === modeloIA.id && objetosGuardados().some((o) => o.id === st.obj));
  $('bloqueMisObjetos').hidden = !foto_ || !objetosGuardados().length;
  document.querySelector('.acciones').hidden = buscar_ || (foto_ && !(modeloIA && st.obj === modeloIA.id));
  $('crearBtn').textContent = foto_ && modeloIA && st.obj === modeloIA.id ? 'Crear otro objeto con estas fotos' : 'Crear mi objeto en 3D';
  $('bajada').textContent = buscar_
    ? 'Contanos qué querés comprar: la IA busca opciones reales en tiendas de Uruguay al mejor precio, y cada una la podés probar a tamaño real en tu casa con la cámara.'
    : st.soloMedir
      ? 'Poné las medidas de algo que te gustó (y una foto, si querés) y miralo a tamaño real en tu casa con la cámara, para saber si entra.'
      : foto_
    ? 'Sacale fotos a cualquier objeto (de una tienda, de Marketplace o de tu casa), poné sus medidas y lo creamos en 3D. Después lo ves a tamaño real en tu casa con la cámara del celular.'
    : 'Elegí qué querés probar, poné las medidas en centímetros y tocá «Ver en mi casa»: la cámara te lo muestra a tamaño real. Con la cámara abierta lo arrastrás con un dedo y lo girás con dos, para probarlo en distintos lugares.';
  $('ayudaMedidas').textContent = buscar_
    ? (opcionSel >= 0 ? 'Medidas de la opción que estás probando. Si la publicación no las dice, ponelas vos: nunca las inventamos.' : 'Tocá «Probar en mi casa» en una opción para verla acá a tamaño real.')
    : foto_
    ? 'Medilo con una cinta: ancho (de lado a lado), profundidad (de adelante hacia atrás) y alto. Si es de una tienda, usá las medidas que publica. El objeto se ajusta a estas medidas: nunca las inventamos.'
    : st.tipo === 'caja'
      ? 'Para cualquier objeto: heladera, placard, cuadro, lo que quieras probar. Medilo con cinta y cargalo.'
      : 'Si no sabés las medidas, dejá las sugeridas y movelas hasta que te quede bien en la cámara.';
  const nomL = mueble_ && ['mesa', 'ratona', 'banco', 'escritorio'].includes(st.tipo) ? 'Largo' : 'Ancho';
  $('nomL').textContent = nomL; NOMBRES.l = nomL.toLowerCase();
  pintarFicha();
  $('refPill').hidden = !st.ref; $('refPill').textContent = st.ref ? `Ref. ${st.ref}` : '';
  const conIA = foto_ && modeloIA && st.obj === modeloIA.id;
  $('leyendaPill').innerHTML = buscar_ ? (opcionSel >= 0 ? '<b>Tamaño real</b> · caja con la foto de la publicación' : '<b>Buscá y elegí</b> una opción para probarla')
    : conIA ? '<b>Forma creada con IA</b> · medidas confirmadas por vos'
    : foto_ ? '<b>Vista previa del tamaño</b> · todavía sin forma'
      : '<b>Según tus medidas</b> · forma aproximada';
}

function pintarFicha() {
  const foto_ = st.modo === 'foto';
  const conIA = foto_ && modeloIA && st.obj === modeloIA.id;
  const m = conIA && ajusteInfo ? ajusteInfo.real : st;
  const titulo = st.modo === 'buscar' ? (opciones[opcionSel]?.titulo || 'Elegí una opción')
    : foto_ ? (conIA ? modeloIA.nombre : ($('nombreObj').value.trim() || 'Tu objeto'))
      : st.soloMedir ? (st.etiqueta || 'Lo que querés medir') : TIPOS[st.tipo].nombre;
  const cifras = medidasCompletas() ? `${fmt(m.l)} × ${fmt(m.p)} × ${fmt(m.h)} cm` : '— × — × — cm';
  $('medidaGrande').innerHTML = `<small>${esc(titulo)}</small>${cifras}<span>${esc(NOMBRES.l)} × profundidad × alto</span>`;
}

function cambiarModo(m, soloMedir = false) {
  if (st.modo === m && (m !== 'medidas' || st.soloMedir === soloMedir)) return;
  const clave = (modo, solo) => (modo === 'medidas' && solo ? 'medir' : modo);
  guardadas[clave(st.modo, st.soloMedir)] = { l: st.l, p: st.p, h: st.h, tipo: st.tipo };
  st.modo = m; st.soloMedir = m === 'medidas' && soloMedir; st.etiqueta = null;
  const g = guardadas[clave(m, st.soloMedir)];
  if (st.soloMedir) st.tipo = 'caja';
  else if (m === 'medidas' && st.tipo === 'caja' && !g) st.tipo = 'mesa';
  if (g) { Object.assign(st, { l: g.l, p: g.p, h: g.h }); if (m === 'medidas' && !st.soloMedir) st.tipo = g.tipo; }
  else if (m === 'medidas') { const t = TIPOS[st.tipo]; Object.assign(st, { l: t.l, p: t.p, h: t.h }); }
  else Object.assign(st, { l: null, p: null, h: null });
  for (const k of ['l', 'p', 'h']) $(k).closest('.campo').classList.remove('mal');
  mostrarErrores();
  track('modo', { modo: m });
  if (m !== 'medidas') consultarServidor();
  actualizar();
}
$('modoFoto').addEventListener('click', () => cambiarModo('foto'));
$('modoBuscar').addEventListener('click', () => { cambiarModo('buscar'); if (!$('consulta').value) $('consulta').focus(); });
$('modoMedir').addEventListener('click', () => { cambiarModo('medidas', true); $('l').focus(); });
$('modoMedidas').addEventListener('click', () => cambiarModo('medidas'));

$('tipos').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tipo]'); if (!b) return;
  const t = TIPOS[b.dataset.tipo];
  Object.assign(st, { tipo: b.dataset.tipo, l: t.l, p: t.p, h: t.h, hierro: t.hierro });
  actualizar();
});
$('maderas').addEventListener('click', (e) => { const b = e.target.closest('[data-madera]'); if (b) { st.madera = b.dataset.madera; actualizar(); } });
document.querySelectorAll('[data-est]').forEach((b) => b.addEventListener('click', () => { st.hierro = b.dataset.est === 'hierro'; actualizar(); }));
$('cotasBtn').addEventListener('click', () => { st.cotas = !st.cotas; actualizar(); });
function validarCampo(k) {
  const crudo = $(k).value.trim().replace(',', '.');
  const v = Number(crudo), [a, b] = lim()[k];
  const vacio = crudo === '' && st.modo !== 'medidas';
  const ok = !vacio && crudo !== '' && Number.isFinite(v) && v >= a && v <= b;
  $(k).closest('.campo').classList.toggle('mal', !ok && !vacio);
  return ok ? Math.round(v * 10) / 10 : vacio ? undefined : null;
}
function mostrarErrores() {
  const malos = ['l', 'p', 'h'].filter((k) => $(k).closest('.campo').classList.contains('mal'));
  $('errorMedidas').hidden = !malos.length;
  $('errorMedidas').textContent = malos.map((k) => `El ${NOMBRES[k]} tiene que estar entre ${lim()[k][0]} y ${lim()[k][1]} cm.`).join(' ');
}
for (const k of ['l', 'p', 'h']) {
  $(k).addEventListener('input', () => {
    $(k).closest('.campo').classList.remove('dePublicacion');
    const v = validarCampo(k); mostrarErrores(); ocultarError();
    if (v === undefined && st[k] !== null) { st[k] = null; actualizar(); }
    else if (typeof v === 'number' && v !== st[k]) { st[k] = v; actualizar(); }
  });
  $(k).addEventListener('blur', () => { $(k).value = st[k] == null ? '' : fmt(st[k]); validarCampo(k); mostrarErrores(); });
}
// Foto al frente de la caja y color de los costados (sacado del borde de arriba de la foto).
function texturaDeImagen(img) {
  const c = document.createElement('canvas'), s = Math.min(1, 1024 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  c.width = Math.round((img.naturalWidth || img.width) * s); c.height = Math.round((img.naturalHeight || img.height) * s);
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, 2).data; let r = 0, gg = 0, b = 0, n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, color: new THREE.Color(r / n / 255, gg / n / 255, b / n / 255).convertSRGBToLinear() };
}
$('foto').addEventListener('change', () => {
  const f = $('foto').files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    ({ tex: foto, color: colorFoto } = texturaDeImagen(img));
    URL.revokeObjectURL(img.src);
    actualizar();
    track('foto_subida');
  };
  img.src = URL.createObjectURL(f);
});

// --- Fotos para crear el objeto ---
const ETIQUETAS = ['De frente', 'Costado', 'Atrás', 'Otra'];
const fotos = [null, null, null, null]; // { src: data:… o https://…, mini }
function pintarFotos() {
  $('fotos').innerHTML = fotos.map((f, i) => `<label class="slot${f ? ' lleno' : ''}">${f ? `<img src="${esc(f.mini)}" alt="">` : ''}<input type="file" accept="image/*" ${i === 0 && !f ? 'multiple' : ''} data-i="${i}" aria-label="Foto: ${ETIQUETAS[i]}"><span>${ETIQUETAS[i]}</span>${f ? `<button type="button" class="quitar" data-quitar="${i}" aria-label="Quitar foto">×</button>` : ''}</label>`).join('');
  for (const b of $('fotosLink').querySelectorAll('[data-url]')) b.setAttribute('aria-pressed', fotos.some((f) => f?.src === b.dataset.url));
}
function cargarImagen(src) {
  return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
}
async function comprimir(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await cargarImagen(url);
    const lienzo = (max, calidad) => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', calidad);
    };
    return { src: lienzo(1280, 0.86), mini: lienzo(240, 0.7) };
  } finally { URL.revokeObjectURL(url); }
}
$('fotos').addEventListener('change', async (e) => {
  const inp = e.target.closest('input[type=file]'); if (!inp) return;
  const archivos = [...inp.files].filter((f) => f.type.startsWith('image/')); if (!archivos.length) return;
  let i = Number(inp.dataset.i);
  for (const f of archivos) {
    if (i > 3) break;
    try { fotos[i] = await comprimir(f); } catch (err) { mostrarError('No pudimos abrir esa foto. Probá con otra.'); }
    i++;
    while (archivos.length > 1 && i <= 3 && fotos[i]) i++;
  }
  ocultarError(); pintarFotos();
  track('foto_agregada', { cantidad: fotos.filter(Boolean).length });
});
$('fotos').addEventListener('click', (e) => {
  const b = e.target.closest('[data-quitar]'); if (!b) return;
  e.preventDefault();
  fotos[Number(b.dataset.quitar)] = null;
  // Si se saca la de frente, la siguiente pasa adelante.
  const quedan = fotos.filter(Boolean); fotos.fill(null); quedan.forEach((f, i) => (fotos[i] = f));
  pintarFotos();
});
// --- «¿Lo estás viendo en una página?»: link o captura → el producto exacto, sus fotos y sus medidas ---
let productoActual = null; // lo que devolvió /api/revisar
const precioTexto = (v, mon) => (mon === 'USD' ? 'U$S ' : '$ ') + Math.round(v).toLocaleString('es-UY');
function estadoRevisar(t) { $('revisarEstado').textContent = t || ''; }
function ocupadoRevisar(si) { $('revisarBtn').disabled = si; $('capturaBtn').classList.toggle('ocupado', si); }

// Captura: se achica para mandarla (lado mayor 1568 px, lo que lee mejor la IA) y se guarda entera para recortar la foto.
async function prepararCaptura(archivo) {
  const url = URL.createObjectURL(archivo);
  const img = await cargarImagen(url);
  const s = Math.min(1, 1568 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { img, url, dataUrl: c.toDataURL('image/jpeg', 0.85) };
}
// Recorta la foto del producto que la IA marcó en la captura (con un margen de 2 %).
function recortar(img, [x0, y0, x1, y1]) {
  const W = img.naturalWidth, H = img.naturalHeight, m = 0.02;
  const ax = Math.max(0, (x0 - m) * W), ay = Math.max(0, (y0 - m) * H);
  const bx = Math.min(W, (x1 + m) * W), by = Math.min(H, (y1 + m) * H);
  const lienzo = (max, calidad) => {
    const w = bx - ax, h = by - ay, s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d').drawImage(img, ax, ay, w, h, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', calidad);
  };
  return { src: lienzo(1280, 0.86), mini: lienzo(240, 0.7) };
}

async function revisarPublicacion({ url, archivo }) {
  if (!url && !archivo) return;
  ocupadoRevisar(true); ocultarError();
  estadoRevisar(archivo ? 'Leyendo la captura…' : 'Revisando la publicación…');
  $('producto').hidden = true; $('fotosLink').innerHTML = '';
  let captura = null;
  try {
    if (archivo) captura = await prepararCaptura(archivo);
    const r = await fetch(new URL('revisar', API), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dispositivo, url: url || undefined, captura: captura?.dataUrl }),
    });
    const b = await r.json();
    track('publicacion_revisada', { ok: r.ok, codigo: b.error || null, con_link: !!url, con_captura: !!archivo, ia: !!b.ia, medidas: !!b.producto?.medidas, precio: !!b.producto?.precio });
    if (!r.ok) { estadoRevisar(b.mensaje || 'No pudimos revisar esa publicación. Probá con una captura.'); return; }
    productoActual = b.producto;
    // Nombre
    if (b.producto.nombre) { $('nombreObj').value = b.producto.nombre.slice(0, 60); }
    // Medidas: solo las que dice la publicación o el fabricante; quedan marcadas para que la persona las revise.
    const med = b.producto.medidas;
    for (const k of ['l', 'p', 'h']) $(k).closest('.campo').classList.toggle('dePublicacion', !!med);
    if (med) Object.assign(st, { l: med.l, p: med.p, h: med.h });
    // Fotos: la recortada de la captura y/o las de la página
    if (b.recorte && captura) { const f = recortar(captura.img, b.recorte); const libre = fotos.indexOf(null); fotos[libre >= 0 ? libre : 0] = f; }
    if (b.fotos?.length) {
      $('fotosLink').innerHTML = b.fotos.map((u) => `<button type="button" data-url="${esc(u)}" aria-pressed="false"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('');
      if (!fotos.some(Boolean)) fotos[0] = { src: b.fotos[0], mini: b.fotos[0] };
    }
    pintarFotos(); pintarProducto(b); actualizar();
    estadoRevisar(b.fotos?.length > 1 ? 'Tocá las fotos que muestran el producto entero (hasta 4). La primera va de frente.' : '');
  } catch (e) {
    estadoRevisar('No pudimos revisar esa publicación ahora. Revisá la conexión y probá de nuevo.');
  } finally {
    ocupadoRevisar(false);
    if (captura) URL.revokeObjectURL(captura.url);
  }
}

function pintarProducto(b) {
  const p = b.producto, el = $('producto');
  const foto = fotos.find(Boolean)?.mini || b.fotos?.[0] || '';
  const sub = [p.marca, p.modelo, p.tienda].filter(Boolean).join(' · ');
  const fx = servidor?.cotizacion;
  const precio = p.precio ? `<span class="precioProd">${precioTexto(p.precio, p.moneda)}${p.moneda === 'USD' && fx ? ` <small>(~${precioTexto(p.precio * fx, 'UYU')})</small>` : ''}</span>` : '';
  const med = p.medidas
    ? `<p class="medProd">Medidas ${p.medidas.fuente === 'fabricante' ? 'del fabricante' : 'de la publicación'}: <b>${fmt(p.medidas.l)} × ${fmt(p.medidas.p)} × ${fmt(p.medidas.h)} cm</b>. Ya las pusimos abajo: revisalas antes de crear el objeto.</p>`
    : '<p class="medProd">La publicación no dice las medidas: medilo con una cinta o preguntale al vendedor, y ponelas abajo.</p>';
  el.innerHTML = `<div class="prodTop">${foto ? `<img src="${esc(foto)}" alt="" referrerpolicy="no-referrer">` : ''}<div><b>${esc(p.nombre || 'Producto')}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${precio}</div></div>
    ${med}
    <div class="fila">${servidor?.ia ? '<button class="btn" id="compararBtn" type="button">Buscar más barato</button>' : ''}${p.url ? `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">Ver publicación</a>` : ''}</div>
    <div class="ofertas" id="ofertas"></div>`;
  el.hidden = false;
}

async function compararPrecios() {
  if (!productoActual) return;
  const btn = $('compararBtn');
  btn.disabled = true; btn.textContent = 'Buscando precios…';
  $('ofertas').innerHTML = '<p>Estamos buscando en tiendas de Uruguay. Puede tardar hasta un minuto.</p>';
  try {
    const r = await fetch(new URL('comparar', API), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dispositivo, producto: { ...productoActual, medidas: medidasCompletas() ? { l: st.l, p: st.p, h: st.h } : productoActual.medidas } }),
    });
    const b = await r.json();
    if (!r.ok) { $('ofertas').innerHTML = `<p>${esc(b.mensaje || 'No pudimos buscar precios ahora.')}</p>`; track('precios_buscados', { ok: false, codigo: b.error || null }); return; }
    pintarOfertas(b);
    track('precios_buscados', { ok: true, ofertas: b.ofertas.length, mas_barata: b.ofertas.some((o) => o.ahorro_uyu > 0) });
  } catch (e) {
    $('ofertas').innerHTML = '<p>No pudimos buscar precios ahora. Revisá la conexión y probá de nuevo.</p>';
  } finally { btn.disabled = false; btn.textContent = 'Buscar más barato'; }
}

function pintarOfertas(b) {
  opciones = b.ofertas.map((o) => ({ ...o, medidas: o.coincidencia === 'mismo' && medidasCompletas() ? { l: st.l, p: st.p, h: st.h } : null }));
  opcionSel = -1; pintarOpciones();
  const masBaratas = b.ofertas.filter((o) => b.referencia_uyu === null || o.ahorro_uyu > 0);
  const lista = masBaratas.length ? masBaratas : b.ofertas;
  const mismos = masBaratas.filter((o) => o.coincidencia === 'mismo').length, parecidos = masBaratas.length - mismos;
  const lugares = (n) => (n === 1 ? '1 lugar' : `${n} lugares`);
  const encabezado = !b.ofertas.length
    ? 'No encontramos este producto en otras tiendas de Uruguay.'
    : b.referencia_uyu === null ? 'Estos son los precios que encontramos.'
      : mismos ? `El mismo producto está más barato en ${lugares(mismos)}${parecidos ? ` y hay ${parecidos === 1 ? '1 parecido' : parecidos + ' parecidos'} a menor precio` : ''}.`
        : parecidos ? `No encontramos el mismo más barato, pero hay ${parecidos === 1 ? '1 parecido' : parecidos + ' parecidos'} a menor precio.`
          : 'No lo encontramos más barato: estos son otros precios que vimos.';
  $('ofertas').innerHTML = `<p><b>${encabezado}</b> Precios vistos hoy en internet: confirmalos en cada tienda antes de comprar.${b.cotizacion ? ` Dólar a $ ${String(b.cotizacion).replace('.', ',')} (ExchangeRate-API).` : ''}</p>` +
    lista.map((o) => `<a class="oferta" href="${esc(o.url)}" target="_blank" rel="noopener" data-tienda="${esc(o.tienda)}">
      <span class="tiendaO">${esc(o.tienda)}</span><span class="precioO">${precioTexto(o.precio, o.moneda)}</span>
      <small><span class="chip ${o.coincidencia === 'mismo' ? 'mismo' : ''}">${o.coincidencia === 'mismo' ? 'Mismo producto' : 'Parecido'}</span>${o.moneda === 'USD' ? `~${precioTexto(o.precio_uyu, 'UYU')} · ` : ''}${esc(o.titulo)}${o.nota ? ` · ${esc(o.nota)}` : ''}</small>
      ${o.ahorro_uyu > 0 ? `<span class="ahorro" style="grid-column:1/-1">Ahorrás ~${precioTexto(o.ahorro_uyu, 'UYU')}</span>` : ''}
    </a>`).join('');
}

// --- Opciones: asistente de compras, barra bajo el visor y cajón dentro de la cámara ---
const precioOpcion = (o) => precioTexto(o.precio, o.moneda) + (o.moneda === 'USD' ? ` <small>(~${precioTexto(o.precio_uyu, 'UYU')})</small>` : '');
function visibilidadOpciones() {
  const ver = opciones.length > 0 && st.modo !== 'medidas';
  $('opcionesTira').hidden = !ver;
  $('cajonAR').hidden = !ver;
}
function pintarOpciones() {
  visibilidadOpciones();
  const foto = (o, alt = '') => (o.foto ? `<img src="${esc(o.foto)}" alt="${alt}" loading="lazy">` : '<i></i>');
  $('opcionesTira').innerHTML = opciones.map((o, i) => `<button type="button" data-op="${i}" aria-current="${i === opcionSel}">${foto(o)}<b>${precioTexto(o.precio_uyu, 'UYU')}</b><small>${esc(o.tienda)}</small></button>`).join('');
  const sel = opciones[opcionSel];
  $('cajonLista').innerHTML = opciones.map((o, i) => `<button type="button" data-op="${i}" aria-current="${i === opcionSel}">${foto(o)}${precioTexto(o.precio_uyu, 'UYU')}</button>`).join('')
    + (sel ? `<a href="${esc(sel.url)}" target="_blank" rel="noopener" data-comprar="${opcionSel}">Comprar en ${esc(sel.tienda)}</a>` : '');
  $('opcionesLista').innerHTML = opciones.map((o, i) => `<div class="ofertaIA" aria-current="${i === opcionSel}">
    ${o.foto ? `<img src="${esc(o.foto)}" alt="" loading="lazy">` : '<i>Sin foto</i>'}
    <div><b>${esc(o.titulo)}</b><span class="sub">${esc(o.tienda)}${o.nota ? ' · ' + esc(o.nota) : ''}</span><span class="precioO">${precioOpcion(o)}</span>
      <div class="chips">${o.medidas ? `<span class="chip">${fmt(o.medidas.l)} × ${fmt(o.medidas.p)} × ${fmt(o.medidas.h)} cm</span>` : '<span class="chip">Sin medidas publicadas</span>'}${o.entra === true ? '<span class="chip mismo">Entra en tu espacio</span>' : o.entra === false ? '<span class="chip no">No entra</span>' : ''}${o.en_presupuesto === false ? '<span class="chip no">Pasa tu presupuesto</span>' : ''}${o.coincidencia ? `<span class="chip ${o.coincidencia === 'mismo' ? 'mismo' : ''}">${o.coincidencia === 'mismo' ? 'Mismo producto' : 'Parecido'}</span>` : ''}</div></div>
    <div class="fila"><button class="btn probar" type="button" data-probar="${i}">Probar en mi casa</button><button class="btn" type="button" data-crear="${i}">Crear en 3D</button><a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener" data-comprar="${i}">Comprar</a></div>
  </div>`).join('');
}
function cargarImagenOpcion(src) {
  return new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = mal; i.src = src; });
}
// Probar una opción: una caja a tamaño real con la foto de la publicación (al instante y sin costo).
async function probarOpcion(i) {
  const o = opciones[i]; if (!o) return;
  if (st.modo === 'foto' && modeloIA && st.obj === modeloIA.id && o.coincidencia === 'mismo') {
    opcionSel = i; pintarOpciones();
    aviso(`Es este mismo producto: en ${o.tienda} sale ${precioTexto(o.precio_uyu, 'UYU')}`);
    return;
  }
  if (st.modo !== 'buscar') cambiarModo('buscar');
  opcionSel = i; fotoOpcion = null;
  Object.assign(st, o.medidas ? { l: o.medidas.l, p: o.medidas.p, h: o.medidas.h } : { l: null, p: null, h: null });
  for (const k of ['l', 'p', 'h']) $(k).closest('.campo').classList.toggle('dePublicacion', !!o.medidas);
  pintarOpciones(); actualizar();
  if (o.foto) { try { fotoOpcion = texturaDeImagen(await cargarImagenOpcion(o.foto)); } catch (e) { /* sin foto: caja lisa */ } }
  if (opcionSel !== i) return;
  actualizar();
  if (!o.medidas) aviso('Esta publicación no dice sus medidas: ponelas para verla a tamaño real');
  track('opcion_probada', { tienda: o.tienda, con_medidas: !!o.medidas, posicion: i, en_camara: !!mv.getAttribute('ar-status')?.match(/session|placed/) });
}
// Crear el modelo 3D real de una opción (con Meshy), a partir de su foto.
function crearDesdeOpcion(i) {
  const o = opciones[i]; if (!o) return;
  cambiarModo('foto');
  fotos.fill(null);
  if (o.foto) fotos[0] = { src: new URL(o.foto, location.href).toString(), mini: o.foto };
  $('nombreObj').value = o.titulo.slice(0, 60);
  if (o.medidas) Object.assign(st, { l: o.medidas.l, p: o.medidas.p, h: o.medidas.h });
  pintarFotos(); actualizar();
  $('crearBtn').scrollIntoView({ behavior: 'smooth', block: 'center' });
  aviso(o.foto ? 'Revisá las medidas y tocá «Crear mi objeto en 3D»' : 'Subí fotos del producto para crearlo en 3D');
  track('opcion_a_3d', { tienda: o.tienda });
}
async function buscarOpciones() {
  const consulta = $('consulta').value.trim();
  if (consulta.length < 3) { $('consulta').focus(); return; }
  const entero = (id) => { const v = Number(String($(id).value).replace(/[^\d]/g, '')); return v > 0 ? v : undefined; };
  const dec = (id) => { const v = Number(String($(id).value).replace(',', '.')); return v > 0 ? v : undefined; };
  const espacio = { l: dec('espL'), p: dec('espP'), h: dec('espH') };
  $('buscarBtn').disabled = true; $('resumenIA').hidden = true;
  $('buscarEstado').textContent = 'Buscando opciones en tiendas de Uruguay… puede tardar hasta un minuto.';
  history.replaceState(null, '', linkActual());
  try {
    const r = await fetch(new URL('buscar', API), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dispositivo, consulta, presupuesto: entero('presupuesto'), espacio: espacio.l || espacio.p || espacio.h ? espacio : undefined }),
    });
    const b = await r.json();
    track('busqueda_ia', { ok: r.ok, codigo: b.error || null, opciones: b.opciones?.length || 0, con_presupuesto: !!entero('presupuesto'), con_espacio: !!(espacio.l || espacio.p || espacio.h) });
    if (!r.ok) { $('buscarEstado').textContent = b.mensaje || 'No pudimos buscar ahora.'; return; }
    opciones = b.opciones; opcionSel = -1;
    $('buscarEstado').textContent = opciones.length
      ? `Precios vistos hoy en internet: confirmalos en cada tienda antes de comprar.${b.cotizacion ? ` Dólar a $ ${String(b.cotizacion).replace('.', ',')} (ExchangeRate-API).` : ''}`
      : 'No encontramos opciones con esos datos. Probá con otras palabras o sin presupuesto.';
    if (b.resumen) { $('resumenIA').textContent = b.resumen; $('resumenIA').hidden = false; }
    pintarOpciones();
    const primera = opciones.findIndex((o) => o.medidas);
    if (primera >= 0) probarOpcion(primera); else actualizar();
  } catch (e) {
    $('buscarEstado').textContent = 'No pudimos buscar ahora. Revisá la conexión y probá de nuevo.';
  } finally { $('buscarBtn').disabled = false; }
}
$('buscarBtn').addEventListener('click', buscarOpciones);
$('consulta').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); buscarOpciones(); } });
$('opcionesLista').addEventListener('click', (e) => {
  const p = e.target.closest('[data-probar]'); if (p) { probarOpcion(Number(p.dataset.probar)); mv.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const c = e.target.closest('[data-crear]'); if (c) { crearDesdeOpcion(Number(c.dataset.crear)); return; }
  const a = e.target.closest('[data-comprar]'); if (a) track('comprar_click', { tienda: opciones[Number(a.dataset.comprar)]?.tienda, desde: 'lista' });
});
$('opcionesTira').addEventListener('click', (e) => { const b = e.target.closest('[data-op]'); if (b) probarOpcion(Number(b.dataset.op)); });
// Dentro de la cámara: elegir otra opción la cambia en el mismo lugar, sin salir.
$('cajonLista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-op]'); if (b) { probarOpcion(Number(b.dataset.op)); return; }
  const a = e.target.closest('[data-comprar]'); if (a) track('comprar_click', { tienda: opciones[Number(a.dataset.comprar)]?.tienda, desde: 'camara' });
});
$('cajonAsa').addEventListener('click', () => {
  const cerrado = $('cajonAR').classList.toggle('cerrado');
  $('cajonAsa').setAttribute('aria-expanded', String(!cerrado));
});

$('revisarBtn').addEventListener('click', () => {
  const url = $('linkProd').value.trim();
  if (!url) { $('linkProd').focus(); return; }
  revisarPublicacion({ url });
});
$('linkProd').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('revisarBtn').click(); });
$('capturaInput').addEventListener('change', () => {
  const f = $('capturaInput').files[0]; if (!f) return;
  if (servidor && !servidor.ia) { estadoRevisar('Leer capturas todavía no está activado. Mientras, subí fotos del producto abajo.'); return; }
  revisarPublicacion({ url: $('linkProd').value.trim() || undefined, archivo: f });
  $('capturaInput').value = '';
});
$('producto').addEventListener('click', (e) => { if (e.target.closest('#compararBtn')) compararPrecios(); });
$('producto').addEventListener('click', (e) => { const a = e.target.closest('.oferta'); if (a) track('oferta_click', { tienda: a.dataset.tienda }); });
$('fotosLink').addEventListener('click', (e) => {
  const b = e.target.closest('[data-url]'); if (!b) return;
  const i = fotos.findIndex((f) => f?.src === b.dataset.url);
  if (i >= 0) { fotos[i] = null; const quedan = fotos.filter(Boolean); fotos.fill(null); quedan.forEach((f, j) => (fotos[j] = f)); }
  else { const libre = fotos.indexOf(null); if (libre < 0) { aviso('Ya hay 4 fotos: sacá una para cambiarla'); return; } fotos[libre] = { src: b.dataset.url, mini: b.dataset.url }; }
  pintarFotos();
});
$('nombreObj').addEventListener('input', pintarFicha);

// --- Servidor: cupo, crear y seguir el trabajo ---
let servidor = null;
async function consultarServidor() {
  try { const r = await fetch(new URL('estado?d=' + dispositivo, API), { cache: 'no-store' }); servidor = r.ok ? await r.json() : false; }
  catch (e) { servidor = false; }
  pintarCupo();
}
function pintarCupo() {
  const t = $('cupoTexto');
  if (servidor === null) { t.textContent = ''; return; }
  const ocupado = !!siguiendo;
  if (ocupado) { t.textContent = ''; $('crearBtn').disabled = true; return; }
  if (!servidor || !servidor.motor) { t.textContent = 'Crear objetos desde fotos todavía no está disponible acá. Mientras tanto podés elegir un mueble y ponerle tus medidas.'; $('crearBtn').disabled = true; return; }
  if (!servidor.hay_lugar_hoy) { t.textContent = 'Hoy ya se crearon todos los objetos disponibles. Probá de nuevo mañana.'; $('crearBtn').disabled = true; return; }
  if (admin) { t.textContent = 'Modo administrador: sin límite por celular.'; $('crearBtn').disabled = ocupado; return; }
  if (servidor.gratis_restantes > 0) { t.textContent = servidor.gratis_restantes === 1 ? 'Tenés 1 objeto gratis en este celular.' : `Tenés ${servidor.gratis_restantes} objetos gratis en este celular.`; $('crearBtn').disabled = ocupado; return; }
  t.textContent = 'Ya usaste el objeto gratis de este celular. Si son las mismas fotos, se vuelve a abrir el que ya creaste.';
  $('crearBtn').disabled = ocupado;
}
function mostrarError(m) { $('errorObjeto').hidden = false; $('errorObjeto').textContent = m; }
function ocultarError() { $('errorObjeto').hidden = true; }
function etapa(texto, pct, trabajando, real) {
  $('progreso').hidden = false;
  $('progEtapa').textContent = texto;
  $('progPct').textContent = typeof real === 'number' ? `${Math.round(real)} %` : '';
  if (typeof pct === 'number') $('progBarra').style.width = `${Math.max(2, Math.min(100, pct))}%`;
  $('progreso').classList.toggle('trabajando', !!trabajando);
}
const reloj = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
async function hashFotos(lista) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(lista.join('|')));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

const objetosGuardados = () => { try { return JSON.parse(guardado('lo-veo-objetos')) || []; } catch (e) { return []; } };
function guardarObjeto(o) {
  const lista = [o, ...objetosGuardados().filter((x) => x.id !== o.id)].slice(0, 20);
  guardar('lo-veo-objetos', JSON.stringify(lista)); pintarMisObjetos();
}
function actualizarObjetoGuardado(id, cambios) {
  const lista = objetosGuardados(); const o = lista.find((x) => x.id === id); if (!o) return;
  Object.assign(o, cambios); guardar('lo-veo-objetos', JSON.stringify(lista)); pintarMisObjetos();
}
function pintarMisObjetos() {
  const lista = objetosGuardados();
  const ESTADOS = { listo: 'Listo para ver', fallo: 'No salió: probá con otras fotos', en_cola: 'Creándose…', creando: 'Creándose…', guardando: 'Creándose…' };
  $('misObjetos').innerHTML = lista.map((o) => `<button type="button" data-obj="${esc(o.id)}" aria-current="${st.obj === o.id}">${o.estado === 'listo' ? `<img src="${esc(new URL('miniatura/' + o.id, API))}" alt="" onerror="this.src='${esc(o.mini || '')}'">` : o.mini ? `<img src="${esc(o.mini)}" alt="">` : '<i></i>'}<span><b>${esc(o.nombre)}</b><small>${fmt(o.l)} × ${fmt(o.p)} × ${fmt(o.h)} cm · ${ESTADOS[o.estado] || ''}</small></span></button>`).join('');
  $('bloqueMisObjetos').hidden = st.modo !== 'foto' || !lista.length;
}
$('misObjetos').addEventListener('click', (e) => {
  const b = e.target.closest('[data-obj]'); if (!b) return;
  const o = objetosGuardados().find((x) => x.id === b.dataset.obj); if (!o) return;
  abrirObjeto(o.id, { l: o.l, p: o.p, h: o.h });
  $('mv').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

async function crearObjeto() {
  ocultarError();
  const lista = fotos.filter(Boolean);
  if (!lista.length) { mostrarError('Subí al menos una foto del objeto, de frente.'); return; }
  if (!medidasCompletas()) { mostrarError('Poné las tres medidas en centímetros: ancho, profundidad y alto.'); $(['l', 'p', 'h'].find((k) => st[k] === null)).focus(); return; }
  $('crearBtn').disabled = true;
  etapa('Subiendo tus fotos', 3, true);
  $('progDetalle').textContent = 'Suele tardar de 1 a 3 minutos. Podés cerrar la app: lo seguimos creando y lo encontrás en «Mis objetos».';
  const srcs = lista.map((f) => f.src);
  const nombre = $('nombreObj').value.trim() || 'Mi objeto';
  let r, b;
  try {
    r = await fetch(new URL('generar', API), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dispositivo, fotos: srcs, medidas: { l: st.l, p: st.p, h: st.h }, nombre, hash: await hashFotos(srcs), admin: admin || undefined }),
    });
    b = await r.json();
  } catch (e) { r = { ok: false, status: 0 }; b = { mensaje: 'No hay conexión con el servidor. Revisá internet y probá de nuevo.' }; }
  if (!r.ok) {
    $('progreso').hidden = true; $('crearBtn').disabled = false;
    mostrarError(b.mensaje || 'No se pudo crear el objeto. Probá de nuevo.');
    track('objeto_rechazado', { codigo: b.error || null, status: r.status });
    consultarServidor();
    return;
  }
  track('objeto_pedido', { fotos: srcs.length, origen: srcs.some((s) => s.startsWith('https://')) ? 'link' : 'foto', reutilizado: !!b.reutilizado });
  guardarObjeto({ id: b.id, nombre, l: st.l, p: st.p, h: st.h, creado: Date.now(), mini: lista[0].mini, estado: b.estado });
  consultarServidor();
  seguir(b.id, Date.now());
}
$('crearBtn').addEventListener('click', crearObjeto);

let siguiendo = null;
async function seguir(id, desde = Date.now()) {
  siguiendo = id; guardar('lo-veo-activo', id);
  $('crearBtn').disabled = true; ocultarError();
  etapa('Consultando tu objeto', 4, true);
  while (siguiendo === id) {
    let r, t;
    try { r = await fetch(new URL(`trabajo/${id}?d=${dispositivo}`, API), { cache: 'no-store' }); t = await r.json(); }
    catch (e) { etapa('Sin conexión: reintentando…', null, true); await espera(5000); continue; }
    if (r.status === 404) { $('progreso').hidden = true; mostrarError('Ese objeto ya no existe.'); actualizarObjetoGuardado(id, { estado: 'fallo' }); break; }
    if (!r.ok) { await espera(5000); continue; }
    if (t.creado) desde = t.creado;
    actualizarObjetoGuardado(id, { estado: t.estado });
    if (t.estado === 'listo') {
      etapa('¡Listo! Abriendo tu objeto', 100, false);
      track('objeto_listo', { segundos: Math.round((Date.now() - desde) / 1000) });
      await cargarObjeto(id, t);
      break;
    }
    if (t.estado === 'fallo') {
      $('progreso').hidden = true;
      mostrarError(`${t.mensaje} No se te descontó el objeto gratis.`);
      track('objeto_fallo');
      break;
    }
    if (t.estado === 'en_cola') etapa(t.cola ? `En la fila: ${t.cola} antes que vos` : 'En la fila: ya empieza', 6, true);
    else if (t.estado === 'creando') etapa('Creando la forma y la textura', 8 + t.progreso * 0.86, true, t.progreso);
    else if (t.estado === 'guardando') etapa('Guardando tu objeto', 96, true);
    $('progDetalle').textContent = `Lleva ${reloj(Date.now() - desde)}. Suele tardar de 1 a 3 minutos. Podés cerrar la app: lo seguimos creando y lo encontrás en «Mis objetos».`;
    await espera(Math.min(10, Math.max(2, t.esperar || 4)) * 1000);
  }
  if (siguiendo === id) { siguiendo = null; guardar('lo-veo-activo', null); }
  pintarCupo();
}

async function bajarModelo(id) {
  if (precarga?.id === id) { const ab = await precarga.glb; if (ab) return ab; }
  const r = await fetch(new URL('modelo/' + id, API));
  if (!r.ok) throw new Error('modelo ' + r.status);
  return r.arrayBuffer();
}
async function cargarObjeto(id, t) {
  try {
    const glb = leerGLB(await bajarModelo(id));
    modeloIA = { id, glb, caja: cajaGLB(glb.json), nombre: t.nombre || 'Mi objeto' };
  } catch (e) {
    abriendo = null;
    $('progreso').hidden = true; mostrarError('No se pudo abrir el objeto. Probá de nuevo en un momento.'); actualizar(); return;
  }
  abriendo = null;
  // Quien creó el objeto deja guardada una versión liviana para todos los que abran el link.
  if (t.aligerar) setTimeout(aligerarYSubir, 2500, modeloIA);
  st.obj = id;
  if (!medidasCompletas()) Object.assign(st, t.medidas);
  if (!$('nombreObj').value) $('nombreObj').value = modeloIA.nombre;
  $('progreso').hidden = true;
  $('parecidoGracias').hidden = true;
  revelarProximo = true;
  pintarMisObjetos();
  actualizar();
  if (mv.getBoundingClientRect().bottom < 80) mv.scrollIntoView({ behavior: 'smooth', block: 'start' });
  track('objeto_visto', { obj: id });
}

async function aligerarYSubir(m) {
  try {
    const liviano = await aligerarGLB(m.glb);
    if (!liviano) return;
    const cuerpo = escribirGLB(liviano);
    const r = await fetch(new URL('aligerado/' + m.id, API), {
      method: 'POST',
      headers: { 'content-type': 'model/gltf-binary', 'x-dispositivo': dispositivo, ...(admin ? { 'x-admin': admin } : {}) },
      body: cuerpo,
    });
    track('objeto_aligerado', { ok: r.ok, antes_kb: Math.round((m.glb.bin.length) / 1024), despues_kb: Math.round(cuerpo.byteLength / 1024) });
  } catch (e) { track('objeto_aligerado', { ok: false }); }
}

async function abrirObjeto(id, dims) {
  if (st.modo !== 'foto') cambiarModo('foto');
  if (dims && ['l', 'p', 'h'].every((k) => typeof dims[k] === 'number')) Object.assign(st, dims);
  ocultarError();
  if (modeloIA?.id === id) { st.obj = id; actualizar(); return; }
  abriendo = id;
  let r, t;
  try {
    if (precarga?.id === id && (t = await precarga.trabajo)) r = { ok: !t.error };
    else { r = await fetch(new URL(`trabajo/${id}?d=${dispositivo}`, API), { cache: 'no-store' }); t = await r.json(); }
  } catch (e) { abriendo = null; mostrarError('No hay conexión con el servidor para abrir este objeto.'); return; }
  if (!r.ok) { abriendo = null; mostrarError(t.mensaje || 'Ese objeto no existe.'); actualizar(); return; }
  if (t.estado === 'listo') await cargarObjeto(id, t);
  else { abriendo = null; if (t.estado === 'fallo') mostrarError(t.mensaje); else seguir(id, t.creado); actualizar(); }
}

document.querySelectorAll('[data-parecido]').forEach((b) => b.addEventListener('click', () => {
  const si = b.dataset.parecido === '1';
  fetch(new URL('opinion/' + st.obj, API), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parecido: si }) }).catch(() => {});
  track('objeto_opinion', { obj: st.obj, parecido: si });
  $('parecidoGracias').hidden = false;
  $('parecidoGracias').textContent = si
    ? '¡Buenísimo! Tocá «Ver en mi casa» para verlo a tamaño real con la cámara.'
    : 'Gracias, lo vamos a revisar. Lo que más ayuda: 3 o 4 fotos reales (de frente, de costado y de atrás), con el objeto entero y el fondo despejado.';
}));
$('ajusteAviso').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ajuste]'); if (!b) return;
  st.ajuste = b.dataset.ajuste; track('objeto_ajuste', { ajuste: st.ajuste }); actualizar();
});
function pintarAjuste() {
  const a = $('ajusteAviso');
  if (!(st.modo === 'foto' && modeloIA && st.obj === modeloIA.id && ajusteInfo?.deforma && objetosGuardados().some((o) => o.id === st.obj))) { a.hidden = true; return; }
  const r = ajusteInfo.real;
  a.hidden = false;
  a.innerHTML = `<p><b>La forma creada no coincide del todo con tus medidas.</b> ${st.ajuste === 'forma'
    ? `Para no deformarlo, quedó en <b>${fmt(r.l)} × ${fmt(r.p)} × ${fmt(r.h)} cm</b> (vos pusiste ${fmt(st.l)} × ${fmt(st.p)} × ${fmt(st.h)}). Revisá tus medidas o forzalo a las tres.`
    : 'Está forzado a tus tres medidas, así que la forma puede verse estirada o aplastada.'}</p>
  <div class="fila"><button class="btn" data-ajuste="forma" aria-pressed="${st.ajuste === 'forma'}">Mantener la forma</button><button class="btn" data-ajuste="exacto" aria-pressed="${st.ajuste === 'exacto'}">Forzar mis 3 medidas</button></div>`;
}

// Link y WhatsApp
function linkActual() {
  const u = new URL(location.href.split('?')[0].split('#')[0]);
  let p;
  if (st.modo === 'buscar') {
    p = { modo: 'buscar' };
    const c = $('consulta').value.trim(); if (c) p.q = c.slice(0, 200);
  } else if (st.modo === 'foto') {
    p = st.obj && medidasCompletas() ? { v: 1, obj: st.obj, l: st.l, p: st.p, h: st.h } : { modo: 'foto' };
    if (st.obj && st.ajuste === 'exacto') p.aj = 'exacto';
    if (TIENDA !== GENERICA) p.tienda = TIENDA.id;
  } else {
    p = { v: 1, t: st.tipo, l: st.l, p: st.p, h: st.h, ...(st.soloMedir ? { modo: 'medir' } : {}) };
    if (TIENDA !== GENERICA) p.tienda = TIENDA.id;
    if (st.tipo !== 'caja') p.m = st.madera;
    if (!SIN_ESTRUCTURA.includes(st.tipo)) p.e = st.hierro ? 'hierro' : 'madera';
  }
  if (!st.cotas) p.c = 0;
  if (st.ref) p.ref = st.ref;
  u.search = new URLSearchParams(p).toString();
  return u.toString();
}
function mensajeWA() {
  if (st.modo === 'foto') {
    const r = ajusteInfo?.real || st;
    const medidas = `${modeloIA?.nombre || 'mi objeto'} de ${fmt(r.l)} × ${fmt(r.p)} × ${fmt(r.h)} cm (ancho × profundidad × alto)`;
    return TIENDA === GENERICA
      ? `Mirá cómo queda: ${medidas}. Abrí el link y miralo a tamaño real en tu casa con la cámara:\n${linkActual()}`
      : `Hola! Lo vi en mi casa con la cámara: ${medidas}. ¿Me pasás el precio?` + (st.ref ? `\nRef: ${st.ref}` : '') + `\n${linkActual()}`;
  }
  const t = TIPOS[st.tipo].nombre.toLowerCase();
  const tono = MADERAS[st.madera].nombre.toLowerCase();
  const medidas = `${t} de ${fmt(st.l)} cm de ${NOMBRES.l} × ${fmt(st.p)} cm de profundidad × ${fmt(st.h)} cm de alto`;
  if (TIENDA === GENERICA) {
    return `Mirá cómo queda: ${medidas}. Abrí el link y miralo a tamaño real en tu casa con la cámara:\n${linkActual()}`;
  }
  let det = st.tipo === 'caja' ? '' : `, madera ${tono}`;
  if (!SIN_ESTRUCTURA.includes(st.tipo)) det += st.hierro ? ' con estructura de hierro' : ', toda de madera';
  return `Hola! Lo vi en mi casa con la cámara y me gusta: ${medidas}${det}. ¿Me pasás el precio?` +
    (st.ref ? `\nRef: ${st.ref}` : '') + `\n${linkActual()}`;
}
// Con tienda: al WhatsApp de la tienda. Sin tienda: WhatsApp elige el contacto.
$('waBtn').addEventListener('click', () => {
  const destino = TIENDA.whatsapp ? `https://wa.me/${TIENDA.whatsapp}` : 'https://wa.me/';
  $('waBtn').href = `${destino}?text=${encodeURIComponent(mensajeWA())}`;
  track('click_whatsapp', { l: st.l, p: st.p, h: st.h, madera: st.modo === 'foto' ? null : st.madera, obj: st.obj });
});
async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* sigue con el método viejo */ }
  try {
    const ta = Object.assign(document.createElement('textarea'), { value: t, readOnly: true });
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
$('copiarBtn').addEventListener('click', async () => {
  if (await copiarTexto(linkActual())) { aviso('Link copiado'); track('link_copiado'); }
  else aviso('No se pudo copiar: mantené apretada la barra de direcciones');
});
function aviso(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(aviso.t); aviso.t = setTimeout(() => el.classList.remove('on'), 2200); }

// Modelo 3D
const exportador = new GLTFExporter();
let urlModelo = null, pendiente = 0;
// Cámara de una: en el celular, el mueble que se ve en el cielo se arma de antemano (oculto), así
// «Ver en mi casa» abre la cámara en el mismo toque. claveCargada dice qué mueble tiene el visor;
// si se pide el mismo, no se vuelve a armar ni a cargar (no se corta la cámara).
let claveCargada = '', precargado = false, camaraPedida = 0, nPrecarga = 0;
const claveMueble = (s) => JSON.stringify([s.tipo, s.l, s.p, s.h, s.madera, s.hierro, s.cotas]);
const puedeCamara = esMovil && !enApp && !otroNavIOS;

// El objeto creado con IA se lleva a tus medidas. Si sus proporciones difieren más de 10 %
// de las tuyas, por defecto se mantiene la forma (escala pareja según tu medida más grande)
// y se avisa; la persona puede forzar las tres medidas.
// Las cotas se arman aparte y se guardan por medida: al abrir un link se preparan
// mientras el objeto todavía se está bajando.
let cotasGuardadas = { clave: '', glb: null };
function cotasGLB(m) {
  const r = { l: Math.round(m.l * 10) / 10, p: Math.round(m.p * 10) / 10, h: Math.round(m.h * 10) / 10 };
  const clave = `${r.l}|${r.p}|${r.h}`;
  if (cotasGuardadas.clave !== clave) {
    const escena = new THREE.Scene();
    escena.add(cotas(THREE, r.l / 100, r.p / 100, r.h / 100, r));
    cotasGuardadas = { clave, glb: exportador.parseAsync(escena, { binary: true }).then(leerGLB) };
  }
  return cotasGuardadas.glb;
}

async function glbIA() {
  const { min, max } = modeloIA.caja;
  const t0 = { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] };
  const f = { x: st.l / 100 / t0.x, y: st.h / 100 / t0.y, z: st.p / 100 / t0.z };
  const deforma = Math.max(f.x, f.y, f.z) / Math.min(f.x, f.y, f.z) > 1.1;
  let s = f;
  if (deforma && st.ajuste === 'forma') {
    const k = st.l >= st.p && st.l >= st.h ? 'x' : st.h >= st.p ? 'y' : 'z';
    s = { x: f[k], y: f[k], z: f[k] };
  }
  // centrado en el piso: el centro de la base queda en el origen
  const traslacion = [-(min[0] + max[0]) / 2 * s.x, -min[1] * s.y, -(min[2] + max[2]) / 2 * s.z];
  let glb = envolverGLB(modeloIA.glb, [s.x, s.y, s.z], traslacion);
  const real = { l: t0.x * s.x * 100, p: t0.z * s.z * 100, h: t0.y * s.y * 100 };
  ajusteInfo = { deforma, real };
  if (st.cotas) glb = combinarGLB(glb, await cotasGLB(real));
  return escribirGLB(glb);
}

// Sin objeto para mostrar, el visor muestra la escena de ejemplo con el cielo (ver .vacia en index.html).
function visorVacio(si) {
  $('visor').classList.toggle('vacio', si);
  if (si) { $('barraAR').hidden = true; window.__cargarSala?.(); clearTimeout(visorVacio.t); visorVacio.t = setTimeout(precargarDemo, 600); }
}
function vaciarVisor(texto) {
  ajusteInfo = null; pintarAjuste();
  if (!precargado) { mv.removeAttribute('src'); urlModelo = null; claveCargada = ''; }
  visorVacio(true);
  $('cargando').hidden = false; $('cargando').textContent = texto;
  $('arBtn').lastChild.textContent = ' Ver en mi casa';
}
async function generar() {
  const n = ++pendiente; nPrecarga++; // lo que se esté armando de antemano ya no sirve
  let glb, claveNueva = '';
  if (st.modo === 'buscar') {
    if (opcionSel < 0) { vaciarVisor('Buscá lo que querés y tocá «Probar en mi casa» en una opción.'); pintarFicha(); return; }
    if (!medidasCompletas()) { vaciarVisor('Poné las medidas de esta opción para verla a tamaño real.'); pintarFicha(); return; }
    glb = await exportador.parseAsync(armarModelo(THREE, { tipo: 'caja', l: st.l, p: st.p, h: st.h }, { cotas: st.cotas, foto: fotoOpcion?.tex, colorFoto: fotoOpcion?.color }).escena, { binary: true });
    pintarFicha();
  } else if (st.modo === 'foto') {
    if (abriendo && !(modeloIA && st.obj === modeloIA.id)) {
      // Se está bajando el objeto: queda su foto de vista previa en lugar de una caja.
      visorVacio(false); $('cargando').hidden = false; $('cargando').textContent = 'Abriendo el objeto…';
      return;
    }
    if (!medidasCompletas()) {
      vaciarVisor('Subí las fotos y poné las medidas: acá vas a ver el tamaño real.');
      return;
    }
    if (modeloIA && st.obj === modeloIA.id) glb = await glbIA();
    else { ajusteInfo = null; glb = await exportador.parseAsync(armarModelo(THREE, { tipo: 'caja', l: st.l, p: st.p, h: st.h }, { cotas: st.cotas }).escena, { binary: true }); }
    pintarFicha(); pintarAjuste();
  } else {
    claveNueva = foto ? '' : claveMueble(st);
    // El mismo mueble que ya está cargado (por ejemplo, el que se armó para abrir la cámara de una): no se recarga.
    if (claveNueva && claveNueva === claveCargada && urlModelo && mv.src === urlModelo) {
      precargado = false; alCargar();
      if (mv.loaded) abrirCamaraPedida(); // si todavía carga, la abre el evento «load»
      return;
    }
    glb = await exportador.parseAsync(armarModelo(THREE, { tipo: st.tipo, l: st.l, p: st.p, h: st.h }, { madera: st.madera, hierro: st.hierro, cotas: st.cotas, foto, colorFoto }).escena, { binary: true });
  }
  if (n !== pendiente) return;
  claveCargada = claveNueva; precargado = false;
  const nueva = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  if (revelarProximo) { revelarProximo = false; mv.classList.remove('revelar'); void mv.offsetWidth; mv.classList.add('revelar'); }
  mv.src = nueva;
  if (urlModelo) setTimeout((u) => URL.revokeObjectURL(u), 4000, urlModelo);
  urlModelo = nueva;
}
let tGen, qr = null;
function actualizar() {
  $('arBtn').setAttribute('aria-disabled', 'true');
  $('arBtn').lastChild.textContent = ' Actualizando…';
  pintarControles();
  history.replaceState(null, '', linkActual());
  if (qr) qr.makeCode(linkActual()); // el QR siempre lleva las medidas que están en pantalla
  clearTimeout(tGen); tGen = setTimeout(generar, st.modo === 'foto' && modeloIA ? 450 : 180);
}

let primera = true;
function alCargar() {
  $('cargando').hidden = true; visorVacio(false);
  if (pendiente && mv.src === urlModelo) { $('arBtn').removeAttribute('aria-disabled'); $('arBtn').lastChild.textContent = ' Ver en mi casa'; }
  if (primera) { primera = false; track('vista_3d'); setTimeout(revisarAR, 900); }
  pintarBarra();
}
mv.addEventListener('load', () => {
  // Armado de antemano: el cielo sigue a la vista… salvo que la persona ya haya tocado «Ver en mi casa» mientras cargaba.
  if (precargado && mv.src === urlModelo && !camaraPedida) { setTimeout(revisarCamaraCielo, 900); return; }
  precargado = false;
  alCargar(); abrirCamaraPedida();
});
// Con el mueble ya armado se sabe si este celular abre la cámara 3D: si no, el botón vuelve a «Probarlo en mi casa» y aparece el aviso.
function revisarCamaraCielo() {
  if (!precargado || mv.canActivateAR) return;
  $('demoProbar').classList.remove('camara'); $('demoProbar').textContent = 'Probarlo en mi casa';
  revisarAR();
}
// Abre la cámara (WebXR en Android, Quick Look en iPhone). Tiene que ser dentro del toque de la persona.
function abrirCamara(desde) {
  if (!puedeCamara || !mv.canActivateAR || !urlModelo) return false;
  visorVacio(false); mv.activateAR();
  track('camara_directa', { desde, objeto: st.etiqueta || st.tipo });
  return true;
}
// Si el mueble no estaba armado, la cámara se abre apenas carga, mientras el celular todavía cuente el toque.
function abrirCamaraPedida() {
  if (!camaraPedida) return;
  const aTiempo = performance.now() - camaraPedida < 4000 && navigator.userActivation?.isActive !== false;
  camaraPedida = 0;
  if (aTiempo) abrirCamara('al_cargar');
}
// Arma el mueble del cielo sin mostrarlo (solo en celulares que pueden abrir la cámara).
async function precargarDemo() {
  const sirve = () => puedeCamara && st.modo !== 'medidas' && $('visor').classList.contains('vacio');
  if (!sirve()) return;
  const t = TIPOS[demo], m = { tipo: demo, l: t.l, p: t.p, h: t.h, madera: st.madera, hierro: t.hierro, cotas: st.cotas };
  const clave = claveMueble(m);
  if (clave === claveCargada && urlModelo) return;
  const n = ++nPrecarga;
  const glb = await exportador.parseAsync(armarModelo(THREE, { tipo: m.tipo, l: m.l, p: m.p, h: m.h }, { madera: m.madera, hierro: m.hierro, cotas: m.cotas }).escena, { binary: true });
  if (n !== nPrecarga || demo !== m.tipo || !sirve()) return;
  const nueva = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  precargado = true; claveCargada = clave;
  mv.src = nueva;
  if (urlModelo) setTimeout((u) => URL.revokeObjectURL(u), 4000, urlModelo);
  urlModelo = nueva;
}
mv.addEventListener('ar-status', (e) => {
  if (e.detail.status === 'session-started') track('ar_inicio', { modo_ar: 'webxr', obj: st.obj });
  if (e.detail.status === 'object-placed') track('ar_colocado', { modo_ar: 'webxr', obj: st.obj });
  if (e.detail.status === 'failed') { track('ar_fallo'); aviso('Este celular no pudo abrir la cámara en 3D'); }
});
$('arBtn').addEventListener('click', () => { if (esIOS) track('ar_intento', { modo_ar: 'quick-look', obj: st.obj }); });

// --- Escena de ejemplo (estilo «cielo»): el objeto flota sobre nubes con su nombre gigante detrás, y se prueba en tu casa ---
// Todo en % del escenario cuadrado. caja: [x, y, ancho, alto] del recorte; palabra: el nombre gigante (fs: tamaño en % del ancho
// del visor para que entre; py: dónde arranca); ety: altura de «A tamaño real»; ancho: [y, x0, x1]; alto: [x, y0, y1].
const DEMO = {
  sillon: { caja: [18, 51.2, 64, 25.55], px: [1072, 428], palabra: 'SILLÓN', fs: 27.6, py: 38.5, ety: 0.315, ancho: [80.5, 18.6, 81.4], alto: [83.6, 51.2, 76.75] },
  rack: { caja: [25, 44.4, 50, 32.36], px: [856, 554], palabra: 'RACK', fs: 33.6, py: 30.5, ety: 0.3, ancho: [80.5, 25.6, 74.4], alto: [76.6, 63.8, 76.75] },
  estante: { caja: [37.45, 32.75, 25.1, 44], px: [454, 796], palabra: 'ESTANTE', fs: 20.9, py: 37.5, ety: 0.285, ancho: [80.5, 37.8, 62.2], alto: [64.2, 32.75, 76.75] },
};
let demo = 'sillon';
function pintarDemo() {
  const d = DEMO[demo], t = TIPOS[demo], e = $('escena');
  const [ox, oy, ow, oh] = d.caja, [ay, ax0, ax1] = d.ancho, [hx, hy0, hy1] = d.alto;
  e.style.cssText = `--ox:${ox}%;--oy:${oy}%;--ow:${ow}%;--oh:${oh}%;--py:${d.py}%;--fs:${d.fs}`;
  $('vacia').style.setProperty('--ety', d.ety);
  $('palabra').textContent = d.palabra;
  $('trazoAncho').setAttribute('d', `M${ax0} ${ay}H${ax1}`);
  $('tickAncho').setAttribute('d', `M${ax0} ${ay - 1.1}V${ay + 1.1}M${ax1} ${ay - 1.1}V${ay + 1.1}`);
  $('trazoAlto').setAttribute('d', `M${hx} ${hy0}V${hy1}`);
  $('tickAlto').setAttribute('d', `M${hx - 1} ${hy0}H${hx + 1}M${hx - 1} ${hy1}H${hx + 1}`);
  const base = +(oy + oh - 2).toFixed(2);
  $('trazoExt').setAttribute('d', `M${+(hx - 3).toFixed(2)} ${hy0}H${+(hx - 0.8).toFixed(2)}M${ax0} ${base}V${+(ay - 1.4).toFixed(2)}M${ax1} ${base}V${+(ay - 1.4).toFixed(2)}`);
  Object.assign($('pillAncho').style, { left: (ax0 + ax1) / 2 + '%', top: ay + '%' });
  Object.assign($('pillAlto').style, { left: hx + '%', top: (hy0 + hy1) / 2 + '%' });
  $('pillAncho').textContent = `${fmt(t.l)} cm`;
  $('pillAlto').textContent = `${fmt(t.h)} cm`;
}
async function elegirDemo(k) {
  if (k === demo || !DEMO[k]) return;
  demo = k;
  const t = TIPOS[k], e = $('escena'), img = $('escenaObj');
  for (const b of $('demoChips').querySelectorAll('[data-demo]')) if (b.dataset.demo !== 'otro') b.setAttribute('aria-pressed', b.dataset.demo === k);
  $('demoNombre').textContent = t.nombre;
  $('demoMedidas').textContent = `${fmt(t.l)} × ${fmt(t.p)} × ${fmt(t.h)} cm`;
  e.classList.add('cambiando'); e.classList.remove('anima');
  img.src = `img/cielo-1/${k}.webp`; img.width = DEMO[k].px[0]; img.height = DEMO[k].px[1];
  try { await img.decode(); } catch (er) { /* se ve igual cuando cargue */ }
  if (demo !== k) return;
  pintarDemo();
  e.classList.remove('cambiando'); void e.offsetWidth; e.classList.add('anima');
  track('demo_objeto', { objeto: k });
  precargado = false; pintarBarra(); precargarDemo();
}
$('demoChips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-demo]'); if (!b) return;
  if (b.dataset.demo !== 'otro') { elegirDemo(b.dataset.demo); return; }
  track('demo_otro');
  $('modos').scrollIntoView({ behavior: 'smooth', block: 'start' });
  aviso('Escribí qué querés, subí una foto o poné sus medidas');
});
// Probar en tu casa un mueble con medidas típicas (desde la sala o desde la lista de abajo).
function probarTipo(tipo, desde) {
  const t = TIPOS[tipo];
  cambiarModo('medidas');
  Object.assign(st, { tipo, l: t.l, p: t.p, h: t.h, hierro: t.hierro });
  const listo = claveMueble(st) === claveCargada && !!urlModelo && mv.src === urlModelo && mv.loaded;
  if (!listo) revelarProximo = true;
  actualizar();
  track('probar_rapido', { objeto: tipo, desde });
  // En el celular, la cámara se abre en este mismo toque (o apenas el mueble esté armado).
  if (listo && abrirCamara(desde)) return;
  if (listo && puedeCamara && !mv.canActivateAR) revisarAR(); // ya se sabe que acá no se abre la cámara 3D
  if (puedeCamara && !salidaMotivo) camaraPedida = performance.now();
  if (esMovil && sinCamara()) { aviso('Así lo ves en 3D. Para la cámara, abrilo en ' + (esIOS ? 'Safari' : 'Chrome')); return; }
  if (desde !== 'sala') window.scrollTo({ top: 0, behavior: 'smooth' });
  aviso(puedeCamara ? 'Abriendo la cámara…' : 'Tocá «Ver en mi casa» para abrir la cámara');
}
$('demoProbar').addEventListener('click', () => probarTipo(demo, 'sala'));
if (puedeCamara) { $('demoProbar').classList.add('camara'); $('demoProbar').innerHTML = $('arBtn').querySelector('svg').outerHTML + 'Ver en mi casa'; }
// Con el cielo a la vista, el mueble se arma de antemano para que la cámara abra de una.
if ($('visor').classList.contains('vacio')) setTimeout(precargarDemo, 900);
$('rapidos').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tipoRapido) { probarTipo(b.dataset.tipoRapido, 'lista'); return; }
  cambiarModo('medidas', true);
  Object.assign(st, { tipo: 'caja', l: Number(b.dataset.l), p: Number(b.dataset.p), h: Number(b.dataset.h) });
  st.etiqueta = b.dataset.caja;
  revelarProximo = true; actualizar();
  if (puedeCamara && !salidaMotivo) camaraPedida = performance.now();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  aviso(puedeCamara ? 'Abriendo la cámara…' : 'Cambiá las medidas por las tuyas y tocá «Ver en mi casa»');
  track('probar_rapido', { objeto: b.dataset.caja, desde: 'lista' });
});
$('cierreBtn').addEventListener('click', () => { track('cierre_click'); window.scrollTo({ top: 0, behavior: 'smooth' }); });
// Las otras fotos se bajan sin apuro cuando la sala ya se vio (no en «ahorro de datos»).
if ($('escena').dataset.cargada && !navigator.connection?.saveData) {
  setTimeout(() => { for (const k of Object.keys(DEMO)) if (k !== demo) new Image().src = `img/cielo-1/${k}.webp`; }, 4500);
}

// Botón fijo «Ver en mi casa» en el celular, cuando el visor quedó arriba y hay un objeto listo.
var visorEnPantalla = true;
function pintarBarra() {
  // Con el cielo a la vista, la barra abre la cámara con el mueble que se está mostrando (ya armado).
  const enCielo = $('visor').classList.contains('vacio');
  const ver = !visorEnPantalla && (enCielo ? puedeCamara && precargado && mv.loaded && mv.canActivateAR : !!urlModelo && $('arBtn').getAttribute('aria-disabled') !== 'true');
  $('barraAR').hidden = !ver;
  if (!ver) return;
  if (enCielo) { const t = TIPOS[demo]; $('barraNombre').textContent = t.nombre; $('barraMedidas').textContent = `${fmt(t.l)} × ${fmt(t.p)} × ${fmt(t.h)} cm`; return; }
  $('barraNombre').textContent = $('medidaGrande').querySelector('small')?.textContent || 'Tu objeto';
  $('barraMedidas').textContent = medidasCompletas() ? `${fmt(st.l)} × ${fmt(st.p)} × ${fmt(st.h)} cm` : '';
}
if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { visorEnPantalla = en.isIntersecting; pintarBarra(); }, { threshold: 0.2 }).observe(mv);
mv.addEventListener('load', pintarBarra);
$('barraBtn').addEventListener('click', () => {
  if ($('visor').classList.contains('vacio')) { probarTipo(demo, 'barra'); return; }
  track('barra_ar', { puede_ar: !!mv.canActivateAR });
  if (mv.canActivateAR) mv.activateAR(); else if (!sinCamara()) window.scrollTo({ top: 0, behavior: 'smooth' });
});

function revisarAR() {
  if (!esMovil) {
    $('bloqueQR').hidden = false;
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    sc.onload = () => { qr = new QRCode($('qr'), { text: linkActual(), width: 112, height: 112 }); };
    document.head.appendChild(sc);
    return;
  }
  if (mv.canActivateAR) return;
  mostrarSalida(enApp ? 'app' : otroNavIOS ? 'navegador' : esAndroid && !esChromeAndroid ? 'navegador' : 'sin_ra');
  track('ar_no_disponible', { enApp, motivo: salidaMotivo });
}

// Cuando este navegador no puede abrir la cámara: un aviso arriba con un botón para pasar a Safari o Chrome.
let salidaMotivo = '';
const linkAfuera = () => new URL(linkActual(), location.href).href;
function mostrarSalida(motivo) {
  if (salidaMotivo === motivo) return;
  salidaMotivo = motivo;
  const el = $('salida');
  const nav = esIOS ? 'Safari' : 'Chrome';
  let html;
  if (motivo === 'sin_ra') {
    html = esIOS
      ? `<b>Este iPhone no abre la cámara 3D.</b><span>Hace falta un iPhone 6s o más nuevo. Igual lo podés ver en 3D, con sus medidas, y girarlo con el dedo.</span>`
      : `<b>Tu celular todavía no tiene activada la realidad aumentada.</b><span>Si es compatible, instalá «Servicios de Google Play para RA» y volvé a abrir el link. Igual lo podés ver en 3D con sus medidas.</span><div class="fila"><a class="btn" href="https://play.google.com/store/apps/details?id=com.google.ar.core" target="_blank" rel="noopener">Instalar desde Google Play</a></div>`;
  } else {
    const titulo = motivo === 'app' ? `Para verlo con la cámara, abrilo en ${nav}.` : `Este navegador no abre la cámara 3D. Abrilo en ${nav}.`;
    const ayuda = motivo !== 'app' ? 'Si no se abre, copiá el link y pegalo en ' + nav + '.'
      : esIOS ? 'Si no se abre, tocá ··· o el ícono de compartir y elegí «Abrir en Safari» o «Abrir en el navegador».'
        : 'Si no se abre, tocá ⋮ y elegí «Abrir en Chrome» o «Abrir en el navegador».';
    html = `<b>${titulo}</b><div class="fila"><a class="btn" id="salidaAbrir" href="#">Abrir en ${nav}</a><button class="btn sec" type="button" id="salidaCopiar">Copiar link</button></div><small>${ayuda}</small>`;
  }
  el.innerHTML = html; el.hidden = false;
  $('salidaAbrir')?.addEventListener('click', (e) => {
    const u = linkAfuera();
    // iPhone: «x-safari-https://» abre Safari desde muchas apps (algunas, como Instagram, lo bloquean).
    // Android: un «intent» a Chrome; si no está Chrome, abre el navegador del celular.
    e.currentTarget.href = esIOS ? 'x-safari-' + u
      : `intent://${u.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u)};end`;
    track('salida_navegador', { motivo });
  });
  $('salidaCopiar')?.addEventListener('click', async () => {
    aviso(await copiarTexto(linkAfuera()) ? `Link copiado: pegalo en ${nav}` : 'No se pudo copiar: mantené apretado el link para copiarlo');
  });
}
// En una app o un navegador que seguro no abre la cámara, se avisa de entrada (no hace falta esperar al 3D).
if (esMovil && (enApp || otroNavIOS)) mostrarSalida(enApp ? 'app' : 'navegador');
// Si alguien toca un botón de cámara donde no se puede, se lo lleva al aviso.
function sinCamara() {
  if (!salidaMotivo) return false;
  $('salida').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('salida').classList.remove('resalta'); void $('salida').offsetWidth; $('salida').classList.add('resalta');
  return true;
}

// App instalable: Android muestra el botón; iPhone, cómo agregarla a inicio.
if (q.get('origen') === 'app') { try { window.posthog?.register({ abierta_desde: 'app' }); } catch (e) {} track('abre_app'); }
const instalada = matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches || navigator.standalone;
$('vender').hidden = TIENDA !== GENERICA || !!instalada || !!objURL;
// El menú lleva a esas secciones: si no están, se oculta. En las tiendas va su frase debajo de la marca.
$('nav').hidden = $('vender').hidden;
$('marcaSub').hidden = TIENDA === GENERICA;
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); pedidoInstalar = e;
  if (!instalada) { $('bloqueInstalar').hidden = false; $('instalarBtn').hidden = false; }
});
$('instalarBtn').addEventListener('click', async () => {
  if (!pedidoInstalar) return;
  pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice; pedidoInstalar = null;
  track('instalar_respuesta', { resultado: r.outcome });
  if (r.outcome === 'accepted') $('bloqueInstalar').hidden = true;
});
window.addEventListener('appinstalled', () => { $('bloqueInstalar').hidden = true; track('app_instalada'); });
if (esIOS && !enApp && !instalada) {
  $('bloqueInstalar').hidden = false;
  $('textoInstalar').innerHTML = '<b>Tenela como app</b>Tocá el botón de compartir y elegí «Agregar a inicio».';
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

pintarFotos();
pintarMisObjetos();
const consultarServidorListo = st.modo !== 'medidas' ? consultarServidor() : Promise.resolve();
// Un link del asistente (?modo=buscar&q=…) repite la búsqueda (sale de la caché del servidor).
if (!modoPedido) consultarServidorListo.then(() => { if (servidor && !servidor.ia && st.modo === 'buscar' && !opciones.length) cambiarModo('foto'); });
if (st.modo === 'buscar' && q.get('q')) { $('consulta').value = q.get('q').slice(0, 200); consultarServidorListo.then(buscarOpciones); }
// Llegó desde «Compartir» en otra app (Android con la app instalada): se revisa sola.
if (st.modo === 'foto' && (q.get('link') || /^[A-Za-z0-9]{12}$/.test(q.get('compartido') || ''))) {
  const linkCompartido = q.get('link') || undefined;
  if (linkCompartido) $('linkProd').value = linkCompartido;
  (async () => {
    let archivo;
    if (q.get('compartido')) {
      try { const r = await fetch(new URL('compartido/' + q.get('compartido'), API)); if (r.ok) { const bl = await r.blob(); archivo = new File([bl], 'captura.jpg', { type: bl.type }); } } catch (e) { /* sigue con el link */ }
    }
    await consultarServidorListo;
    track('compartido_desde_app', { con_link: !!linkCompartido, con_captura: !!archivo });
    revisarPublicacion({ url: linkCompartido, archivo });
  })();
}
if (objURL) { abriendo = objURL; if (st.cotas && medidasCompletas()) cotasGLB(st); }
actualizar();
// Un link con ?obj= abre ese objeto; si no, se retoma el que se estaba creando.
if (objURL) abrirObjeto(objURL, medidasCompletas() ? { l: st.l, p: st.p, h: st.h } : null);
else if (st.modo === 'foto' && guardado('lo-veo-activo')) abrirObjeto(guardado('lo-veo-activo'));
