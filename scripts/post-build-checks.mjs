#!/usr/bin/env node
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkFontAssets} from './check-font-assets.mjs';
import {checkBundleMangling} from './check-bundle-mangling.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.resolve(projectRoot, process.argv[2] || 'dist');

const [fontCount, bundleResult] = await Promise.all([
  checkFontAssets(outputDir, projectRoot),
  checkBundleMangling(outputDir)
]);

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
