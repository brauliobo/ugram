import {createHash} from 'node:crypto';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {androidWorker, isBuildAsset} from '../src/ugram/androidUpdate.js';

export async function writeAndroidAssets(targetDir, {commit, builtAt}) {
  const entries = await readdir(targetDir, {recursive: true, withFileTypes: true});
  const files = entries.filter(entry => entry.isFile()).map(entry =>
    path.relative(targetDir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')
  ).sort();
  const workers = files.filter(file => /^sw-[\w-]{8}\.js$/.test(file));
  if(workers.length !== 1) throw new Error('Expected one compiled service worker');
  const assets = {};
  for(const file of files) {
    if(!isBuildAsset(file) || file === workers[0]) continue;
    assets[file] = createHash('sha256').update(await readFile(path.join(targetDir, file))).digest('hex');
  }
  await writeFile(path.join(targetDir, androidWorker), `import './${workers[0]}';\n`);
  await writeFile(path.join(targetDir, 'android-assets.json'), JSON.stringify({commit, builtAt, assets}));
}
