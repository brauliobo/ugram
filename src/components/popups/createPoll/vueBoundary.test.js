import fs from 'node:fs';
import path from 'node:path';

const directory = path.dirname(new URL(import.meta.url).pathname);
const read = (name) => fs.readFileSync(path.join(directory, name), 'utf8');

describe('create poll Vue boundary', () => {
  test('owns the composer rendering with Vue Pug and a neutral model/controller', () => {
    expect(read('CreatePollPopup.vue')).toContain('<template lang="pug">');
    expect(read('CreatePollMediaAttachment.vue')).toContain('<template lang="pug">');
    expect(read('PollRichInput.vue')).toContain('<template lang="pug">');
    for(const name of ['index.js', 'controller.js', 'model.js', 'mediaController.js']) {
      const source = read(name);
      expect(source).not.toMatch(/from ['"]solid-js(?:\/store)?['"]/);
      expect(source).not.toContain('createPopup(() =>');
      expect(source).not.toContain('invokeApi');
      expect(source).not.toContain('getUserMedia');
      expect(source).not.toContain('inputFieldMessage');
    }
  });

  test('keeps the public composer API free of the Solid hot-reload provider', () => {
    const composer = fs.readFileSync(path.join(directory, '../../chat/composerPollPopup.js'), 'utf8');
    expect(composer).toContain('openCreatePollPopup(props)');
    expect(composer).not.toContain('SolidJSHotReloadGuardProvider');
    for(const name of [
      'config.js',
      'emojiButtonWithOpacity.jsx',
      'index.jsx',
      'pollOptionsSectionContent.jsx',
      'pollSettingsSectionContent.jsx',
      'storeContext.js',
      'styles.module.scss'
    ]) expect(fs.existsSync(path.join(directory, name))).toBe(false);
  });
});
