#!/usr/bin/env node
import {execSync} from 'node:child_process';
import {cp, readdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeAndroidAssets} from './android-assets.mjs';
import {checkFontAssets} from './check-font-assets.mjs';
import {checkBundleMangling} from './check-bundle-mangling.mjs';

const require = createRequire(import.meta.url);
const keepAsset = require('../keepAsset.js');

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.resolve(projectRoot, process.argv[2] || 'dist');

async function copyStaticPublicAssets(publicDir, targetDir) {
  let copied = 0;
  let entries;
  try {
    entries = await readdir(publicDir, {withFileTypes: true});
  } catch(error) {
    return 0;
  }

  for(const entry of entries) {
    const rel = entry.isDirectory() ? `${entry.name}/` : entry.name;
    if(!keepAsset(rel) || entry.name.endsWith('.hbs')) {
      continue;
    }
    const src = path.join(publicDir, entry.name);
    const dest = path.join(targetDir, entry.name);
    await cp(src, dest, {recursive: true, force: false, errorOnExist: false});
    copied++;
  }
  return copied;
}

const SPA_404_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Ugram</title>
    <script>
      (function() {
        var R = /\\/(?:chats|profiles|settings|archived|contacts|calls|search|folders|auth)(?:\\/.*)?$/i;
        var p = location.pathname || '/';
        var m = p.match(R);
        var base = m ? (p.slice(0, m.index) || '/') : '/';
        if(!base.endsWith('/')) base += '/';
        var route = m ? m[0].replace(/^\\/+/, '') : p.replace(/^\\/+/, '');
        var params = new URLSearchParams(location.search || '');
        if(route) params.set('__ugram_route', route);
        var qs = params.toString();
        location.replace(location.origin + base + (qs ? '?' + qs : '') + (location.hash || ''));
      })();
    </script>
  </head>
  <body></body>
</html>
`;

async function writeGitHubPagesHelpers(targetDir) {
  await Promise.all([
    writeFile(path.join(targetDir, '404.html'), SPA_404_HTML, 'utf8'),
    writeFile(path.join(targetDir, '.nojekyll'), '', 'utf8')
  ]);
}

async function writeVersionManifest(targetDir) {
  let commit = 'unknown';
  try {
    commit = execSync('git rev-parse --short=7 HEAD', {cwd: projectRoot, stdio: ['ignore', 'pipe', 'ignore']}).toString('utf8').trim() || 'unknown';
  } catch(_err) {}
  let pkgVersion = '1.0.0';
  try {
    const pkg = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8'));
    if(pkg?.version) pkgVersion = pkg.version;
  } catch(_err) {}
  let versionFull = '';
  try {
    versionFull = (await readFile(path.join(projectRoot, 'public', 'version'), 'utf8')).trim();
  } catch(_err) {}
  const manifest = {
    version: versionFull || pkgVersion,
    pkgVersion,
    commit,
    builtAt: new Date().toISOString(),
    releaseUrl: 'https://github.com/brauliobo/ugram/releases',
    webUrl: 'https://brauliobo.github.io/ugram/'
  };
  await writeFile(path.join(targetDir, 'version.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

const [copiedEntries, fontCount, bundleResult, , version] = await Promise.all([
  copyStaticPublicAssets(path.join(projectRoot, 'public'), outputDir),
  checkFontAssets(outputDir, projectRoot),
  checkBundleMangling(outputDir),
  writeGitHubPagesHelpers(outputDir),
  writeVersionManifest(outputDir)
]);

await writeAndroidAssets(outputDir, version);

console.log(`copied ${copiedEntries} static public asset root(s) into ${path.relative(projectRoot, outputDir) || 'dist'}`);
console.log(`checked ${fontCount} production fonts and the tgico font face`);

if(bundleResult.offenders.length) {
  console.error(
    `\nThe production bundle is miscompiled in ${bundleResult.offenders.length} place(s):\n` +
    bundleResult.offenders.map((offender) => '  ' + offender).join('\n') + '\n'
  );
  process.exit(1);
}

if(bundleResult.mappedCount) {
  console.log(`checked ${bundleResult.totalChunks} chunks (${bundleResult.mappedCount} with sourcemaps), no miscompiled defaults and no lost string literals`);
} else {
  console.log(`checked ${bundleResult.totalChunks} chunks (no sourcemaps — verified no lost string literals)`);
}
