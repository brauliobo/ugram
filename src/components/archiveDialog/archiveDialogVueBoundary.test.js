import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const read = (path) => readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), path), 'utf8');

describe('archive dialog native boundary', () => {
  it('uses a pure Vapor Pug surface and no Solid element adapter', () => {
    const owner = read('../archiveDialog.js');
    const surface = read('./ArchiveDialog.vue');

    expect(owner).not.toMatch(/solid-js|defineSolidElement|renderComponent|mountVue\(/);
    expect(owner).toContain('VueRegionMode.PURE_VAPOR');
    expect(surface).toContain('<script setup vapor>');
    expect(surface).toContain('<template lang="pug">');
  });

  it('keeps the archive element contract used by the dialog manager', () => {
    const owner = read('../archiveDialog.js');

    expect(owner).toContain('feedProps(props)');
    expect(owner).toContain('this.controls = {}');
    expect(owner).toContain('customElements.define(archiveDialogTagName, ArchiveDialog)');
    expect(owner).toContain('controls: this.controls');
  });

  it('renders the archive glyph through the shared icon font element', () => {
    const surface = read('./ArchiveDialog.vue');

    expect(surface).toMatch(/\.archive-dialog-media-content\s+span\.tgico\(aria-hidden="true"\)\s+\{\{ archiveIcon \}\}/);
    expect(surface).not.toMatch(/\.archive-dialog-media-content\s+\{\{ archiveIcon \}\}/);
  });
});
