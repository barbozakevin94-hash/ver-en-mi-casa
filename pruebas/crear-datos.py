"""Crea los archivos de prueba en pruebas/datos (no se suben al repo: el modelo pesa 12 MB).
Requiere: pip install trimesh pillow numpy"""
import os, numpy as np, trimesh
from PIL import Image, ImageDraw
D = os.path.join(os.path.dirname(__file__), 'datos'); os.makedirs(D, exist_ok=True)
rng = np.random.default_rng(1)
# Objeto con textura 2048 en PNG (pesa como uno de Meshy) y el nodo girado 90° y escalado ×2.
img = Image.fromarray(rng.integers(60, 200, (2048, 2048, 3)).astype('uint8'))
base = trimesh.creation.box(extents=[1.0, 0.25, 0.5]); base.apply_translation([0.3, 0.325, 0.1])
resp = trimesh.creation.box(extents=[1.0, 0.35, 0.12]); resp.apply_translation([0.3, 0.6, -0.09])
m = trimesh.util.concatenate([base, resp])
uv = np.c_[(m.vertices[:, 0] - m.vertices[:, 0].min()) / np.ptp(m.vertices[:, 0]), (m.vertices[:, 1] - m.vertices[:, 1].min()) / np.ptp(m.vertices[:, 1])]
m.visual = trimesh.visual.TextureVisuals(uv=uv, image=img)
esc = trimesh.Scene(); esc.add_geometry(m, transform=trimesh.transformations.rotation_matrix(np.pi / 2, [0, 1, 0]) @ np.diag([2, 2, 2, 1]))
esc.export(os.path.join(D, 'prueba-tex.glb'))  # mide 1 × 1,15 × 2 m
Image.fromarray(np.full((256, 256, 3), 128, 'uint8')).save(os.path.join(D, 'chica.jpg'), quality=80)
for nom, col in [('frente', (150, 95, 60)), ('costado', (140, 90, 55))]:
    im = Image.new('RGB', (1600, 1200), (235, 232, 226)); d = ImageDraw.Draw(im)
    d.rectangle([300, 500, 1300, 900], fill=col); d.rectangle([300, 300, 1300, 520], fill=tuple(c - 20 for c in col))
    im.save(os.path.join(D, f'sillon-{nom}.jpg'), quality=90)
im = Image.new('RGB', (1170, 2532), (250, 250, 250)); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 1170, 200], fill=(59, 89, 152)); d.rectangle([117, 506, 1053, 1519], fill=(120, 120, 125))
d.text((60, 1600), 'Sillon Nordico 3 cuerpos  $ 12.990', fill=(0, 0, 0))
im.save(os.path.join(D, 'captura-marketplace.jpg'), quality=85)  # captura de una publicación
print('datos de prueba en', D)
