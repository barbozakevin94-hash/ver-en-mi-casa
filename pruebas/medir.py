"""Mide cuánto tarda la app en un celular simulado (red 4G limitada + CPU 4x más lento), con caché vacía."""
import sys, time, json, re
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://lo-veo-en-mi-casa.barbozakevin94.workers.dev/'
OBJ = sys.argv[2] if len(sys.argv) > 2 else 'wRSQ8qWf9JK6'
PERFILES = {
    '4G bueno (9 Mbps, 150 ms)': dict(latency=150, downloadThroughput=9e6 / 8, uploadThroughput=1.5e6 / 8),
    '4G lento (1,6 Mbps, 150 ms)': dict(latency=150, downloadThroughput=1.6e6 / 8, uploadThroughput=0.75e6 / 8),
}
CASOS = {
    **({} if 'SOLO_IA' in sys.argv else {'mesa (link de mueble)': BASE + '?t=mesa&l=180&p=90&h=75'}),
    'POÄNG (objeto IA)': BASE + f'?v=1&obj={OBJ}&l=68&p=82&h=100',
}
res = {}
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for perfil, red in PERFILES.items():
        for caso, url in CASOS.items():
            ctx = nav.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx.route(re.compile(r'https://(us|us-assets)\.i\.posthog\.com/.*'), lambda r: r.abort())
            pg = ctx.new_page()
            cdp = ctx.new_cdp_session(pg)
            cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', dict(offline=False, **red))
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            bytes_ = [0]
            cdp.on('Network.loadingFinished', lambda e: bytes_.__setitem__(0, bytes_[0] + e.get('encodedDataLength', 0)))
            t0 = time.time()
            pg.goto(url, wait_until='domcontentloaded', timeout=180000)
            t_dom = time.time() - t0
            try:
                cond = "document.getElementById('mv').loaded === true && !document.getElementById('arBtn').hasAttribute('aria-disabled')"
                if 'obj=' in url: cond += " && document.getElementById('leyendaPill').textContent.includes('IA')"
                pg.wait_for_function(cond, timeout=240000, polling=100)
                t_3d = time.time() - t0
            except Exception as e:
                t_3d = None
            res[(perfil, caso)] = (round(t_dom, 1), round(t_3d, 1) if t_3d else 'no cargó', round(bytes_[0] / 1e6, 2))
            print(f'{perfil:28} | {caso:22} | página {t_dom:5.1f} s | 3D listo y botón de cámara activo {t_3d if t_3d is None else round(t_3d,1)} s | {bytes_[0]/1e6:.2f} MB bajados', flush=True)
            ctx.close()
    nav.close()
