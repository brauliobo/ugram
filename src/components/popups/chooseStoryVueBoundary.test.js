import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('native choose-story popup boundary', () => {
  it('keeps archived story selection and album diffing in a neutral controller', () => {
    const controller = read('popups/chooseStoryPopup.js');
    const surface = read('popups/ChooseStoryPopup.vue');
    expect(controller).toContain('createStoriesProfileController');
    expect(controller).toContain('StoriesSelection');
    expect(controller).toContain('getResult');
    expect(controller).toContain('cleanup()');
    expect(controller).toContain('storyController.dispose()');
    expect(controller).toContain("dispatchEvent('finish'");
    expect(controller).not.toContain('solid-js');
    expect(controller).not.toContain('PopupElement');
    expect(surface).toContain('<script setup vapor>');
    expect(surface).toContain('StoriesProfileGrid');
    expect(surface).not.toContain('defineSolidElement');
  });
});
