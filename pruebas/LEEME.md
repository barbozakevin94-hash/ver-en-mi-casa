# Pruebas

Se corren contra el servidor local con un Meshy simulado (no gastan créditos).

```bash
pip install trimesh pillow numpy playwright        # una vez
python3 pruebas/crear-datos.py                      # una vez: crea pruebas/datos
printf 'MESHY_API_KEY=prueba\nMESHY_BASE=http://127.0.0.1:9010\nCLAVE_ADMIN=admin-prueba\n' > .dev.vars
node pruebas/meshy-simulado.mjs &                    # Meshy simulado en :9010
rm -rf .wrangler/state && npx wrangler dev --port 8787 &   # estado limpio: las pruebas cuentan cupos
node pruebas/prueba-api.mjs                          # 28 pruebas del servidor
# reiniciar wrangler con estado limpio antes de la siguiente
python3 pruebas/prueba-app.py                        # 21 pruebas en Chrome (celular simulado)
```

`python3 pruebas/medir.py <url> <id de objeto>` mide la carga con 4G simulado y procesador 4× más lento (caché vacía).
