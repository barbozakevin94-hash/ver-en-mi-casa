# Ver en mi casa (piloto Madera Viva)

El cliente elige un mueble, pone sus medidas en cm y lo ve a tamaño real con la cámara del celular (WebXR en Android, Quick Look en iPhone), sin descargar nada. Después pide el precio por WhatsApp con las medidas cargadas.

## Link armable (para Mía u otro agente)

```
https://<sitio>/?v=1&t=mesa&l=180&p=90&h=75&m=miel&e=hierro&ref=MIA-0042
```

- `t`: mesa, ratona, banco, escritorio, rack, estante, sillon, caja
- `l`, `p`, `h`: largo/ancho, profundidad y alto en cm (enteros; 10 a 400, alto hasta 300)
- `m`: clara, miel, nogal, negra
- `e`: hierro o madera
- `c=0`: sin cotas
- `ref`: hasta 24 letras, números o guiones

Lo que no es válido se reemplaza por el valor por defecto del tipo.
