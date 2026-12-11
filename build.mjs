// Compila la app para que abra rápido en el celular:
// - app.min.js: el código de la app + el exportador GLB en un solo archivo minificado.
// - vendor/: three.js, model-viewer y las fuentes servidas desde el propio dominio
//   (sin conexiones a otros servidores y con caché larga: ver _headers).
// Uso: npm run build   (después de cambiar algo en src/, builder.js o tiendas.js)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';

const pkg = (n) => JSON.parse(readFileSync(`node_modules/${n}/package.json`, 'utf8')).version;
const THREE = `vendor/three-${pkg('three')}`;
const MV = `vendor/model-viewer-${pkg('@google/model-viewer')}`;
const FUENTES = 'vendor/fuentes-1';
for (const d of [THREE, MV, FUENTES]) mkdirSync(d, { recursive: true });

copyFileSync('node_modules/three/build/three.core.min.js', `${THREE}/three.core.min.js`);
copyFileSync('node_modules/three/build/three.module.min.js', `${THREE}/three.module.min.js`);
copyFileSync('node_modules/@google/model-viewer/dist/model-viewer-module.min.js', `${MV}/model-viewer-module.min.js`);
copyFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', `${FUENTES}/inter.woff2`);
copyFileSync('node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-500-normal.woff2', `${FUENTES}/garamond-500.woff2`);
copyFileSync('node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-600-normal.woff2', `${FUENTES}/garamond-600.woff2`);

await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  // Solo «three» queda afuera (lo comparte con model-viewer por el mapa de importación de index.html);
  // los complementos como el exportador GLB sí van adentro.
  plugins: [{ name: 'three-externo', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', external: true })); } }],
  outfile: 'app.min.js',
  legalComments: 'none',
  logLevel: 'info',
});
console.log(`listo: app.min.js, ${THREE}, ${MV}, ${FUENTES}`);
