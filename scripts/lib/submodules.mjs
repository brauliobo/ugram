import {existsSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';

export function readSubmodulePaths(root) {
  const gitmodulesPath = join(root, '.gitmodules');
  if(!existsSync(gitmodulesPath)) return new Set();
  const paths = new Set();
  for(const line of readFileSync(gitmodulesPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*path\s*=\s*(.+?)\s*$/);
    if(match) {
      paths.add(match[1].replaceAll('\\', '/').replace(/\/+$/, ''));
    }
  }
  return paths;
}

export function findGitRoot(startDir) {
  let dir = resolve(startDir);
  while(true) {
    if(existsSync(join(dir, '.gitmodules')) || existsSync(join(dir, '.git'))) {
      return dir;
    }
    const parent = dirname(dir);
    if(parent === dir) return resolve(startDir);
    dir = parent;
  }
}
