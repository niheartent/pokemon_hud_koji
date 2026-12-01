const esbuild = require('esbuild');
const path = require('node:path');

const root = path.join(__dirname, '..');

esbuild.buildSync({
  entryPoints: [path.join(root, 'battle-prototype/main.js')],
  outfile: path.join(root, 'battle-prototype/app.bundle.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2022'],
  minify: true,
  sourcemap: true,
  legalComments: 'none',
});

console.log('Built offline Battle Layer prototype bundle.');
