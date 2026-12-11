// Herramientas para archivos GLB que trabajan sobre su estructura, sin decodificar texturas:
// así el celular no tiene que abrir y volver a comprimir imágenes de 2K para escalar un objeto.
//
// leerGLB / escribirGLB   separar y volver a juntar el JSON y los datos binarios
// cajaGLB                 medidas reales del objeto (con las transformaciones de sus nodos)
// envolverGLB             escalar y mover todo el objeto con un nodo nuevo
// combinarGLB             sumar otro GLB (las cotas) dentro del mismo archivo
// aligerarGLB             recomprimir texturas a JPEG (solo lo usa quien creó el objeto, una vez)

const MAGIA = 0x46546c67, T_JSON = 0x4e4f534a, T_BIN = 0x004e4942;
const alinear = (n) => (n + 3) & ~3;

export function leerGLB(ab) {
  const dv = new DataView(ab);
  if (dv.byteLength < 20 || dv.getUint32(0, true) !== MAGIA) throw new Error('El archivo no es un GLB');
  let o = 12, json = null, bin = new Uint8Array(0);
  while (o + 8 <= dv.byteLength) {
    const largo = dv.getUint32(o, true), tipo = dv.getUint32(o + 4, true);
    const datos = new Uint8Array(ab, o + 8, largo);
    if (tipo === T_JSON) json = JSON.parse(new TextDecoder().decode(datos));
    else if (tipo === T_BIN) bin = datos;
    o += 8 + largo;
  }
  if (!json) throw new Error('GLB sin JSON');
  return { json, bin };
}

export function escribirGLB({ json, bin }) {
  const j = new TextEncoder().encode(JSON.stringify(json));
  const jLargo = alinear(j.length), bLargo = alinear(bin.length);
  const total = 20 + jLargo + (bin.length ? 8 + bLargo : 0);
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIA, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jLargo, true); dv.setUint32(16, T_JSON, true);
  out.set(j, 20); out.fill(0x20, 20 + j.length, 20 + jLargo);
  if (bin.length) {
    const o = 20 + jLargo;
    dv.setUint32(o, bLargo, true); dv.setUint32(o + 4, T_BIN, true); out.set(bin, o + 8);
  }
  return out.buffer;
}

// --- matrices 4×4 (columna mayor, como glTF) ---
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const r = new Array(16);
  for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) {
    r[c * 4 + f] = a[f] * b[c * 4] + a[4 + f] * b[c * 4 + 1] + a[8 + f] * b[c * 4 + 2] + a[12 + f] * b[c * 4 + 3];
  }
  return r;
}
function matrizNodo(n) {
  if (n.matrix) return n.matrix;
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
    (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
    (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const aplicar = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];

// Caja que ocupa el objeto en metros, usando el mínimo y máximo que glTF guarda de cada malla.
export function cajaGLB(json) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const visitar = (i, padre) => {
    const n = json.nodes[i], m = mul(padre, matrizNodo(n));
    if (n.mesh !== undefined) {
      for (const p of json.meshes[n.mesh].primitives) {
        const a = json.accessors[p.attributes?.POSITION];
        if (!a?.min || !a?.max) continue;
        for (let k = 0; k < 8; k++) {
          const q = aplicar(m, [k & 1 ? a.max[0] : a.min[0], k & 2 ? a.max[1] : a.min[1], k & 4 ? a.max[2] : a.min[2]]);
          for (let e = 0; e < 3; e++) { if (q[e] < min[e]) min[e] = q[e]; if (q[e] > max[e]) max[e] = q[e]; }
        }
      }
    }
    for (const c of n.children || []) visitar(c, m);
  };
  for (const i of json.scenes[json.scene ?? 0].nodes) visitar(i, ID);
  if (!Number.isFinite(min[0])) throw new Error('El objeto no tiene medidas');
  return { min, max };
}

// Escala y mueve todo el objeto: un nodo nuevo «producto» pasa a ser el padre de la escena.
export function envolverGLB({ json, bin }, escala, traslacion) {
  const j = structuredClone(json);
  const escena = j.scenes[j.scene ?? 0];
  j.nodes.push({ name: 'producto', scale: escala, translation: traslacion, children: escena.nodes });
  escena.nodes = [j.nodes.length - 1];
  return { json: j, bin };
}

// Suma el contenido de b (por ejemplo, las cotas) dentro de a, corrigiendo todos los índices.
export function combinarGLB(a, b) {
  const ja = structuredClone(a.json), jb = b.json;
  const desde = alinear(a.bin.length);
  const bin = new Uint8Array(desde + b.bin.length);
  bin.set(a.bin, 0); bin.set(b.bin, desde);
  const o = {};
  for (const k of ['bufferViews', 'accessors', 'images', 'samplers', 'textures', 'materials', 'meshes', 'nodes']) o[k] = (ja[k] || []).length;
  const sumar = (k, lista) => { if (lista?.length) ja[k] = (ja[k] || []).concat(lista); };
  const tex = (t) => (t ? { ...t, index: t.index + o.textures } : t);
  const acc = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v + o.accessors]));

  sumar('bufferViews', (jb.bufferViews || []).map((v) => ({ ...v, buffer: 0, byteOffset: (v.byteOffset || 0) + desde })));
  sumar('accessors', (jb.accessors || []).map((x) => (x.bufferView !== undefined ? { ...x, bufferView: x.bufferView + o.bufferViews } : x)));
  sumar('images', (jb.images || []).map((x) => (x.bufferView !== undefined ? { ...x, bufferView: x.bufferView + o.bufferViews } : x)));
  sumar('samplers', jb.samplers);
  sumar('textures', (jb.textures || []).map((t) => ({
    ...t,
    ...(t.source !== undefined ? { source: t.source + o.images } : {}),
    ...(t.sampler !== undefined ? { sampler: t.sampler + o.samplers } : {}),
  })));
  sumar('materials', (jb.materials || []).map((m) => {
    const r = { ...m };
    for (const k of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) if (m[k]) r[k] = tex(m[k]);
    if (m.pbrMetallicRoughness) {
      r.pbrMetallicRoughness = { ...m.pbrMetallicRoughness };
      for (const k of ['baseColorTexture', 'metallicRoughnessTexture']) if (m.pbrMetallicRoughness[k]) r.pbrMetallicRoughness[k] = tex(m.pbrMetallicRoughness[k]);
    }
    return r;
  }));
  sumar('meshes', (jb.meshes || []).map((me) => ({
    ...me,
    primitives: me.primitives.map((p) => ({
      ...p,
      attributes: acc(p.attributes),
      ...(p.indices !== undefined ? { indices: p.indices + o.accessors } : {}),
      ...(p.material !== undefined ? { material: p.material + o.materials } : {}),
      ...(p.targets ? { targets: p.targets.map(acc) } : {}),
    })),
  })));
  sumar('nodes', (jb.nodes || []).map((n) => ({
    ...n,
    ...(n.mesh !== undefined ? { mesh: n.mesh + o.meshes } : {}),
    ...(n.children ? { children: n.children.map((c) => c + o.nodes) } : {}),
  })));
  ja.scenes[ja.scene ?? 0].nodes.push(...jb.scenes[jb.scene ?? 0].nodes.map((i) => i + o.nodes));
  ja.buffers = [{ byteLength: bin.length }];
  for (const k of ['extensionsUsed', 'extensionsRequired']) {
    const u = [...new Set([...(ja[k] || []), ...(jb[k] || [])])];
    if (u.length) ja[k] = u;
  }
  return { json: ja, bin };
}

