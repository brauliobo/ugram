import {existsSync, readFileSync, statSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import pug from 'pug';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const popupRoot = dirname(fileURLToPath(import.meta.url));
const sourceRoot = resolve(popupRoot, '../../..');
const extensions = ['', '.js', '.vue', '.json', '/index.js', '/index.vue'];

function resolveImport(owner, specifier) {
  let base;
  if(specifier.startsWith('.')) base = resolve(dirname(owner), specifier);
  else if(specifier.startsWith('@components/popups/aiEditorPopup')) {
    base = join(popupRoot, specifier.slice('@components/popups/aiEditorPopup'.length));
  } else if(specifier === '@components/popups/vuePopupLifecycle') {
    base = join(sourceRoot, 'components/popups/vuePopupLifecycle');
  } else {
    return undefined;
  }
  for(const suffix of extensions) {
    const candidate = `${base}${suffix}`;
    if(existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`Cannot resolve ${specifier} from ${owner}`);
}

function walk(entry) {
  const visited = new Set();
  const visit = (owner) => {
    if(visited.has(owner)) return;
    visited.add(owner);
    const source = readFileSync(owner, 'utf8');
    const imports = source.matchAll(/(?:from\s*|import\s*\()(['"])([^'"]+)\1/g);
    for(const match of imports) {
      const resolved = resolveImport(owner, match[2]);
      if(resolved) visit(resolved);
    }
  };
  visit(resolve(popupRoot, entry));
  return visited;
}

function compileVue(owner) {
  const source = readFileSync(join(popupRoot, owner), 'utf8');
  const {descriptor, errors} = parse(source, {filename: owner});
  expect(errors, owner).toEqual([]);
  expect(descriptor.template?.lang, owner).toBe('pug');
  const compiled = compileTemplate({
    filename: owner,
    id: `ai-editor-${owner}`,
    preprocessCustomRequire: (id) => id === 'pug' ? pug : undefined,
    preprocessLang: 'pug',
    source: descriptor.template.content
  });
  expect(compiled.errors, owner).toEqual([]);
}

describe('AI editor native Vue boundary', () => {
  it.each(['publicContract.js', 'index.js', 'createTonePopup/index.js', 'viewTonePopup/index.js'])(
    'has no Solid or JSX popup owner reachable from %s',
    (entry) => {
      const owners = walk(entry);
      expect([...owners].some((owner) => ['.jsx', '.tsx'].includes(extname(owner)))).toBe(false);
      for(const owner of owners) {
        const source = readFileSync(owner, 'utf8');
        expect(source, owner).not.toMatch(/from ['"]solid-js|@helpers\/solid|HotReloadGuard|indexTsx/);
      }
      if(['publicContract.js', 'index.js'].includes(entry)) {
        expect([...owners]).toContain(join(popupRoot, 'AiEditorPopup.vue'));
      }
      expect([...owners]).toContain(join(sourceRoot, 'components/popups/vuePopupLifecycle.js'));
    }
  );

  it('compiles every popup view from native Pug templates', () => {
    [
      'AiEditorPopup.vue',
      'CreatorLink.vue',
      'CustomEmoji.vue',
      'RichTextHost.vue',
      'SelectedEffectHost.vue',
      'createTonePopup/CreateTonePopup.vue',
      'viewTonePopup/ViewTonePopup.vue'
    ].forEach(compileVue);
  });

  it('removes every obsolete Solid owner and keeps the public dynamic import', () => {
    const obsolete = [
      'solidBoundary.js', 'aiEditorPopup.jsx', 'bodyContent.jsx', 'context.js',
      'creatorLink.jsx', 'fixTab.jsx', 'limits.js', 'parts.jsx', 'styleTab.jsx',
      'translateTab.jsx', 'createTonePopup/index.jsx', 'createTonePopup/CreateTonePopup.jsx',
      'createTonePopup/limits.js', 'viewTonePopup/index.jsx', 'viewTonePopup/ViewTonePopup.jsx'
    ];
    for(const owner of obsolete) expect(existsSync(join(popupRoot, owner)), owner).toBe(false);

    const processor = readFileSync(join(sourceRoot, 'lib/internalLinkProcessor.js'), 'utf8');
    expect(processor).toContain("import('@components/popups/aiEditorPopup/viewTonePopup')");
    const start = processor.indexOf('showViewTonePopup({');
    expect(processor.slice(start, start + 180)).not.toContain('HotReloadGuard');
  });

  it('keeps composer ownership and its public options framework-neutral', () => {
    const composer = readFileSync(join(sourceRoot, 'components/chat/composerAiEditor.js'), 'utf8');
    expect(composer).toContain("import('@components/popups/aiEditorPopup')");
    expect(composer).toContain('backend.model.input.textWithEntities(trimmed.text, trimmed.entities)');
    expect(composer).toContain('initialTones');
    expect(composer).not.toMatch(/solid-js|HotReloadGuard|solidBoundary|aiEditorPopup\.jsx/);
  });

  it('keeps all owned production sources free of Solid and JSX ownership', () => {
    const owners = [
      ...walk('publicContract.js'),
      ...walk('createTonePopup/index.js'),
      ...walk('viewTonePopup/index.js')
    ].filter((owner) => owner.startsWith(popupRoot));
    for(const owner of new Set(owners)) {
      const source = readFileSync(owner, 'utf8');
      expect(extname(owner), owner).not.toMatch(/\.jsx|\.tsx/);
      expect(source, owner).not.toMatch(/solid-js|@helpers\/solid|HotReloadGuard|indexTsx/);
    }
  });
});
