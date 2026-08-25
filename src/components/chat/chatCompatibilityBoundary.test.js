import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const ownedFiles = [
  'checklistBubbleVue.js',
  'chatAutomation.js',
  'composerControlsVue.js',
  'inputState/aiEditorButtonVue.js',
  'suggestPostPopup/e2eHarness.js',
  'suggestPostPopup/index.js',
  'translationVue.js'
];

describe('chat compatibility mount boundary', () => {
  it('uses the centralized Vue region contract for every reachable mount', () => {
    for(const file of ownedFiles) {
      const source = readFileSync(`src/components/chat/${file}`, 'utf8');
      expect(source, file).toContain('mountVueRegion');
      expect(source, file).not.toContain('mountVue({');
      expect(source, file).not.toMatch(/solid-js|@helpers\/solid|renderComponent|wrapSolidComponent/);
      expect(source, file).toContain('VueRegionMode');
    }
  });
});
