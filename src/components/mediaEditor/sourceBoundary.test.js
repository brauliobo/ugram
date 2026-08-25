import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('media editor neutral state boundary', () => {
  it('keeps state and history free of framework and browser ownership', () => {
    const source = [
      read('./state.js'),
      read('./history.js'),
      read('./adjustmentConfig.js'),
      read('./controller.js'),
      read('./canvas/controller.js'),
      read('./canvas/playbackController.js'),
      read('./canvas/sceneController.js'),
      read('./canvas/sceneGeometry.js')
    ].join('\n');

    expect(source).not.toMatch(/solid-js|vue|create(?:Root|Signal|Memo|Effect|Mutable)|window\.|document\.|\.jsx['"]/);
    expect(source).not.toMatch(/@components\/mediaEditor\/context|createApp|createVaporApp|vaporInteropPlugin|mountVue/);
    expect(source).not.toMatch(/VAPOR_WITH_VDOM|\b(?:bridge|vdom|wrapper)\b/i);
  });

  it('keeps canvas algorithms free of Solid and Vue owner APIs', () => {
    const source = [
      read('./adjustmentConfig.js'),
      read('./canvas/brushPainter.js'),
      read('./webgl/initWebGL.js')
    ].join('\n');

    expect(source).not.toMatch(/solid-js|from ['"]vue|create(?:Root|Signal|Memo|Effect|Mutable)|\.jsx['"]/);
    expect(source).not.toMatch(/createApp|createVaporApp|vaporInteropPlugin|mountVue/);
  });

  it('leaves context as the temporary Solid owner while delegating neutral logic', () => {
    const context = read('./context.js');

    expect(context).toContain('from \'@components/mediaEditor/state\'');
    expect(context).toContain('from \'@components/mediaEditor/history\'');
    expect(context).toContain('from \'solid-js\'');
    expect(context).toContain('createEditingMediaState({');
    expect(context).toContain('createDefaultMediaEditorState({');
    expect(context).toContain('pushMediaStateHistory(state, item)');
    expect(context).toContain('hasMediaStateModifications(initialMediaState, mediaState, approximateDeepEqual)');
    expect(context).toContain('deriveCanFinish(props.canFinishWithoutChanges, hasModifications())');
    expect(context).not.toMatch(/Object\.fromEntries|structuredClone|redoHistory\.splice|const keysToExcept/);
    expect(context).not.toMatch(/\bcreateApp|\bcreateVaporApp|vaporInteropPlugin|mountVue/);
  });
});
