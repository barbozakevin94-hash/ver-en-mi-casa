# Lo veo en mi casa

**App publicada:** https://lo-veo-en-mi-casa.barbozakevin94.workers.dev (Cloudflare; cada push a `main` se publica solo). GitHub Pages queda solo como copia sin servidor.

Link para ver un mueble u objeto a tamaño real con la cámara del celular (WebXR en Android, Quick Look en iPhone), sin descargar nada. Se elige el tipo, se ponen las medidas en cm y se coloca en el cuarto; con la cámara abierta se arrastra con un dedo y se gira con dos para probarlo en distintos lugares.

- **Sin tienda** (`/`): genérica. El botón de WhatsApp manda las medidas y el link a quien elija la persona.
- **Con tienda** (`/?tienda=madera-viva`): sale con la marca, el color y el WhatsApp de esa tienda, y el botón le pide el precio. Las tiendas se cargan en `tiendas.js`.

## Link armable (para un agente de WhatsApp)

```
https://<sitio>/?v=1&tienda=madera-viva&t=mesa&l=180&p=90&h=75&m=miel&e=hierro&ref=MIA-0042
```

- `tienda`: id de `tiendas.js` (opcional)
- `t`: mesa, ratona, banco, escritorio, rack, estante, sillon, caja
- `l`, `p`, `h`: largo/ancho, profundidad y alto en cm (enteros; 10 a 400, alto hasta 300)
- `m`: clara, miel, nogal, negra
- `e`: hierro o madera
- `c=0`: sin cotas
- `ref`: hasta 24 letras, números o guiones

Lo que no es válido se reemplaza por el valor por defecto del tipo.

## Eventos (PostHog)

`vista_3d`, `ar_inicio`, `ar_colocado` (solo WebXR), `ar_intento` (Quick Look), `ar_no_disponible`, `ar_fallo`, `click_whatsapp`, `link_copiado`, `foto_subida`. Cada uno lleva `comercio` (id de la tienda o `sin-tienda`), `tipo` y `ref`.

## Desde una foto (IA)

Sin parámetros, la app abre en «Desde una foto»: la persona sube de 1 a 4 fotos reales del objeto (o trae las fotos desde el link de una tienda), escribe qué es y confirma ancho, profundidad y alto en cm (con decimales, de 1 a 500). El servidor lo manda a Meshy (meshy-7.5, textura 2K PBR, ~30.000 caras) y la app muestra el avance real: en la fila, creando (%), guardando, listo.

- **Escala**: el objeto se lleva a las medidas confirmadas. Si sus proporciones difieren más de 10 % de las medidas, por defecto mantiene la forma (escala pareja según la medida más grande) y lo avisa; la persona puede forzar las tres medidas.
- **Link**: `/?v=1&obj=<id>&l=190&p=85.5&h=80` (`aj=exacto` si se forzaron las medidas).
- **Mis objetos**: quedan guardados en el celular; si se cierra la app mientras se crea, al volver se retoma.
- **Cupos** (en `wrangler.jsonc`): `GRATIS_POR_DISPOSITIVO`, `GRATIS_POR_IP_DIA`, `TOPE_GLOBAL_DIA`. Las mismas fotos reutilizan el objeto sin volver a pagar; un fallo de Meshy devuelve el cupo.
- **Administrador**: si existe el secreto `CLAVE_ADMIN`, abrir una vez `/?admin=<clave>` saca el límite por celular en ese equipo (el tope diario sigue).

Eventos nuevos: `modo`, `foto_agregada`, `link_fotos`, `objeto_pedido`, `objeto_rechazado`, `objeto_listo` (con `segundos`), `objeto_fallo`, `objeto_visto`, `objeto_opinion` (`parecido`), `objeto_ajuste`.

## Servidor (Cloudflare Workers)

`worker/index.js` sirve la app y `/api/*`. Secretos en el panel de Cloudflare: `MESHY_API_KEY` (obligatorio) y `CLAVE_ADMIN` (opcional). El espacio KV `DATOS` lo crea Wrangler solo al publicar. Cada `git push` a `main` se publica solo.

