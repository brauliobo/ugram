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

  it('owns production state through the neutral session and pure Vapor root', () => {
    const boundary = read('./index.js');
    const session = read('./productionSession.js');

    expect(boundary).toContain("import {mountVueRegion, VueRegionMode} from '@/vue';");
    expect(boundary).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(boundary).toContain('component: MediaEditorRoot');
    expect(session).toContain('createEditingMediaState({');
    expect(session).toContain('createDefaultMediaEditorState({');
    expect(session).toContain('hasMediaStateModifications(');
    expect(`${boundary}\n${session}`).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|\.jsx['"]/);
    expect(`${boundary}\n${session}`).not.toMatch(/\bmountVue\b|createApp|createVaporApp|vaporInteropPlugin|renderComponent/);
  });
});
