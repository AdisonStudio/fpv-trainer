import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** This project's MIT licence plus the licence of the bundled three.js (MIT requires shipping it). */
const licenseText = (): string =>
  [
    'FPV Trick Trainer',
    readFileSync('LICENSE', 'utf8'),
    '-'.repeat(72),
    'three.js (bundled in this site)',
    readFileSync('node_modules/three/LICENSE', 'utf8'),
  ].join('\n\n');

function licenses(): Plugin {
  return {
    name: 'licenses-txt',
    configureServer(server) {
      server.middlewares.use('/LICENSES.txt', (_req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(licenseText());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'LICENSES.txt', source: licenseText() });
    },
  };
}

// base './': the site works from any sub-path, e.g. https://<user>.github.io/<repo>/
export default defineConfig({ base: './', plugins: [licenses()] });