| Ruta | Qué hace |
|---|---|
| `GET /api/estado?d=` | motor conectado y cupo del celular |
| `POST /api/generar` | crea el objeto (fotos en base64 o https) |
| `GET /api/trabajo/:id` | estado real; al terminar copia el GLB (Meshy lo borra a los 3 días) |
| `GET /api/modelo/:id` · `/api/miniatura/:id` | archivos guardados |
| `POST /api/opinion/:id` | «se parece / no» |
| `POST /api/link` | fotos de la página de un producto |

## En qué celulares anda

- **Mínimo**: iPhone con iOS 15 o más (Safari o Chrome), Android con Chrome 89 o más, y cualquier navegador de compu actual. Por debajo de eso three.js no tiene WebGL 2.
- **Sin funciones nuevas que rompan celulares de hace unos años**: no se usa el mapa de importación (`importmap`, Safari 16.4): `build.mjs` le pone a model-viewer la ruta de three.js (`vendor/model-viewer-4.4.0-r2/`). Los colores no usan `light-dark()` (Safari 17.5, Chrome 123): el modo oscuro va con `@media (prefers-color-scheme: dark)`. El cielo se acomoda con medidas en px que pone su script (sin «container queries»). `index.html` trae lo poco que falta en iOS 15.0–15.3 (`Object.hasOwn`, `structuredClone`, `Array.at`).
- **Cámara 3D**: iPhone con Safari o Chrome (Quick Look); Android con Chrome y realidad aumentada de Google (WebXR). En la compu, el 3D y un QR para abrirlo en el celular.
- **Dentro de apps** (WhatsApp, Instagram, Facebook, TikTok, Pinterest, LinkedIn, Snapchat, Line, WeChat, la app de Google) **o en navegadores que no abren la cámara** (Firefox, Edge u Opera en iPhone; Samsung Internet o el de Huawei si no tienen WebXR): arriba aparece un aviso con «Abrir en Safari» (`x-safari-https://`, algunas apps como Instagram lo bloquean) o «Abrir en Chrome» (intent; si no hay Chrome, abre el navegador del celular), «Copiar link» y cómo hacerlo a mano. El botón del cielo pasa a «Probarlo en mi casa» y muestra el mueble en 3D. Android con Chrome pero sin realidad aumentada: lleva a instalar «Servicios de Google Play para RA». Evento: `salida_navegador`.
- Pruebas: `pruebas/prueba-navegadores.mjs` (Safari y Chrome como iPhone, iPad, Android, apps y celulares viejos).

## Vistas previas (link de prueba por rama)

Cada rama que se sube a GitHub, salvo `main`, arma en Cloudflare su propio link de prueba en workers.dev (bloque `previews` de `wrangler.jsonc`), sin tocar la app publicada. Ahí andan la página, el 3D y la cámara. Crear objetos con fotos y la IA no andan, porque la vista previa no tiene el espacio KV ni las claves de producción: el servidor lo detecta y responde que están apagados (`vista_previa: true` en `/api/estado`), en lugar de fallar. El link aparece en el resultado de «Workers Builds» del commit en GitHub.

## Velocidad en el celular

- **Todo desde el propio dominio**: three.js y model-viewer minificados y las fuentes están en `vendor/` (con la versión en la ruta y caché de un año, ver `_headers`). No se conecta a otros servidores para abrir.
- **Un solo archivo de app**: `src/app.js` + `builder.js` + `tiendas.js` + el exportador GLB se compilan en `app.min.js` con `npm run build`. **Después de cambiar cualquiera de esos archivos, correr `npm run build` y subir `app.min.js`.**
- **Precarga**: `index.html` precarga las librerías en paralelo y, si el link trae `?obj=`, empieza a bajar el objeto y muestra su foto antes de que cargue la app.
- **Objetos IA sin reprocesar**: el GLB de Meshy se escala, se apoya en el piso y se le suman las cotas editando su estructura (`src/glb.js`), sin decodificar ni recomprimir texturas en el celular.
- **Versión liviana**: el celular que creó el objeto recomprime sus texturas a JPEG (color hasta 2048 px, el resto hasta 1024) y la sube a `/api/aligerado/:id`. El servidor verifica que la forma sea idéntica byte por byte y desde ahí la sirve a todos con caché permanente. Meshy se pide sin mapas PBR (eran 5,7 MB de 9,4 MB).
- **Service worker**: librerías y objetos livianos desde la caché del celular; la página desde la red (si tarda más de 3 s, lo guardado).

