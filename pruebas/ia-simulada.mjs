// Claude simulado (API de mensajes) para probar /api/revisar y /api/comparar sin gastar.
// También sirve una página de producto de prueba en /producto.
import http from 'node:http';
const log = [];
import fs from 'node:fs';
const FOTO = fs.readFileSync(new URL('./datos/sillon-frente.jpg', import.meta.url));
const resultado = (input) => ({ type: 'tool_use', id: 'toolu_1', name: 'resultado', input });
const busqueda = (urls) => [
  { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'sillon' } },
  { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: urls.map((url) => ({ type: 'web_search_result', url, title: 'x', page_age: null, encrypted_content: 'abc' })) },
];
http.createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (c) => (cuerpo += c));
  req.on('end', () => {
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.url === '/_log') return send(200, log);
    if (/^\/producto-[abc]$/.test(req.url)) {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<html><head><meta property="og:title" content="${req.url}"><meta property="og:image" content="http://127.0.0.1:9020/foto${req.url.slice(9)}.jpg"></head><body>ok</body></html>`);
    }
    if (/^\/foto-[abc]\.jpg$/.test(req.url)) {
      res.writeHead(200, { 'content-type': 'image/jpeg' });
      return res.end(FOTO);
    }
    if (req.url === '/producto') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<html><head><meta property="og:title" content="Sillón Nórdico 3 cuerpos"><meta property="og:image" content="https://tienda-prueba.com.uy/sillon.jpg">
        <script type="application/ld+json">{"@type":"Product","name":"Sillón Nórdico 3 cuerpos","image":["https://tienda-prueba.com.uy/sillon-2.jpg"],"offers":{"price":"12990","priceCurrency":"UYU"}}</script></head><body>ok</body></html>`);
    }
    if (req.method !== 'POST' || req.url !== '/v1/messages') return send(404, {});
    if (req.headers['x-api-key'] !== 'prueba-ia' || !req.headers['anthropic-version']) return send(401, { error: { message: 'bad key' } });
    const b = JSON.parse(cuerpo);
    const texto = JSON.stringify(b.messages);
    const conImagen = texto.includes('"type":"image"');
    const herramientas = b.tools.map((t) => t.type || t.name);
    // Como la API real: la búsqueda web rechaza países que no soporta (UY entre ellos) con un 400.
    const pais = b.tools.find((t) => t.user_location)?.user_location?.country;
    if (pais === 'UY') return send(400, { type: 'error', error: { type: 'invalid_request_error', message: 'tools.0.web_search_20250305: country UY not supported' } });
    log.push({ sistema: b.system.slice(0, 40), herramientas, conImagen, forzado: !!b.tool_choice, mensajes: b.messages.length, modelo: b.model });
    const r = (content, stop_reason = 'tool_use') => send(200, { id: 'msg', type: 'message', role: 'assistant', content, stop_reason, usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } } });
    if (b.system.includes('asistente de compras')) {
      const base = 'http://127.0.0.1:9020';
      return r([...busqueda([base + '/producto-a', base + '/producto-b', base + '/producto-c']), resultado({ resumen: 'Encontré 3 sillones en tu presupuesto; el más barato es el de Tienda C.', opciones: [
        { titulo: 'Sillón 3 cuerpos gris', tienda: 'Tienda A', precio: 18990, moneda: 'UYU', url: base + '/producto-a', medidas_cm: { ancho: 200, profundidad: 90, alto: 85 }, nota: 'Envío gratis' },
        { titulo: 'Sofá nórdico', tienda: 'Tienda B', precio: 350, moneda: 'USD', url: base + '/producto-b', medidas_cm: { ancho: 180, profundidad: 80, alto: 78 } },
        { titulo: 'Sillón compacto', tienda: 'Tienda C', precio: 12500, moneda: 'UYU', url: base + '/producto-c' },
        { titulo: 'Inventado', tienda: 'Nadie', precio: 1000, moneda: 'UYU', url: 'https://no-existe.com.uy/x' },
      ] })]);
    }
    if (b.system.includes('Buscá en internet dónde se vende')) {
      return r([...busqueda(['https://tienda-a.com.uy/sillon-x', 'https://tienda-b.com.uy/sillon-x?utm_source=google']), { type: 'text', text: 'Encontré esto.' },
        resultado({ resumen: 'Hay dos opciones.', ofertas: [
          { tienda: 'Tienda A', titulo: 'Sillón Nórdico 3c', precio: 9990, moneda: 'UYU', url: 'https://tienda-a.com.uy/sillon-x', coincidencia: 'mismo', nota: 'Envío gratis' },
          { tienda: 'Tienda B', titulo: 'Sofá 3 cuerpos', precio: 230, moneda: 'USD', url: 'https://tienda-b.com.uy/sillon-x', coincidencia: 'equivalente' },
          { tienda: 'Inventada', titulo: 'No existe', precio: 100, moneda: 'UYU', url: 'https://inventada.com.uy/x', coincidencia: 'mismo' },
          { tienda: 'Más cara', titulo: 'Igual', precio: 15000, moneda: 'UYU', url: 'https://tienda-a.com.uy/sillon-x', coincidencia: 'mismo' },
        ] })]);
    }
    if (conImagen) {
      return r([resultado({ encontrado: true, nombre: 'Sillón Nórdico 3 cuerpos', marca: 'Nordik', precio: 12990, moneda: 'UYU', tienda: 'Marketplace',
        medidas_cm: { ancho: 190, profundidad: 85, alto: 80 }, fuente_medidas: 'publicacion', descripcion: 'Tela gris, patas de madera', foto_en_captura: [0.1, 0.2, 0.9, 0.6] })]);
    }
    if (texto.includes('facebook.com')) {
      // primero contesta sin la herramienta: el servidor tiene que pedirle el resultado de nuevo
      if (!b.tool_choice) return r([{ type: 'text', text: 'No puedo leer esa página.' }], 'end_turn');
      return r([resultado({ encontrado: false, motivo: 'Facebook pide iniciar sesión para ver la publicación.' })]);
    }
    return r([resultado({ encontrado: true, nombre: 'Sillón Nórdico 3 cuerpos', precio: 12990, moneda: 'UYU', tienda: 'Tienda Prueba', fuente_medidas: 'ninguna' })]);
  });
}).listen(9020, '127.0.0.1');
console.log('IA simulada en :9020');
