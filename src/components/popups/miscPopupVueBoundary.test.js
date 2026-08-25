import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve(process.cwd(), 'src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('miscellaneous popup migration boundary', () => {
  it('keeps the create-bot surface in the pure Vapor/Pug graph', () => {
    const controller = read('createBot/createBotController.js');
    const surface = read('createBot/CreateBotPopup.vue');
    const wrapper = read('createBot/index.jsx');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(surface).toContain('<script setup vapor>');
    expect(surface).toContain('<template lang="pug">');
    for(const source of [controller, surface, wrapper]) {
      expect(source).not.toContain('solid-js');
      expect(source).not.toContain('appendSolid');
    }
  });

  it('keeps native popup owners free of Solid append points', () => {
    for(const name of ['communityPrivateChat.js', 'floatingStarsBalance.js', 'makePaid.jsx', 'toggleReadDate.jsx']) {
      const source = read(name);
      expect(source).not.toContain('solid-js');
      expect(source).not.toContain('appendSolid');
    }
    expect(read('communityPrivateChat.jsx')).toContain("./communityPrivateChat.js");
    expect(read('floatingStarsBalance.jsx')).toContain("./floatingStarsBalance.js");
  });

  it('moves limit-line geometry into a neutral DOM owner', () => {
    const owner = readFileSync(resolve(process.cwd(), 'src/components/limitLine.js'), 'utf8');
    const adapter = readFileSync(resolve(process.cwd(), 'src/components/limitLineTsx.jsx'), 'utf8');
    expect(owner).not.toContain('solid-js');
    expect(owner).toContain('RangeSelector');
    expect(adapter).toContain('createLimitLine');
  });
});
