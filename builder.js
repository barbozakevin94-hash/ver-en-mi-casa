// Arma el modelo 3D en metros a partir de medidas en cm.
// La caja envolvente del grupo "producto" mide exactamente L x H x P.
// Las cotas van en un grupo aparte ("cotas") para no alterar esas medidas.

export const TIPOS = {
  mesa:       { nombre: 'Mesa de comedor', l: 180, p: 90,  h: 75,  hierro: true },
  ratona:     { nombre: 'Mesa ratona',     l: 110, p: 60,  h: 42,  hierro: true },
  banco:      { nombre: 'Banco',           l: 150, p: 35,  h: 45,  hierro: true },
  escritorio: { nombre: 'Escritorio',      l: 120, p: 60,  h: 75,  hierro: true },
  rack:       { nombre: 'Rack de TV',      l: 160, p: 40,  h: 50,  hierro: false },
  estante:    { nombre: 'Estantería',      l: 90,  p: 35,  h: 180, hierro: true },
  sillon:     { nombre: 'Sillón',          l: 190, p: 85,  h: 80,  hierro: false },
  caja:       { nombre: 'Otro objeto',     l: 60,  p: 60,  h: 170, hierro: false },
};

export const MADERAS = {
  clara:  { nombre: 'Clara',  base: '#d9b382', veta: '#b98d5a' },
  miel:   { nombre: 'Miel',   base: '#b97a3f', veta: '#8f5a2b' },
  nogal:  { nombre: 'Nogal',  base: '#6e4527', veta: '#4a2c17' },
  negra:  { nombre: 'Negro',  base: '#2b2725', veta: '#1c1917' },
};

const cm = (v) => v / 100;

function texturaMadera(THREE, m) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = m.base; g.fillRect(0, 0, 512, 512);
  let s = 7;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 70; i++) {
    const y = rnd() * 512, a = 2 + rnd() * 6, f = 0.004 + rnd() * 0.01;
    g.strokeStyle = m.veta; g.globalAlpha = 0.12 + rnd() * 0.22; g.lineWidth = 0.6 + rnd() * 2.2;
    g.beginPath();
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin(x * f + i) * a);
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function materiales(THREE, opts) {
  const m = MADERAS[opts.madera] || MADERAS.miel;
  const mapa = opts.texturas === false ? null : texturaMadera(THREE, m);
  return {
    madera: new THREE.MeshStandardMaterial({ color: mapa ? 0xffffff : m.base, map: mapa, roughness: 0.72, name: 'madera' }),
    hierro: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.45, metalness: 0.6, name: 'hierro' }),
    tela: new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.95, name: 'tela' }),
  };
}

// Caja con su esquina inferior en (x0, y0, z0)
function bloque(THREE, grupo, mat, x0, y0, z0, w, h, d) {
  if (w <= 0 || h <= 0 || d <= 0) return;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
  grupo.add(mesh);
}

function patas(THREE, g, M, L, P, alto, hierro) {
  if (hierro) {
    const t = 0.04, e = 0.06; // caño 4x4 cm, retirado 6 cm del borde
    for (const x of [-L / 2 + e, L / 2 - e - t]) {
      bloque(THREE, g, M.hierro, x, 0, -P / 2 + e, t, alto, t);
      bloque(THREE, g, M.hierro, x, 0, P / 2 - e - t, t, alto, t);
      bloque(THREE, g, M.hierro, x, alto - t, -P / 2 + e, t, t, P - 2 * e); // travesaño
      bloque(THREE, g, M.hierro, x, 0, -P / 2 + e, t, t, P - 2 * e);
    }
    bloque(THREE, g, M.hierro, -L / 2 + e, alto - t, -t / 2, L - 2 * e, t, t);
  } else {
    const t = Math.min(0.07, L / 10, P / 6), e = 0.05;
    for (const x of [-L / 2 + e, L / 2 - e - t])
      for (const z of [-P / 2 + e, P / 2 - e - t]) bloque(THREE, g, M.madera, x, 0, z, t, alto, t);
  }
}

