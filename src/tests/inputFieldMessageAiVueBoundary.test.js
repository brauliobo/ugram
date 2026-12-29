import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');

function sourceFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = resolve(directory, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  }).filter((path) => /\.(?:js|jsx|ts|tsx|vue)$/.test(path));
}

describe('inputFieldMessage native Vue AI-button boundary', () => {
  it('keeps the active button render and reactivity in a Pug Vue SFC', () => {
    const component = read('src/components/chat/inputState/AiEditorButton.vue');
    const adapter = read('src/components/chat/inputState/aiEditorButtonVue.js');
    const controller = read('src/components/chat/inputState/aiEditorButtonController.js');

    expect(component).toContain('<template lang="pug">');
    expect(component).toContain('data-testid="input-field-message-ai-editor"');
    expect(component).toContain(':aria-label="getLabel()"');
    expect(component).not.toContain('solid-js');
    expect(adapter).toContain('import {mountVueRegion, VueRegionMode} from \'@/vue\'');
    expect(adapter).toContain('mountVueRegion({');
    expect(adapter).toContain('component: AiEditorButton');
    expect(adapter).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(adapter).not.toMatch(/\bmountVue\s*\(|createApp|vaporInteropPlugin/);
    expect(controller).not.toMatch(/from ['"](?:solid-js|vue)/);
    expect(controller).not.toContain('import ');
    expect(controller).toContain('options.openComposerAiEditor({');
    expect(controller).toContain('unobserve?.()');
  });

  it('preserves the shared input field and its exact AI apply contract', () => {
    const input = read('src/components/inputFieldMessage.js');

    for(const retained of [
      'InputFieldAnimated',
      'createEmojiDropdownButton',
      'getRichValueWithCaret',
      'numberThousandSplitterForStars',
      'props.listenerSetter',
      'props.onScroll',
      'props.onInput',
      'props.draft',
      'props.btnConfirm',
      'props.btnProps',
      'props.stars'
    ]) {
      expect(input).toContain(retained);
    }

    expect(input).toContain('import mountAiEditorButton from \'./chat/inputState/aiEditorButtonVue\'');
    expect(input).toContain('wrapDraftText(text.text');
    expect(input).toContain('entities: text.entities');
    expect(input).toContain('wrappingForPeerId: props.chatInput.chat.peerId');
    expect(input).toContain('inputField.setValueSilently(node)');
    expect(input).toContain('canSend: false');
    expect(input).toContain('shouldShowFromHeight: 100');
  });

  it('has no consumer of the removed Solid AI modules', () => {
    const oldButton = resolve(process.cwd(), 'src/components/chat/inputState/aiEditorButton.jsx');
    const oldHook = resolve(process.cwd(), 'src/components/chat/inputState/useAiEditorButton.jsx');
    const consumers = sourceFiles(resolve(process.cwd(), 'src')).filter((path) =>
      !path.endsWith('inputFieldMessageAiVueBoundary.test.js'));

    expect(existsSync(oldButton)).toBe(false);
    expect(existsSync(oldHook)).toBe(false);
    expect(consumers.some((path) => /(?:useAiEditorButton|inputState\/aiEditorButton(?:['"]|\.jsx))/.test(
      readFileSync(path, 'utf8')
    ))).toBe(false);
  });

  it('uses native keyboard semantics and logical RTL placement', () => {
    const component = read('src/components/chat/inputState/AiEditorButton.vue');
    const styles = read('src/scss/partials/_simpleMessageInput.scss');
    const tokens = read('src/scss/components/_tokens.scss');

    expect(component).toContain('button.chat-input-ai-editor-button.btn-icon(');
    expect(component).toContain('type="button"');
    expect(component).toContain('aria-hidden="true"');
    expect(styles).toContain('inset-inline-end: var(--ds-space-4)');
    expect(tokens).toContain('--ds-space-4: 1rem;');
    expect(styles).toContain('display: contents');
  });
});