// Recomprime las texturas a JPEG: el color hasta 2048 px y el resto (relieve, rugosidad) hasta 1024 px.
// La forma (geometría) queda idéntica byte por byte; el servidor lo verifica antes de guardarlo.
export async function aligerarGLB({ json, bin }, { lado = 2048, ladoOtros = 1024, calidad = 0.82 } = {}) {
  if (!json.images?.length || typeof createImageBitmap !== 'function') return null;
  const j = structuredClone(json);
  const color = new Set(), conAlfa = new Set();
  for (const m of j.materials || []) {
    const bc = m.pbrMetallicRoughness?.baseColorTexture;
    if (!bc) continue;
    const src = j.textures?.[bc.index]?.source;
    color.add(src);
    if (m.alphaMode && m.alphaMode !== 'OPAQUE') conAlfa.add(src);
  }
  const vista = (v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const nuevos = new Map();
  for (let i = 0; i < j.images.length; i++) {
    const im = j.images[i];
    if (im.bufferView === undefined || conAlfa.has(i)) continue;
    const datos = vista(j.bufferViews[im.bufferView]);
    const bmp = await createImageBitmap(new Blob([datos], { type: im.mimeType || 'image/png' }));
    const max = color.has(i) ? lado : ladoOtros, s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
    const lienzo = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    lienzo.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = lienzo.convertToBlob
      ? await lienzo.convertToBlob({ type: 'image/jpeg', quality: calidad })
      : await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', calidad));
    const nuevo = new Uint8Array(await blob.arrayBuffer());
    if (nuevo.length < datos.length * 0.9) { nuevos.set(im.bufferView, nuevo); im.mimeType = 'image/jpeg'; }
  }
  if (!nuevos.size) return null;
  let total = 0;
  const pos = j.bufferViews.map((v, k) => { total = alinear(total); const p = total; total += nuevos.get(k)?.length ?? v.byteLength; return p; });
  const nb = new Uint8Array(total);
  j.bufferViews.forEach((v, k) => {
    const d = nuevos.get(k) || vista(json.bufferViews[k]);
    nb.set(d, pos[k]);
    v.byteOffset = pos[k]; v.byteLength = d.length; v.buffer = 0;
  });
  j.buffers = [{ byteLength: total }];
  return { json: j, bin: nb };
}
