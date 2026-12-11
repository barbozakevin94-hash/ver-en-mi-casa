// Meshy simulado para probar el servidor sin gastar créditos.
// Imita la API v2: crear (202 + Retry-After), leer tarea con progreso y archivos firmados.
import http from 'node:http';
import fs from 'node:fs';

const GLB = fs.readFileSync(process.argv[2] || new URL('./datos/prueba-tex.glb', import.meta.url));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const tareas = new Map();
const log = [];
let n = 0;

http.createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (c) => (cuerpo += c));
  req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    const send = (code, obj, h = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(obj)); };
    if (u.pathname === '/archivo.glb') { res.writeHead(200, { 'content-type': 'model/gltf-binary', 'content-length': GLB.length }); return res.end(GLB); }
    if (u.pathname === '/mini.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(PNG); }
    if (u.pathname === '/_log') return send(200, log);
    if (req.headers.authorization !== 'Bearer prueba') return send(401, { message: 'bad key' });
    if (req.method === 'POST' && /^\/openapi\/v2\/(multi-)?image-to-3d$/.test(u.pathname)) {
      const b = JSON.parse(cuerpo);
      log.push({ ruta: u.pathname, claves: Object.keys(b), n_fotos: b.image_urls?.length ?? (b.image_url ? 1 : 0), texture_model: b.texture_model, ai_model: b.ai_model });
      if (!b.texture_model) return send(400, { message: 'texture_model required' });
      const id = 'tarea-' + (++n);
      const falla = JSON.stringify(b).includes('FALLA');
      tareas.set(id, { lecturas: 0, falla });
      return send(202, { id, type: 'image-to-3d', status: 'PENDING', progress: 0, output: null }, { 'retry-after': '1', location: '/openapi/v2/tasks/' + id });
    }
    const m = u.pathname.match(/^\/openapi\/v2\/tasks\/(.+)$/);
    if (req.method === 'GET' && m) {
      const t = tareas.get(m[1]);
      if (!t) return send(404, { message: 'task_not_found' });
      t.lecturas++;
      if (t.falla && t.lecturas >= 2) return send(200, { id: m[1], status: 'FAILED', progress: 0, task_error: { message: 'Image not usable' }, output: null });
      if (t.lecturas < 2) return send(200, { id: m[1], status: 'PENDING', progress: 0, preceding_tasks: 2, output: null }, { 'retry-after': '1' });
      if (t.lecturas < 4) return send(200, { id: m[1], status: 'IN_PROGRESS', progress: t.lecturas * 20, output: null }, { 'retry-after': '1' });
      const base = `http://127.0.0.1:${PORT}`;
      return send(200, { id: m[1], status: 'SUCCEEDED', progress: 100, consumed_credits: 30, output: { model_urls: { glb: base + '/archivo.glb' }, thumbnail_url: base + '/mini.png', face_count: 24 } });
    }
    send(404, { message: 'not found' });
  });
}).listen(9010, '127.0.0.1');
const PORT = 9010;
console.log('meshy simulado en :9010');
