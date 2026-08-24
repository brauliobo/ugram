import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createPlan,
  discoverFiles,
  outputPathFor,
  TranspileDiagnosticsError,
  writePlan
} from './transpile-first-party.mjs';

const fixtureRoot = path.resolve('scripts/fixtures/phase-3-transpile/input');

test('transpiles representative TypeScript and Solid JSX without changing strings', () => {
  const plan = createPlan({roots: [fixtureRoot], repoRoot: fixtureRoot});
  const byName = new Map(plan.map((item) => [path.basename(item.sourcePath), item]));
  const sample = byName.get('sample.ts');
  const component = byName.get('component.tsx');

  assert.equal(outputPathFor(sample.sourcePath), path.join(fixtureRoot, 'sample.js'));
  assert.equal(outputPathFor(component.sourcePath), path.join(fixtureRoot, 'component.jsx'));
  assert.match(sample.output, /import \{ runtimeValue \} from ['"]\.\/runtime['"]/);
  assert.doesNotMatch(sample.output, /@layer|\.\/config/);
  assert.match(sample.output, /const box = \(value\) => \(\{ value \}\)/);
  assert.match(sample.output, /const config = \{ name: 'phase-3', count: 1 \}/);
  assert.match(sample.output, /keep <T> : number and satisfies exactly/);
  assert.match(component.output, /<button data-label=\{props\.label\}>\{props\.label\}<\/button>/);
  assert.doesNotMatch(component.output, /solid-js/);
});

test('discovers files deterministically and excludes migration boundaries', () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'phase-3-transpile-'));
  try {
    for(const directory of [
      'src/vendor',
      'src/solid',
      'src/opus-recorder',
      'node_modules/package',
      'dist',
      'public'
    ]) fs.mkdirSync(path.join(temporaryRoot, directory), {recursive: true});
    fs.writeFileSync(path.join(temporaryRoot, 'src/keep.ts'), 'export const keep: string = \'yes\';\n');
    fs.writeFileSync(path.join(temporaryRoot, 'src/z-last.tsx'), 'export const view = <div />;\n');
    for(const directory of ['src/vendor', 'src/solid', 'src/opus-recorder', 'node_modules/package', 'dist', 'public']) {
      fs.writeFileSync(path.join(temporaryRoot, directory, 'ignored.ts'), 'const ignored: string = \'no\';\n');
    }
    fs.writeFileSync(path.join(temporaryRoot, 'src/types.d.ts'), 'declare const ignored: string;\n');

    assert.deepEqual(
      discoverFiles({roots: [path.join(temporaryRoot, 'src'), temporaryRoot], repoRoot: temporaryRoot}),
      [path.join(temporaryRoot, 'src/keep.ts'), path.join(temporaryRoot, 'src/z-last.tsx')]
    );
  } finally {
    fs.rmSync(temporaryRoot, {recursive: true, force: true});
  }
});

test('fails before writing when TypeScript reports a diagnostic', () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'phase-3-transpile-'));
  try {
    const sourcePath = path.join(temporaryRoot, 'broken.ts');
    fs.writeFileSync(sourcePath, 'export const broken: = 1;\n');
    assert.throws(
      () => createPlan({roots: [temporaryRoot], repoRoot: temporaryRoot}),
      (error) => error instanceof TranspileDiagnosticsError && error.diagnostics[0].filePath === sourcePath
    );
    assert.equal(fs.existsSync(path.join(temporaryRoot, 'broken.js')), false);
  } finally {
    fs.rmSync(temporaryRoot, {recursive: true, force: true});
  }
});

test('write mode emits the sibling file and removes only the source file', () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'phase-3-transpile-'));
  try {
    const sourcePath = path.join(temporaryRoot, 'write-me.ts');
    fs.writeFileSync(sourcePath, 'export const answer: number = 42;\n');
    const plan = createPlan({roots: [temporaryRoot], repoRoot: temporaryRoot});
    const renamed = [];
    writePlan(plan, (item) => renamed.push([item.sourcePath, item.targetPath]));
    assert.deepEqual(renamed, [[sourcePath, path.join(temporaryRoot, 'write-me.js')]]);
    assert.equal(fs.existsSync(sourcePath), false);
    assert.equal(fs.readFileSync(path.join(temporaryRoot, 'write-me.js'), 'utf8'), 'export const answer = 42;\n');
  } finally {
    fs.rmSync(temporaryRoot, {recursive: true, force: true});
  }
});