const armar = {
  mesa(THREE, g, M, L, P, H, o) { const e = Math.min(0.05, H * 0.12); bloque(THREE, g, M.madera, -L / 2, H - e, -P / 2, L, e, P); patas(THREE, g, M, L, P, H - e, o.hierro); },
  ratona(...a) { armar.mesa(...a); },
  escritorio(...a) { armar.mesa(...a); },
  banco(...a) { armar.mesa(...a); },
  rack(THREE, g, M, L, P, H, o) {
    const e = 0.025, pata = Math.min(0.12, H * 0.25);
    const y0 = pata, hc = H - pata;
    bloque(THREE, g, M.madera, -L / 2, y0, -P / 2, L, e, P);
    bloque(THREE, g, M.madera, -L / 2, H - e, -P / 2, L, e, P);
    bloque(THREE, g, M.madera, -L / 2, y0, -P / 2, e, hc, P);
    bloque(THREE, g, M.madera, L / 2 - e, y0, -P / 2, e, hc, P);
    bloque(THREE, g, M.madera, -e / 2, y0, -P / 2, e, hc, P);
    bloque(THREE, g, M.madera, -L / 2, y0, -P / 2, L, hc, 0.006);
    bloque(THREE, g, M.madera, -L / 2, y0 + hc / 2 - e / 2, -P / 2, L, e, P);
    patas(THREE, g, M, L, P, pata, o.hierro);
  },
  estante(THREE, g, M, L, P, H, o) {
    const e = 0.025, n = Math.max(2, Math.round(H / 0.35));
    const ys = Array.from({ length: n }, (_, i) => 0.06 + i * ((H - 0.06 - e) / (n - 1)));
    if (o.hierro) {
      const t = 0.03;
      for (const x of [-L / 2, L / 2 - t]) {
        for (const z of [-P / 2, P / 2 - t]) bloque(THREE, g, M.hierro, x, 0, z, t, H, t);
        for (const y of ys) bloque(THREE, g, M.hierro, x, y - 0.02, -P / 2, t, 0.02, P);
      }
      for (const y of ys) bloque(THREE, g, M.madera, -L / 2 + t, y, -P / 2, L - 2 * t, e, P);
    } else {
      bloque(THREE, g, M.madera, -L / 2, 0, -P / 2, e, H, P);
      bloque(THREE, g, M.madera, L / 2 - e, 0, -P / 2, e, H, P);
      for (const y of ys) bloque(THREE, g, M.madera, -L / 2 + e, y, -P / 2, L - 2 * e, e, P);
    }
  },
  sillon(THREE, g, M, L, P, H, o) {
    const brazo = Math.min(0.12, L * 0.08), base = Math.min(0.12, H * 0.18), asiento = Math.min(0.45, H * 0.55);
    const resp = Math.min(0.2, P * 0.25);
    bloque(THREE, g, M.madera, -L / 2, 0, -P / 2, L, base, P);
    bloque(THREE, g, M.tela, -L / 2 + brazo, base, -P / 2 + resp, L - 2 * brazo, asiento - base, P - resp);
    bloque(THREE, g, M.tela, -L / 2 + brazo, base, -P / 2, L - 2 * brazo, H - base, resp);
    bloque(THREE, g, M.madera, -L / 2, base, -P / 2, brazo, Math.min(H, asiento + 0.2) - base, P);
    bloque(THREE, g, M.madera, L / 2 - brazo, base, -P / 2, brazo, Math.min(H, asiento + 0.2) - base, P);
  },
  caja(THREE, g, M, L, P, H, o) {
    const lados = new THREE.MeshStandardMaterial({ color: o.colorFoto || 0xdedad3, roughness: 0.6 });
    const frente = o.foto
      ? new THREE.MeshStandardMaterial({ map: o.foto, roughness: 0.6, name: 'foto' })
      : lados;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(L, H, P), [lados, lados, lados, lados, frente, lados]);
    mesh.position.set(0, H / 2, 0);
    g.add(mesh);
  },
};

