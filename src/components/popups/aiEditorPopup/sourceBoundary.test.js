import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('composer AI-editor source boundary', () => {
  it('keeps composer ownership framework-neutral', () => {
    const composer = read('../../chat/composerAiEditor.js');
    const contract = read('./publicContract.js');
    const entry = read('./index.js');
    expect(composer).toContain("import('@components/popups/aiEditorPopup')");
    expect(composer).toContain('text: {_: \'textWithEntities\', ...trimRichText(value, entities)}');
    expect(composer).toContain('initialTones');
    expect(composer).not.toMatch(/solid-js|HotReloadGuard|solidBoundary|aiEditorPopup\.jsx/);
    expect(contract).toContain('openAiEditorPopupSolidBoundary(options)');
    expect(contract).not.toMatch(/solid-js|HotReloadGuard|createSignal|JSX/);
    expect(entry).toContain("from './publicContract'");
  });

  it('isolates the exact remaining Solid popup subtree behind one adapter', () => {
    const boundary = read('./solidBoundary.js');
    expect(boundary).toContain("from '@lib/solidjs/hotReloadGuardProvider'");
    expect(boundary).toContain("from './aiEditorPopup'");

    const remainingSolidOwners = [
      './aiEditorPopup.jsx',
      './bodyContent.jsx',
      './context.js',
      './creatorLink.jsx',
      './fixTab.jsx',
      './limits.js',
      './parts.jsx',
      './styleTab.jsx',
      './translateTab.jsx',
      './createTonePopup/index.jsx',
      './createTonePopup/CreateTonePopup.jsx',
      './createTonePopup/limits.js',
      './viewTonePopup/index.jsx',
      './viewTonePopup/ViewTonePopup.jsx'
    ];
    for(const path of remainingSolidOwners) {
      expect(read(path), path).toMatch(/solid-js|HotReloadGuard|indexTsx|I18nTsx/);
    }
  });
});
