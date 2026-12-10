# Lo veo en mi casa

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
