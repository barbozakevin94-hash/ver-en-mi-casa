"""Prueba de la pantalla «Desde una foto» en Chrome real (celular simulado) contra el servidor local + Meshy simulado."""
import os, re, sys, json, mimetypes
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:8787/'
NM = ''
SAL = os.path.join(os.path.dirname(__file__), 'salida/')
os.makedirs(SAL, exist_ok=True)
errores, eventos = [], []
ok = 0
def bien(m):
    global ok; ok += 1; print('✔', m)

def ruta_cdn(route):
    u = route.request.url
    m = re.match(r'https://cdn\.jsdelivr\.net/npm/(three@[^/]+|@google/model-viewer@[^/]+)/(.*)', u)
    if not m: return route.abort()
    pkg = 'three' if m.group(1).startswith('three') else '@google/model-viewer'
    f = NM + pkg + '/' + m.group(2)
    if not os.path.exists(f): print('falta', f); return route.abort()
    route.fulfill(path=f, content_type='application/javascript')

with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = nav.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')
    externos = []
    ctx.route(re.compile(r'https://(us(-assets)?\.i\.posthog|cdnjs).*'), lambda r: r.abort())
    pg = ctx.new_page()
    pg.on('request', lambda r: externos.append(r.url) if not r.url.startswith(('http://127.0.0.1', 'blob:', 'data:')) and 'posthog' not in r.url else None)
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.on('console', lambda m: eventos.append(m.text) if m.text.startswith('[evento]') else (errores.append(m.text) if m.type == 'error' and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None))

    # 1. Inicio: abre en «Buscar con IA»; las fotos están a un toque
    pg.goto(BASE); pg.wait_for_timeout(1500)
    assert pg.get_attribute('#modoBuscar', 'aria-pressed') == 'true' and pg.is_visible('#bloqueBuscar')
    assert 'Buscá lo que querés' in pg.inner_text('#cargando'), pg.inner_text('#cargando')
    bien('sin parámetros abre en «Buscar con IA»')
    pg.click('#modoFoto'); pg.wait_for_timeout(300)
    assert pg.get_attribute('#modoFoto', 'aria-pressed') == 'true'
    assert pg.is_visible('#bloqueFotos') and not pg.is_visible('#bloqueTipos')
    assert 'Subí las fotos' in pg.inner_text('#cargando')
    pg.wait_for_function("document.getElementById('cupoTexto').textContent.length > 0")
    assert 'objeto gratis' in pg.inner_text('#cupoTexto'), pg.inner_text('#cupoTexto')
    pg.screenshot(path=SAL + '1-inicio.png', full_page=True)
    bien('«Desde una foto» con cupo: ' + pg.inner_text('#cupoTexto'))

    # 2. Validación: crear sin fotos
    pg.click('#crearBtn'); assert 'al menos una foto' in pg.inner_text('#errorObjeto'); bien('pide fotos antes de crear')

    # 3. Fotos (2 de una vez) + nombre + medidas → vista previa del volumen
    pg.set_input_files('#fotos input[data-i="0"]', [os.path.join(os.path.dirname(__file__), 'datos', f) for f in ('sillon-frente.jpg', 'sillon-costado.jpg')])
    pg.wait_for_function("document.querySelectorAll('#fotos .slot.lleno').length === 2")
    bien('carga 2 fotos de una vez (frente y costado)')
    pg.click('#crearBtn'); assert 'tres medidas' in pg.inner_text('#errorObjeto'); bien('pide las 3 medidas (no las inventa)')
    pg.fill('#nombreObj', 'Sillón de 3 cuerpos')
    pg.fill('#l', '190'); pg.fill('#p', '85,5'); pg.fill('#h', '80')
    pg.wait_for_function("document.getElementById('mv').loaded === true", timeout=30000)
    pg.wait_for_timeout(800)
    assert '190 × 85,5 × 80 cm' in pg.inner_text('#medidaGrande'), pg.inner_text('#medidaGrande')
    assert 'Vista previa del tamaño' in pg.inner_text('#leyendaPill')
    pg.screenshot(path=SAL + '2-fotos-y-medidas.png', full_page=True)
    bien('con medidas muestra el volumen real (190 × 85,5 × 80) antes de crear')

    # 4. Crear → progreso real → listo
    pg.click('#crearBtn')
    pg.wait_for_function("!document.getElementById('progreso').hidden")
    pg.wait_for_function("/fila|Creando/.test(document.getElementById('progEtapa').textContent)", timeout=15000)
    pg.screenshot(path=SAL + '3-creando.png', full_page=False)
    bien('muestra la etapa real: ' + pg.inner_text('#progEtapa'))
    pg.wait_for_function("!document.getElementById('bloqueResultado').hidden", timeout=60000)
    pg.wait_for_function("document.getElementById('mv').loaded === true", timeout=30000)
    pg.wait_for_timeout(1200)
    assert 'Forma creada con IA' in pg.inner_text('#leyendaPill')
    bien('objeto listo y cargado en el visor')

    # 5. Ajuste: el GLB de prueba no tiene las proporciones pedidas → mantiene la forma y avisa
    aviso = pg.inner_text('#ajusteAviso')
    assert 'no coincide' in aviso and '190 × 380 × 218,5 cm' in aviso, aviso
    pg.screenshot(path=SAL + '4-listo.png', full_page=True)
    bien('detecta que la forma no coincide y mantiene proporciones: ' + re.search(r'quedó en (.*?) \(', aviso).group(1))
    # medir lo que realmente carga el visor, sin cotas
    pg.click('#cotasBtn'); pg.wait_for_timeout(1500)
    pg.wait_for_function("document.getElementById('mv').loaded === true")
    d = pg.evaluate("(() => { const v = document.getElementById('mv').getDimensions(); return [v.x, v.y, v.z].map(n => Math.round(n * 1000) / 10); })()")
    assert d == [190.0, 218.5, 380.0], d
    bien(f'el modelo en el visor mide {d[0]} × {d[2]} × {d[1]} cm (ancho × prof × alto), apoyado y centrado')
    pg.click('[data-ajuste="exacto"]'); pg.wait_for_timeout(1500)
    pg.wait_for_function("document.getElementById('mv').loaded === true")
    d = pg.evaluate("(() => { const v = document.getElementById('mv').getDimensions(); return [v.x, v.y, v.z].map(n => Math.round(n * 1000) / 10); })()")
    assert d == [190.0, 80.0, 85.5], d
    bien(f'«Forzar mis 3 medidas» → {d[0]} × {d[2]} × {d[1]} cm exactos')
    pg.click('#cotasBtn'); pg.wait_for_timeout(1500)
    pg.wait_for_function("document.getElementById('mv').loaded === true")
    bien('con cotas sumadas al GLB original también carga sin errores')
    # 5b. Quien lo creó sube la versión liviana sola, en segundo plano
    oid = re.search(r'obj=([A-Za-z0-9]{12})', pg.evaluate('location.href')).group(1)
    for _ in range(40):
        h = pg.evaluate(f"fetch('/api/modelo/{oid}', {{cache: 'no-store'}}).then(async r => [r.headers.get('x-liviano'), (await r.arrayBuffer()).byteLength])")
        if h[0] == '1': break
        pg.wait_for_timeout(500)
    assert h[0] == '1', h
    bien(f'el celular que lo creó dejó la versión liviana: 12,4 MB → {h[1]/1e6:.2f} MB')

    # 6. Opinión, link y WhatsApp
    pg.click('[data-parecido="1"]'); assert 'Ver en mi casa' in pg.inner_text('#parecidoGracias'); bien('registra «se parece»')
    link = pg.evaluate('location.href')
    assert re.search(r'obj=[A-Za-z0-9]{12}', link) and 'l=190' in link and 'aj=exacto' in link, link
    bien('la URL lleva el objeto, las medidas y el ajuste: ' + link.split('?')[1])
    assert pg.is_visible('#waBtn'); bien('aparecen WhatsApp y copiar link cuando el objeto está listo')
    assert pg.is_visible('#bloqueMisObjetos') and 'Listo para ver' in pg.inner_text('#misObjetos'); bien('queda guardado en «Mis objetos»')

    # 7. Abrir el link compartido en otro celular (contexto limpio)
    ctx2 = nav.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    ctx2.route(re.compile(r'https://(us(-assets)?\.i\.posthog|cdnjs).*'), lambda r: r.abort())
    pg2 = ctx2.new_page(); pg2.on('pageerror', lambda e: errores.append('link: ' + str(e)))
    bajado = []
    pg2.on('response', lambda r: bajado.append((r.url, r.headers.get('x-liviano'))) if '/api/modelo/' in r.url else None)
    pg2.goto(link)
    assert '/api/miniatura/' in (pg2.get_attribute('#mv', 'poster') or ''); bien('el link muestra la foto del objeto al instante mientras baja')
    pg2.wait_for_function("document.getElementById('leyendaPill').textContent.includes('IA')", timeout=30000)
    pg2.wait_for_function("document.getElementById('mv').loaded === true", timeout=30000); pg2.wait_for_timeout(1000)
    assert '190 × 85,5 × 80 cm' in pg2.inner_text('#medidaGrande'), pg2.inner_text('#medidaGrande')
    pg2.screenshot(path=SAL + '5-link-compartido.png', full_page=False)
    assert len(bajado) == 1 and bajado[0][1] == '1', bajado
    bien('el link compartido abre el mismo objeto, con las mismas medidas, bajando una sola vez la versión liviana')
    assert not pg2.is_visible('#parecido') and not pg2.is_visible('#ajusteAviso'); bien('a quien abre el link no le pregunta «¿se parece?»')

    # 8. El modo muebles sigue igual (link viejo de prueba)
    pg3 = ctx2.new_page(); pg3.on('pageerror', lambda e: errores.append('mesa: ' + str(e)))
    pg3.goto(BASE + '?t=mesa&l=180&p=90&h=75')
    pg3.wait_for_function("document.getElementById('mv').loaded === true", timeout=30000); pg3.wait_for_timeout(500)
    assert pg3.get_attribute('#modoMedidas', 'aria-pressed') == 'true' and pg3.is_visible('#bloqueTipos')
    pg3.click('#cotasBtn'); pg3.wait_for_timeout(1200); pg3.wait_for_function("document.getElementById('mv').loaded === true")
    d = pg3.evaluate("(() => { const v = document.getElementById('mv').getDimensions(); return [v.x, v.y, v.z].map(n => Math.round(n * 1000) / 10); })()")
    assert d == [180.0, 75.0, 90.0], d
    bien('el link de la mesa sigue abriendo «Elegir un mueble» con 180 × 90 × 75 exactos')

    # 9. Segundo objeto en el mismo celular → sin cupo
    pg.click('#fotos [data-quitar="1"]')
    pg.click('#crearBtn'); pg.wait_for_function("!document.getElementById('errorObjeto').hidden", timeout=15000)
    msg = pg.inner_text('#errorObjeto'); assert 'gratis' in msg, msg
    bien('segundo objeto en el mismo celular: ' + msg)


    # 10. «¿Lo estás viendo en una página?»: captura → ficha, medidas, foto recortada y precios
    ctx3 = nav.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx3.route(re.compile(r'https://(us(-assets)?\.i\.posthog|cdnjs|tienda-prueba).*'), lambda r: r.abort())
    pg4 = ctx3.new_page(); pg4.on('pageerror', lambda e: errores.append('revisar: ' + str(e)))
    pg4.on('console', lambda m: eventos.append(m.text) if m.text.startswith('[evento]') else None)
    pg4.goto(BASE + '?modo=foto'); pg4.wait_for_function("document.getElementById('cupoTexto').textContent.length > 0")
    assert pg4.is_visible('#bloqueRevisar'); bien('en «Desde una foto» aparece «¿Lo estás viendo en una página?»')
    pg4.set_input_files('#capturaInput', os.path.join(os.path.dirname(__file__), 'datos', 'captura-marketplace.jpg'))
    pg4.wait_for_function("!document.getElementById('producto').hidden", timeout=30000)
    ficha = pg4.inner_text('#producto')
    assert 'Sillón Nórdico 3 cuerpos' in ficha and '$ 12.990' in ficha and '190 × 85 × 80 cm' in ficha, ficha
    assert pg4.input_value('#nombreObj') == 'Sillón Nórdico 3 cuerpos'
    assert [pg4.input_value(f'#{k}') for k in 'lph'] == ['190', '85', '80']
    assert pg4.evaluate("document.getElementById('l').closest('.campo').classList.contains('dePublicacion')")
    assert pg4.evaluate("document.querySelectorAll('#fotos .slot.lleno').length") == 1
    w, h = pg4.evaluate("(async () => { const i = new Image(); i.src = document.querySelector('#fotos .slot img').src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; })()")
    assert abs(w / h - (0.84 * 1170) / (0.44 * 2532)) < 0.05, (w, h)
    pg4.screenshot(path=SAL + '7-captura-revisada.png', full_page=True)
    bien('captura → ficha con precio, nombre y medidas cargadas (marcadas para revisar) y la foto del producto recortada')
    pg4.click('#compararBtn')
    pg4.wait_for_function("document.querySelectorAll('#ofertas .oferta').length > 0", timeout=30000)
    ofertas = pg4.inner_text('#ofertas')
    assert 'Inventada' not in ofertas and 'Ahorrás' in ofertas and ofertas.index('Tienda A') < ofertas.index('Tienda B'), ofertas
    assert 'El mismo producto está más barato en 1 lugar y hay 1 parecido a menor precio' in ofertas, ofertas
    assert pg4.get_attribute('#ofertas .oferta', 'target') == '_blank'
    pg4.screenshot(path=SAL + '8-mas-barato.png', full_page=True)
    bien('«Buscar más barato» → ofertas con link, precio en pesos y ahorro; nada inventado')
    pg4.goto(BASE + '?modo=foto&link=' + 'http://127.0.0.1:9020/producto')
    pg4.wait_for_function("!document.getElementById('producto').hidden", timeout=30000)
    assert pg4.input_value('#linkProd') == 'http://127.0.0.1:9020/producto' and '$ 12.990' in pg4.inner_text('#producto')
    assert pg4.evaluate("document.querySelectorAll('#fotosLink [data-url]').length") == 2
    bien('link que llega desde «Compartir» → se revisa solo y trae las fotos de la página')
    ctx3.close()

    # 11. Asistente de compras: buscar, probar opciones a tamaño real, crear en 3D, cajón para la cámara
    ctx4 = nav.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx4.route(re.compile(r'https://(us(-assets)?\.i\.posthog|cdnjs).*'), lambda r: r.abort())
    pg5 = ctx4.new_page(); pg5.on('pageerror', lambda e: errores.append('buscar: ' + str(e)))
    pg5.on('console', lambda m: eventos.append(m.text) if m.text.startswith('[evento]') else None)
    pg5.goto(BASE); pg5.wait_for_function("document.getElementById('cupoTexto').textContent.length > 0")
    assert pg5.is_visible('#bloqueBuscar') and not pg5.is_visible('#bloqueFotos') and not pg5.is_visible('#bloqueTipos')
    pg5.fill('#consulta', 'sillón 3 cuerpos gris'); pg5.fill('#presupuesto', '20.000')
    pg5.fill('#espL', '210'); pg5.fill('#espP', '95'); pg5.fill('#espH', '90')
    pg5.click('#buscarBtn')
    pg5.wait_for_function("document.querySelectorAll('#opcionesLista .ofertaIA').length === 3", timeout=30000)
    lista = pg5.inner_text('#opcionesLista')
    assert 'Inventado' not in lista and 'Entra en tu espacio' in lista and 'Sin medidas publicadas' in lista, lista
    assert pg5.is_visible('#resumenIA') and 'Tienda C' in pg5.inner_text('#resumenIA')
    bien('«Buscar con IA» → opciones reales con foto, precio, medidas y si entran en tu espacio')
    # se prueba sola la primera con medidas (Tienda B, 180 × 80 × 78) como caja con su foto
    pg5.wait_for_function("document.getElementById('mv').loaded && !document.getElementById('arBtn').hasAttribute('aria-disabled')", timeout=30000)
    pg5.click('#cotasBtn'); pg5.wait_for_timeout(1200); pg5.wait_for_function("document.getElementById('mv').loaded")
    d = pg5.evaluate("(() => { const v = document.getElementById('mv').getDimensions(); return [v.x, v.y, v.z].map(n => Math.round(n * 1000) / 10); })()")
    assert d == [180.0, 78.0, 80.0], d
    assert 'Tamaño real' in pg5.inner_text('#leyendaPill') and 'Sofá nórdico' in pg5.inner_text('#medidaGrande')
    pg5.screenshot(path=SAL + '9-asistente.png', full_page=True)
    bien(f'«Probar en mi casa» → caja a tamaño real ({d[0]} × {d[2]} × {d[1]} cm) con la foto de la publicación')
    assert pg5.is_visible('#opcionesTira') and pg5.evaluate("document.querySelectorAll('#opcionesTira [data-op]').length") == 3
    assert pg5.get_attribute('#cajonAR', 'hidden') is None and not pg5.is_visible('#cajonAR')
    assert pg5.evaluate("document.querySelector('#cajonLista a[data-comprar]').textContent").startswith('Comprar en Tienda B')
    bien('barra de opciones bajo el visor; el cajón con «Comprar» queda listo para la cámara (solo se ve dentro de ella)')
    pg5.click('#opcionesTira [data-op="0"]')
    pg5.wait_for_function("document.getElementById('cargando').textContent.includes('Poné las medidas')", timeout=10000)
    assert pg5.input_value('#l') == ''
    pg5.fill('#l', '150'); pg5.fill('#p', '80'); pg5.fill('#h', '75')
    pg5.wait_for_function("document.getElementById('mv').loaded && !document.getElementById('arBtn').hasAttribute('aria-disabled')", timeout=30000)
    bien('opción sin medidas publicadas → pide las medidas en lugar de inventarlas, y después la muestra')
    pg5.click('#opcionesLista [data-crear="2"]')
    pg5.wait_for_function("document.getElementById('modoFoto').getAttribute('aria-pressed') === 'true'")
    assert pg5.evaluate("document.querySelectorAll('#fotos .slot.lleno').length") == 1 and pg5.input_value('#nombreObj') == 'Sillón 3 cuerpos gris'
    assert [pg5.input_value(f'#{k}') for k in 'lph'] == ['200', '90', '85']
    bien('«Crear en 3D» → pasa a «Desde una foto» con la foto, el nombre y las medidas de esa opción')
    # Solo medir
    pg5.click('#modoMedir')
    assert not pg5.is_visible('#bloqueTipos') and pg5.is_visible('#bloqueFoto') and 'modo=medir' in pg5.evaluate('location.href')
    pg5.fill('#l', '60'); pg5.fill('#p', '40'); pg5.fill('#h', '170')
    pg5.wait_for_function("document.getElementById('mv').loaded && !document.getElementById('arBtn').hasAttribute('aria-disabled')", timeout=30000)
    assert 'Lo que querés medir' in pg5.inner_text('#medidaGrande')
    bien('«Solo medir» → medidas (y foto opcional) de lo que te gustó, a tamaño real, sin buscar ni comprar')
    # sin el asistente activado, el inicio pasa solo a «Desde una foto»
    pg6 = ctx4.new_page(); pg6.on('pageerror', lambda e: errores.append('sin ia: ' + str(e)))
    pg6.route('**/api/estado*', lambda r: r.fulfill(json={'motor': True, 'ia': False, 'cotizacion': 40, 'gratis_restantes': 1, 'hay_lugar_hoy': True}))
    pg6.goto(BASE); pg6.wait_for_function("document.getElementById('modoFoto').getAttribute('aria-pressed') === 'true'", timeout=10000)
    assert pg6.is_visible('#bloqueFotos') and not pg6.is_visible('#bloqueBuscar')
    bien('si el asistente no está activado, abre en «Desde una foto» (nunca en algo que no funciona)')
    ctx4.close()
    nav.close()

print('\nrecursos de otros servidores:', sorted(set(u.split('/')[2] for u in externos)) or 'ninguno')
print('eventos:', sorted(set(re.search(r'evento: \'?(\w+)', e).group(1) for e in eventos if re.search(r'evento: \'?(\w+)', e))))
if errores: print('ERRORES EN LA PÁGINA:', *errores[:10], sep='\n  '); sys.exit(1)
print(f'\n{ok} pruebas OK, sin errores en la página')
