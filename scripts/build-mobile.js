const fs = require('fs');
const path = require('path');
require('dotenv').config();
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'www');
const apiBaseUrl = String(process.env.SOFTWAV_API_BASE_URL || '').trim();
const requireApi = process.argv.includes('--require-api');

function validateApiBaseUrl(value) {
  if (!value) {
    if (requireApi) {
      throw new Error('Set SOFTWAV_API_BASE_URL to the deployed HTTPS API origin before syncing native apps.');
    }
    return '';
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('SOFTWAV_API_BASE_URL must be a valid HTTPS origin.');
  }

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('SOFTWAV_API_BASE_URL must be an HTTPS origin without credentials, path, query, or fragment.');
  }

  return url.origin;
}

const apiOrigin = validateApiBaseUrl(apiBaseUrl);
const files = [
  'index.html',
  'home.html',
  'discover.html',
  'artists.html',
  'library.html',
  'generate playlist.html',
  'suggest artist.html',
  'the-soft-wave.html',
  'app-shell.html',
  'styles.css',
  'recommendation-engine.js',
  'privacy.html',
  'delete-account.html',
  'manifest.webmanifest',
  'sw.js',
  'favicon.ico',
];
const directories = ['Assets', 'js'];

for (const item of [...files, ...directories]) {
  if (!fs.existsSync(path.join(root, item))) {
    throw new Error(`Required mobile web asset is missing: ${item}`);
  }
}

fs.rmSync(webDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });

for (const file of files) {
  fs.copyFileSync(path.join(root, file), path.join(webDir, file));
}

for (const directory of directories) {
  fs.cpSync(path.join(root, directory), path.join(webDir, directory), { recursive: true });
}

const indexPath = path.join(webDir, 'index.html');
let indexHtml = fs.readFileSync(indexPath, 'utf8');
const appScript = '  <script src="./js/app-shell.js"></script>';
if (!indexHtml.includes(appScript)) {
  throw new Error('Could not find the Soft WAV app entry script in index.html.');
}

indexHtml = indexHtml.replace(
  appScript,
  '  <script src="./runtime-config.js"></script>\n' +
  '  <script src="./js/native-app.js"></script>\n' +
  appScript
);
fs.writeFileSync(indexPath, indexHtml);
fs.writeFileSync(
  path.join(webDir, 'runtime-config.js'),
  `window.SOFTWAV_API_BASE_URL = ${JSON.stringify(apiOrigin)};\n`
);

fs.mkdirSync(path.join(webDir, 'js'), { recursive: true });
esbuild.buildSync({
  entryPoints: [path.join(root, 'native-app-entry.js')],
  outfile: path.join(webDir, 'js', 'native-app.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
});

if (!apiOrigin) {
  console.warn('Built mobile assets without an API origin. Set SOFTWAV_API_BASE_URL and run npm run cap:sync before testing or release.');
}

console.log(`Built Capacitor web assets in ${path.relative(root, webDir)}.`);
