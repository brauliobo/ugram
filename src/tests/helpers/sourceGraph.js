import {existsSync, readFileSync} from 'node:fs';
import {dirname, extname, resolve} from 'node:path';

const aliases = {
  '@appManagers/': 'lib/appManagers/',
  '@components/': 'components/',
  '@helpers/': 'helpers/',
  '@lib/': 'lib/'
};

export function resolveSourceImport(sourceRoot, owner, specifier) {
  let base;
  if(specifier.startsWith('.')) {
    base = resolve(dirname(owner), specifier);
  }
  else {
    const alias = Object.keys(aliases).find((value) => specifier.startsWith(value));
    if(!alias)
      return;
    base = resolve(sourceRoot, aliases[alias], specifier.slice(alias.length));
  }
  const candidates = extname(base) ? [base] : [
    base + '.js',
    base + '.jsx',
    resolve(base, 'index.js'),
    resolve(base, 'index.jsx')
  ];
  return candidates.find(existsSync);
}

export function collectSourceGraph(sourceRoot, entry, boundary) {
  const pending = [entry];
  const visited = new Map();
  while(pending.length) {
    const file = pending.pop();
    if(visited.has(file))
      continue;
    const source = readFileSync(file, 'utf8');
    visited.set(file, source);
    for(const match of source.matchAll(/(?:from\s+|import\s*\()(['"])([^'"]+)\1/g)) {
      const dependency = resolveSourceImport(sourceRoot, file, match[2]);
      if(dependency?.startsWith(boundary))
        pending.push(dependency);
    }
  }
  return visited;
}
