import { execSync } from 'node:child_process';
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

/** The site version for problem reports: the git commit it was built from. */
function appVersion(): string {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch (e) {
    console.warn('No git commit for the version (not a git checkout?); using "dev".', e);
    return 'dev';
  }
}

// base './': the site works from any sub-path, e.g. https://<user>.github.io/<repo>/
// Two pages: the app, and the radio USB test page (also served at the same path by the dev server).
export default defineConfig({
  base: './',
  plugins: [licenses()],
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  build: { rolldownOptions: { input: { main: 'index.html', 'usb-test': 'tools/usb-test.html' } } },
});
