import {readFileSync, readdirSync, statSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve('src');
const read = (path) => readFileSync(resolve(path), 'utf8');

function sourceFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = resolve(directory, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  }).filter((path) => /\.(?:js|jsx|ts|tsx|vue)$/.test(path));
}

describe('native Vue chat composer boundary', () => {
  test('owns the primary controls in Vue with a Pug template', () => {
    const component = read('src/components/chat/ChatComposerControls.vue');
    const adapter = read('src/components/chat/input.js');

    expect(component).toContain('<template lang="pug">');
    expect(component).toContain('data-testid="chat-composer-attach"');
    expect(component).toContain('data-testid="chat-composer-emoji"');
    expect(component).toContain('data-testid="chat-composer-send"');
    expect(adapter).toContain("import mountChatComposerControls from './composerControlsVue'");
    expect(adapter).toContain('this.newMessageWrapper = this.composerControls.root');
  });

  test('keeps the input model framework-neutral and removes the Solid attachment owner', () => {
    const model = read('src/components/chat/inputState/index.js');
    const consumers = sourceFiles(root).filter((path) => !path.endsWith('chatComposerVueBoundary.test.js'));

    expect(model).not.toContain("from 'solid-js");
    expect(model).not.toContain('createStore');
    expect(consumers.some((path) => /(?:from ['"].*attachMenuButton|attachMenuButton\.jsx)/.test(readFileSync(path, 'utf8')))).toBe(false);
  });

  test('keeps ChatInput free of Solid composer roots and private reactive adapters', () => {
    const adapter = read('src/components/chat/input.js');

    for(const forbidden of [
      "from 'solid-js'",
      '@helpers/solid/appSettings',
      '@stores/stars',
      'SolidJSHotReloadGuardProvider',
      'runWithHotReloadGuard',
      'createRoot(',
      'createSignal(',
      'createEffect(',
      'onCleanup('
    ]) {
      expect(adapter).not.toContain(forbidden);
    }

    expect(adapter).toContain('this.inputState = createChatInputState(this)');
    expect(adapter).toContain('this.effect = this.composerControls.getSelectedEffect');
    expect(adapter).toContain('this.setEffect = this.composerControls.setSelectedEffect');
  });

  test('owns AI editor, selected effect and viewport cleanup in Vue', () => {
    const component = read('src/components/chat/ChatComposerControls.vue');
    const adapter = read('src/components/chat/composerControlsVue.js');

    expect(component).toContain('data-testid="chat-composer-ai-editor"');
    expect(component).toContain('data-testid="chat-composer-selected-effect"');
    expect(component).toContain('watch(selectedEffect');
    expect(component).toContain('unsubscribeResize?.()');
    expect(component).toContain('unsubscribeViewport?.()');
    expect(component).toContain('invalidateSelectedEffectRender()');
    expect(component).toContain('isSelectedEffectRenderCurrent(render)');
    expect(component).toContain('selectedEffectDispose?.()');
    expect(adapter).toContain("import('./composerSelectedEffect')");
    expect(adapter).not.toContain("import createComposerSelectedEffectRenderer from './composerSelectedEffect'");
  });

  test('retains the synchronous ChatInput element contract', () => {
    const adapter = read('src/components/chat/input.js');

    for(const assignment of [
      'this.newMessageWrapper = this.composerControls.root',
      'this.attachMenu = this.composerControls.attach',
      'this.btnToggleEmoticons = this.composerControls.emoji',
      'this.btnSendContainer = this.composerControls.sendContainer',
      'this.btnSend = this.composerControls.send'
    ]) {
      expect(adapter).toContain(assignment);
    }
  });
});
