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