## Visor vacío: el objeto en el cielo (estilo «cielo»)

Mientras no hay nada para mostrar (al abrir en «Buscar con IA», o en «Desde una foto» sin medidas), el visor muestra el objeto flotando sobre nubes rosas en un cielo azul, con su nombre gigante y translúcido detrás (SILLÓN, RACK, ESTANTE) y sus cotas reales. La persona elige qué ver (Sillón, Rack de TV, Estantería u «Otro objeto»). «Probarlo en mi casa» pasa a «Elegir un mueble» con ese tipo y sus medidas típicas (`TIPOS` en `builder.js`).

- **Capas** (todo en `img/cielo-1/`): `fondo-*.webp` (cielo, nubes blancas y la cama de nubes rosas de atrás; 700, 1000 y 1400 px), la palabra (texto, Inter 900), el objeto (`sillon`, `rack`, `estante`: recortes con transparencia), `frente-*.webp` (nubes rosas de adelante, tapan la base del objeto) y las cotas (SVG). Pesan de 9 a 28 KB cada una.
- **De dónde salen**: las nubes se generaron por código (no son fotos). Los objetos son los de las fotos de Higgsfield de la sala, recortados con IA (rembg) y ampliados ×2 (Real-ESRGAN). La mesa no está porque su recorte no salía limpio.
- **Escenario**: un cuadrado apoyado abajo y centrado; en el celular es un poco más angosto que el visor para que el objeto y sus cotas entren a lo ancho. El cielo cubre todo el visor. Las posiciones de cada objeto, la palabra (`fs`: tamaño para que entre a lo ancho; `py`: altura) y las cotas están en `DEMO` (`src/app.js`).
- **Animación**: la palabra sube, el objeto llega flotando, se dibujan las cotas y después flota suave. Respeta «reducir movimiento».
- **Cámara de una** (celulares con Chrome o Safari, no dentro de WhatsApp o Instagram): mientras se ve el cielo, el mueble 3D del objeto elegido se arma de antemano y queda cargado (oculto) en el visor. «Ver en mi casa» abre la cámara en ese mismo toque y, al salir, queda el mueble en 3D con sus medidas. Lo mismo hacen la barra de abajo y «Probá lo que quieras»: si el mueble no estaba armado, la cámara se abre apenas carga, mientras el celular todavía cuente el toque (`navigator.userActivation`). Si se pide el mismo mueble que ya está cargado, no se vuelve a armar (así no se corta la cámara). En la compu no cambia nada: se ve en 3D y con el QR. Evento: `camara_directa` (con `desde`: sala, barra, lista o al_cargar).
- **Velocidad**: las imágenes se piden solo si la escena se va a ver y antes que las librerías 3D. Los otros objetos se bajan solos unos segundos después, salvo con «ahorro de datos».
- Si se cambian las imágenes, usar una carpeta nueva (`cielo-2`): `/img/*` tiene caché de un año. Las fotos de la sala (`img/escena-2/`) quedaron en el repo pero la página ya no las usa.

## Debajo de la app

«Así de simple» (3 pasos), «Probá lo que quieras» (12 objetos con medidas típicas que arrancan el modo que corresponde), por qué usarla, preguntas frecuentes y el cierre. Se ocultan en las tiendas (`?tienda=`), en la app instalada y en los links de un objeto (`?obj=`). En el celular, cuando el visor queda arriba y hay un objeto listo, aparece una barra fija con «Ver en mi casa». La imagen para compartir es `og-niebla.jpg`, con el logo de Niebla (las anteriores, `og-sala.jpg`, quedaron sin usar).

Eventos nuevos: `demo_objeto`, `demo_otro`, `probar_rapido` (con `objeto` y `desde`: sala o lista), `barra_ar`, `cierre_click`.

## Fotos desde un link

