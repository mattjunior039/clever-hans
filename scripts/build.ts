import esbuild from 'esbuild';
import fs from 'node:fs';

fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync('public', 'dist', { recursive: true });
fs.copyFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'dist/ort-wasm-simd-threaded.wasm');
for (const f of ['bowlby-one/files/bowlby-one-latin-400-normal', 'atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal', 'atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal'])
  fs.copyFileSync(`node_modules/@fontsource/${f}.woff2`, `dist/${f.split('/').pop()}.woff2`);
await esbuild.build({ entryPoints: ['src/main.ts'], outfile: 'dist/main.js', bundle: true, format: 'esm', target: 'es2022', minify: true, external: ['node:*'] });
console.log('built dist/');
