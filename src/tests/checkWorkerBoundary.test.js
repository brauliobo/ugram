// @vitest-environment node
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {
  checkWorkerBoundary,
  discoverWorkerEntries,
  extractImportSpecifiers,
  resolveImport
} from '../../scripts/check-worker-boundary.mjs';
import {ROOT} from '../../scripts/api-registry/extractor.mjs';

const tempDirs = [];

function makeTempRepo(files) {
  const dir = mkdtempSync(join(tmpdir(), 'ugram-worker-boundary-'));
  tempDirs.push(dir);
  for(const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(join(abs, '..'), {recursive: true});
    writeFileSync(abs, content, 'utf8');
  }
  return dir;
}

afterEach(() => {
  while(tempDirs.length) {
    rmSync(tempDirs.pop(), {recursive: true, force: true});
  }
});

describe('check-worker-boundary', () => {
  it('extracts static imports, re-exports, side-effect imports, query suffixes, and dynamic imports', () => {
    const code = [
      'import foo from "./a.js";',
      'import "./sideEffect";',
      'export {bar} from "./b?url";',
      'export * from "./c.worker.js?worker&url";',
      'async function load() { return import("./dynamic.js"); }'
    ].join('\n');
    expect(extractImportSpecifiers(code, 'entry.js')).toEqual([
      './a.js',
      './sideEffect',
      './b?url',
      './c.worker.js?worker&url',
      './dynamic.js'
    ]);
  });

  it('resolves aliases and strips ?worker / ?url suffixes', () => {
    const dir = makeTempRepo({
      'src/helpers/ok.js': 'export const ok = 1;\n',
      'src/lib/mainWorker/index.worker.js': 'import "@helpers/ok?url";\n'
    });
    expect(resolveImport('@helpers/ok?url', 'src/lib/mainWorker/index.worker.js', dir)).toBe('src/helpers/ok.js');
    expect(resolveImport('@helpers/ok?worker&url', 'src/lib/mainWorker/index.worker.js', dir)).toBe('src/helpers/ok.js');
  });

  it('flags worker graphs reaching components, stores, vue, pages, hooks, or apiManagerProxy through any import form', () => {
    const dir = makeTempRepo({
      'sw.js': 'import "./src/lib/serviceWorker/index.service.js";\n',
      'src/lib/serviceWorker/index.service.js': 'import "@helpers/bridge.js?url";\n',
      'src/helpers/bridge.js': [
        'export {x} from "@stores/appSettings";',
        'import "@hooks/useHeavyAnimationCheck";',
        'async function dyn() { return import("@components/icon"); }',
        'export * from "@lib/apiManagerProxy";',
        'import "@/vue/App.vue";',
        'import "@/pages/pageSignIn";'
      ].join('\n'),
      'src/stores/appSettings.js': 'export const x = 1;\n',
      'src/hooks/useHeavyAnimationCheck.js': 'export const h = 1;\n',
      'src/components/icon.js': 'export default function Icon() {}\n',
      'src/lib/apiManagerProxy.js': 'export default {};\n',
      'src/vue/App.vue': '<template><div/></template>\n',
      'src/pages/pageSignIn.js': 'export default {};\n'
    });

    const entries = discoverWorkerEntries(dir);
    expect(entries).toEqual(['src/lib/serviceWorker/index.service.js', 'sw.js']);

    const result = checkWorkerBoundary(dir);
    expect(result.ok).toBe(false);
    const swTargets = result.violations
      .filter((v) => v.entry === 'sw.js')
      .map((v) => v.target)
      .sort();
    expect(swTargets).toEqual([
      'src/components/icon.js',
      'src/hooks/useHeavyAnimationCheck.js',
      'src/lib/apiManagerProxy.js',
      'src/pages/pageSignIn.js',
      'src/stores/appSettings.js',
      'src/vue/App.vue'
    ]);
  });

  it('passes with zero violations on the real repository', () => {
    const result = checkWorkerBoundary(ROOT);
    expect(result.entries).toContain('src/lib/mainWorker/index.worker.js');
    expect(result.entries).toContain('sw.js');
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
  });
});
