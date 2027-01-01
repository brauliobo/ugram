import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {relative, resolve} from 'node:path';
import {contracts, suiteFor} from './lib/test-suites.mjs';

const [mode, ...paths] = process.argv.slice(2);
const selected = new Map();
for(const path of paths) {
  const file = relative(process.cwd(), resolve(path)).replaceAll('\\', '/');
  const suite = suiteFor(file);
  if(!existsSync(file) || !suite || (mode === 'api') !== (suite === 'api')) {
    throw new Error(`Expected a ${mode === 'api' ? 'live API' : 'scenario or contract'} test file, got ${path}`);
  }
  if(!selected.has(suite)) selected.set(suite, []);
  selected.get(suite).push(file);
}

if(!paths.length) {
  if(mode === 'all') {
    selected.set('contracts', contracts);
    selected.set('integration', []);
    selected.set('browser', []);
  } else if(mode === 'api') {
    selected.set('api', ['src/tests/api']);
  } else {
    throw new Error('Name the scenario or contract files to run.');
  }
}

for(const [suite, files] of selected) {
  const command = {
    contracts: ['vitest', 'run', '--maxWorkers=3'],
    integration: ['vitest', 'run', '-c', 'vitest.integration.config.mjs', '--maxWorkers=3'],
    browser: ['playwright', 'test', '-c', 'playwright.integration.config.mjs'],
    api: ['vitest', 'run', '--maxWorkers=3']
  }[suite];
  const [bin, ...args] = command;
  const result = spawnSync(bin, [...args, ...files], {stdio: 'inherit'});
  if(result.error) throw result.error;
  if(result.status !== 0) process.exit(result.status ?? 1);
}
