#!/usr/bin/env node
import {cp, readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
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

const [copiedEntries, fontCount, bundleResult] = await Promise.all([
  copyStaticPublicAssets(path.join(projectRoot, 'public'), outputDir),
  checkFontAssets(outputDir, projectRoot),
  checkBundleMangling(outputDir)
]);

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
