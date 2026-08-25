import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import fontAssetsPlugin from './font-assets-plugin.mjs';

const temporaryRoots = [];

function createTemporaryRoot() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ugram-font-assets-'));
  temporaryRoots.push(root);
  return root;
}

function createFontSource(root) {
  const publicDir = path.join(root, 'custom-public');
  const fontsDir = path.join(publicDir, 'assets', 'fonts');
  mkdirSync(fontsDir, {recursive: true});
  writeFileSync(path.join(fontsDir, 'tgico.woff'), 'font-data');
  return publicDir;
}

afterEach(() => {
  temporaryRoots.splice(0).forEach((root) => rmSync(root, {recursive: true, force: true}));
});

describe('fontAssetsPlugin', () => {
  it('copies fonts into the resolved alternate build output', () => {
    const root = createTemporaryRoot();
    const publicDir = createFontSource(root);
    const plugin = fontAssetsPlugin();

    plugin.configResolved({
      root,
      publicDir,
      build: {
        outDir: 'build/alternate',
        write:  true
      }
    });
    plugin.closeBundle();

    expect(readFileSync(path.join(root, 'build', 'alternate', 'assets', 'fonts', 'tgico.woff'), 'utf8'))
    .toBe('font-data');
  });

  it('does not write fonts when build output is disabled', () => {
    const root = createTemporaryRoot();
    const publicDir = createFontSource(root);
    const plugin = fontAssetsPlugin();

    plugin.configResolved({
      root,
      publicDir,
      build: {
        outDir: 'build/no-write',
        write:  false
      }
    });

    expect(() => plugin.closeBundle()).not.toThrow();
    expect(existsSync(path.join(root, 'build', 'no-write', 'assets', 'fonts', 'tgico.woff'))).toBe(false);
  });
});