// Las cotas usan MeshStandardMaterial con emisión (y no MeshBasicMaterial):
// el exportador USDZ de iPhone solo acepta MeshStandardMaterial y descartaba
// las cotas. Base negra + emisión = se ven igual que la imagen, con o sin luz.
function etiqueta(THREE, texto, ancho) {
  const alto = ancho * 0.36;
  let mat;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 184;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 512, 184);
    x.strokeStyle = '#1b6b4a'; x.lineWidth = 14; x.strokeRect(7, 7, 498, 170);
    x.fillStyle = '#12261d'; x.font = 'bold 104px system-ui, Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(texto, 256, 98);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, roughness: 1, metalness: 0, name: 'cota' });
  } else {
    mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, roughness: 1, name: 'cota' });
  }
  // Dos caras espalda con espalda: se lee derecho de los dos lados
  // (en iPhone los planos tienen una sola cara visible).
  const geo = new THREE.PlaneGeometry(ancho, alto);
  const g = new THREE.Group(); g.name = 'etiqueta ' + texto;
  const frente = new THREE.Mesh(geo, mat); frente.position.z = 0.001;
  const dorso = new THREE.Mesh(geo, mat); dorso.rotation.y = Math.PI; dorso.position.z = -0.001;
  g.add(frente, dorso);
  return g;
}

// Medida para mostrar: 12.5 → «12,5»
export const fmt = (v) => String(Math.round(v * 10) / 10).replace('.', ',');

export function cotas(THREE, L, P, H, med) {
  const g = new THREE.Group(); g.name = 'cotas';
  const verde = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x1b6b4a, roughness: 1, metalness: 0, name: 'linea' });
  const r = 0.006, sep = 0.1, tic = 0.05;
  const tam = Math.min(0.32, Math.max(0.1, Math.max(L, H, P) * 0.15));
  const linea = (a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(d.x) || r, Math.abs(d.y) || r, Math.abs(d.z) || r), verde);
    m.position.copy(a).add(b).multiplyScalar(0.5); g.add(m);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // Largo: al frente, a ras del piso
  const zf = P / 2 + sep, y1 = 0.01;
  linea(V(-L / 2, y1, zf), V(L / 2, y1, zf));
  linea(V(-L / 2, 0, zf - tic / 2), V(-L / 2, 0.06, zf + tic / 2));
  linea(V(L / 2, 0, zf - tic / 2), V(L / 2, 0.06, zf + tic / 2));
  const eL = etiqueta(THREE, `${fmt(med.l)} cm`, tam); eL.position.set(0, tam * 0.18 + 0.03, zf + 0.002); g.add(eL);
  // Alto: vertical en la esquina delantera derecha
  const xd = L / 2 + sep;
  linea(V(xd, 0, P / 2), V(xd, H, P / 2));
  linea(V(xd - tic / 2, H, P / 2), V(xd + tic / 2, H, P / 2));
  const eH = etiqueta(THREE, `${fmt(med.h)} cm`, tam); eH.position.set(xd + tam / 2 + 0.03, H / 2, P / 2); g.add(eH);
  // Profundidad: lateral derecho, a ras del piso
  linea(V(xd, y1, -P / 2), V(xd, y1, P / 2));
  linea(V(xd - tic / 2, 0, -P / 2), V(xd + tic / 2, 0.06, -P / 2));
  const eP = etiqueta(THREE, `${fmt(med.p)} cm`, tam); eP.rotation.y = Math.PI / 2; eP.position.set(xd + 0.002, tam * 0.18 + 0.03, 0); g.add(eP);
  return g;
}

export function armarModelo(THREE, med, opts = {}) {
  const tipo = armar[med.tipo] ? med.tipo : 'caja';
  const L = cm(med.l), P = cm(med.p), H = cm(med.h);
  const M = materiales(THREE, opts);
  const escena = new THREE.Scene();
  const producto = new THREE.Group(); producto.name = 'producto';
  armar[tipo](THREE, producto, M, L, P, H, opts);
  escena.add(producto);
  if (opts.cotas !== false) escena.add(cotas(THREE, L, P, H, med));
  return { escena, producto };
}
