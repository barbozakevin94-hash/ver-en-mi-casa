# Pruebas

Se corren contra el servidor local con un Meshy simulado (no gastan créditos).

```bash
pip install trimesh pillow numpy playwright        # una vez
python3 pruebas/crear-datos.py                      # una vez: crea pruebas/datos
printf 'MESHY_API_KEY=prueba\nMESHY_BASE=http://127.0.0.1:9010\nCLAVE_ADMIN=admin-prueba\nANTHROPIC_API_KEY=prueba-ia\nANTHROPIC_BASE=http://127.0.0.1:9020\n' > .dev.vars
node pruebas/meshy-simulado.mjs &                    # Meshy simulado en :9010
node pruebas/ia-simulada.mjs &                       # Claude simulado en :9020 (y una página de producto)
rm -rf .wrangler/state && npx wrangler dev --port 8787 &   # estado limpio: las pruebas cuentan cupos
node pruebas/prueba-api.mjs                          # 43 pruebas del servidor
# reiniciar wrangler con estado limpio antes de la siguiente
python3 pruebas/prueba-app.py                        # 33 pruebas en Chrome (celular simulado)
node pruebas/prueba-navegadores.mjs                  # Safari y Chrome: iPhone, iPad, Android, apps (Instagram, WhatsApp, Facebook) y celulares viejos
node pruebas/prueba-camara.mjs                       # «Ver en mi casa» abre la cámara en el mismo toque (cámara simulada)
node pruebas/prueba-cotas.mjs                        # el cielo en 7 tamaños de pantalla: las medidas nunca quedan tapadas
```

`python3 pruebas/medir.py <url> <id de objeto>` mide la carga con 4G simulado y procesador 4× más lento (caché vacía).

Safari para las pruebas: `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright install webkit` (una vez).