Lee `og:image`, `itemprop=image`, JSON-LD y galerías con `data-zoom`; en tiendas Shopify (`/products/...`) trae todas las fotos del producto. Mercado Libre, Instagram y Facebook bloquean la lectura automática: la app le explica a la persona cómo guardar las fotos y subirlas.

## «¿Lo estás viendo en una página?» (revisar y buscar más barato)

En «Desde una foto», la persona pega el link de la publicación o sube una **captura de pantalla** (sirve para cualquier página o app: Mercado Libre, Marketplace, Instagram, tiendas). `/api/revisar`:

1. Lee la página directo si se puede (gratis): fotos, título, precio (og, JSON-LD, Shopify).
2. Con IA (Claude, `MODELO_IA`, por defecto `claude-haiku-5-5`) identifica **ese** producto: nombre, marca, modelo, precio y moneda, tienda, y las **medidas solo si están escritas** en la publicación o en la ficha oficial del fabricante (nunca estimadas). En una captura, además marca dónde está la foto del producto y la app la recorta. Usa búsqueda web y lectura de páginas legítimas: respetan logins y `robots.txt`; por eso Facebook e Instagram se revisan desde la captura.
3. Las medidas encontradas se cargan en los campos marcadas en color para que la persona las revise.

«Buscar más barato» (`/api/comparar`) busca el mismo producto en tiendas de Uruguay. Solo acepta links que salieron de la búsqueda o de una página leída en esa misma consulta (descarta cualquier link inventado), pasa los dólares a pesos con la cotización del día (ExchangeRate-API, guardada 12 h) y muestra primero el mismo producto y después los parecidos, con el ahorro.

**Android con la app instalada:** desde Mercado Libre, Marketplace o la galería, «Compartir → Lo veo en mi casa» manda el link o la captura y se revisa sola (`share_target` en el manifest → `POST /compartir`).

Costos y límites (en `wrangler.jsonc`): búsqueda web USD 10 cada 1.000 búsquedas + texto procesado. `REVISAR_POR_DISPOSITIVO_DIA` (20), `COMPARAR_POR_DISPOSITIVO_DIA` (5), `BUSCAR_POR_DISPOSITIVO_DIA` (10), `IA_TOPE_GLOBAL_DIA` (300). Las respuestas se guardan 6 h por link o producto: la misma consulta no se vuelve a pagar. Secreto necesario: `ANTHROPIC_API_KEY` (sin él, los links legibles siguen funcionando sin IA).

## Buscar con IA (asistente de compras)

Primer modo de la app. La persona dice qué quiere («sillón 3 cuerpos gris»), opcionalmente cuánto quiere gastar y el espacio que tiene. `/api/buscar` busca en tiendas de Uruguay y devuelve hasta 6 opciones reales (link verificado contra la búsqueda, nunca inventado) con foto, precio en pesos, medidas solo si están publicadas, si entran en el espacio y si están en el presupuesto.

- **Probar en mi casa**: al instante y sin costo, una caja a tamaño real con la foto de la publicación al frente (la foto pasa por `/api/imagen`, firmado, para poder usarla como textura). Si la publicación no dice las medidas, las pide.
- **Barra de opciones** bajo el visor y **cajón lateral dentro de la cámara** (Android/Chrome, WebXR): tocar otra opción la cambia en el mismo lugar, sin salir de la cámara, con el botón «Comprar en …». En iPhone, Quick Look no permite interfaz web dentro de la cámara: ahí se cambia de opción antes de abrirla.
- **Crear en 3D**: pasa la opción a «Desde una foto» con su foto, nombre y medidas para crear el modelo real con Meshy.
- **Solo medir**: medidas de algo que le gustó a la persona (foto opcional) para verlo a tamaño real, sin buscar ni comprar. Link: `/?v=1&t=caja&l=..&p=..&h=..&modo=medir`.
- Link de una búsqueda: `/?modo=buscar&q=sillón 3 cuerpos gris` (repite la búsqueda; sale de la caché del servidor por 6 h).
- Eventos: `busqueda_ia`, `opcion_probada`, `opcion_a_3d`, `comprar_click` (con la tienda y si fue desde la lista o la cámara).
