import {existsSync, readFileSync} from 'node:fs';
import {dirname, extname, resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';

const root = resolve('src/components/mediaViewer');
const read = (path) => readFileSync(resolve(path), 'utf8');

function resolveImport(owner, specifier) {
  let base;
  if(specifier.startsWith('.')) base = resolve(dirname(owner), specifier);
  else if(specifier.startsWith('@/')) base = resolve('src', specifier.slice(2));
  else if(specifier.startsWith('@helpers/')) base = resolve('src/helpers', specifier.slice('@helpers/'.length));
  else if(specifier.startsWith('@lib/')) base = resolve('src/lib', specifier.slice('@lib/'.length));
  else return;
  const candidates = extname(base) ? [base] : [base + '.js', base + '.vue'];
  return candidates.find((candidate) => existsSync(candidate));
}

function collectGraph(...entries) {
  const pending = entries.map((entry) => resolve(entry));
  const graph = new Map();
  while(pending.length) {
    const file = pending.pop();
    if(!file || graph.has(file) || !file.startsWith(root)) continue;
    const source = read(file);
    graph.set(file, source);
    for(const match of source.matchAll(/(?:from\s+|import\s*\()(['"])([^'"]+)\1/g)) {
      const dependency = resolveImport(file, match[2]);
      if(dependency) pending.push(dependency);
    }
  }
  return graph;
}

describe('profile detail viewer pure Vapor boundary', () => {
  it('compiles the full-screen viewer as Pug Vapor', () => {
    const source = read('src/components/mediaViewer/ProfileDetailViewer.vue');
    const {descriptor, errors} = parse(source, {filename: 'ProfileDetailViewer.vue'});
    const script = compileScript(descriptor, {id: 'profile-detail-viewer', vapor: true});
    const template = compileTemplate({
      filename: 'ProfileDetailViewer.vue',
      id: 'profile-detail-viewer',
      preprocessLang: descriptor.template.lang,
      source: descriptor.template.content,
      vapor: true
    });
    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template.lang).toBe('pug');
    expect(script.content).toContain('__vapor: true');
    expect(template.errors).toEqual([]);
  });

  it('keeps the viewer graph free of Solid, JSX, and legacy app ownership', () => {
    const graph = collectGraph(
      'src/components/mediaViewer/profileDetailViewerMount.js',
      'src/components/mediaViewer/ProfileDetailViewer.vue',
      'src/components/mediaViewer/profileDetailViewerController.js'
    );
    expect(graph.size).toBe(3);
    const sources = [...graph.values()].join('\n');
    expect(sources).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|createApp|createVaporApp|vaporInteropPlugin|\bmountVue\s*\(|__awaiter/);
    expect([...graph.keys()].some((file) => file.endsWith('.jsx') || file.endsWith('.tsx'))).toBe(false);
    expect(sources).toContain('VueRegionMode.PURE_VAPOR');
  });
});
