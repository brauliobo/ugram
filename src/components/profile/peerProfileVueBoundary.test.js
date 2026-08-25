import {existsSync, readFileSync} from 'node:fs';
import {dirname, extname, resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';

const read = (relativePath) => readFileSync(resolve(relativePath), 'utf8');
const sourceRoot = resolve('src');
const profileRoot = resolve(sourceRoot, 'components/profile');
const aliases = {
  '@components/': 'components/',
  '@helpers/': 'helpers/',
  '@lib/': 'lib/',
  '@stores/': 'stores/',
  '@appManagers/': 'lib/appManagers/',
  '@/': ''
};

function resolveSourceImport(owner, specifier) {
  let base;
  if(specifier.startsWith('.')) base = resolve(dirname(owner), specifier);
  else {
    const alias = Object.keys(aliases).find((value) => specifier.startsWith(value));
    if(!alias) return;
    base = resolve(sourceRoot, aliases[alias], specifier.slice(alias.length));
  }
  const candidates = extname(base) ? [base] : [
    base + '.js',
    base + '.jsx',
    base + '.vue',
    base + '.ts',
    base + '.tsx',
    resolve(base, 'index.js'),
    resolve(base, 'index.jsx'),
    resolve(base, 'index.vue')
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

function collectProfileSourceGraph(...entries) {
  const pending = [...entries];
  const graph = new Map();
  while(pending.length) {
    const file = pending.pop();
    if(graph.has(file) || !file.startsWith(profileRoot)) continue;
    const source = readFileSync(file, 'utf8');
    graph.set(file, source);
    for(const match of source.matchAll(/(?:from\s+|import\s*\()(['"])([^'"]+)\1/g)) {
      const dependency = resolveSourceImport(file, match[2]);
      if(dependency) pending.push(dependency);
    }
  }
  return graph;
}

function compileVapor(relativePath) {
  const source = read(relativePath);
  const {descriptor, errors} = parse(source, {filename: relativePath});
  const script = compileScript(descriptor, {id: relativePath, vapor: true});
  const template = compileTemplate({
    filename: relativePath,
    id: relativePath,
    preprocessLang: descriptor.template.lang,
    source: descriptor.template.content,
    vapor: true
  });
  return {descriptor, errors, script, template};
}

describe('peer profile pure Vapor boundary', () => {
  const components = [
    'src/components/profile/PeerProfile.vue',
    'src/components/profile/PeerProfileAvatar.vue'
  ];
  const graph = [
    ...components,
    'src/components/profile/peerProfileController.js',
    'src/components/profile/peerProfileMount.js'
  ];

  it('compiles the profile surface and avatar as Vapor Pug components', () => {
    components.forEach((relativePath) => {
      const {descriptor, errors, script, template} = compileVapor(relativePath);
      expect(errors, relativePath).toEqual([]);
      expect(descriptor.vapor, relativePath).toBe(true);
      expect(descriptor.template.lang, relativePath).toBe('pug');
      expect(script.content, relativePath).toContain('__vapor: true');
      expect(template.errors, relativePath).toEqual([]);
      expect(template.code, relativePath).toContain('export function render');
    });
  });

  it('uses the centralized pure Vapor mount and no legacy profile owner', () => {
    const source = graph.map(read).join('\n');
    const mount = read('src/components/profile/peerProfileMount.js');

    expect(mount).toContain('mountVueRegion');
    expect(mount).toContain('VueRegionMode.PURE_VAPOR');
    expect(source).not.toMatch(/solid-js|wrapSolidComponent|\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin|from\s*['"][^'"]+\.jsx['"]|__awaiter/);
    expect(existsSync(resolve('src/components/peerProfile.jsx'))).toBe(false);
    expect(existsSync(resolve('src/components/peerProfileAvatars.js'))).toBe(false);
  });

  it('removes only the profile callers while retaining shared Solid helpers', () => {
    const sharedMedia = read('src/components/sidebarRight/tabs/sharedMedia.jsx');
    const helper = read('src/helpers/solid/wrapSolidComponent.js');

    expect(sharedMedia).toContain("from '@components/profile/peerProfileMount'");
    expect(sharedMedia).not.toContain('renderPeerProfile');
    expect(sharedMedia).not.toContain('HotReloadGuard,');
    expect(helper).toContain('export function wrapSolidComponent');
  });

  it('keeps the transitive profile-owned graph free of legacy renderers', () => {
    const graph = collectProfileSourceGraph(
      resolve(profileRoot, 'PeerProfile.vue'),
      resolve(profileRoot, 'peerProfileMount.js')
    );
    const sources = [...graph.values()].join('\n');
    const violations = [...graph.entries()]
      .filter(([, source]) => /solid-js|@helpers\/solid|@lib\/solidjs|wrapSolidComponent|\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin|__awaiter/.test(source))
      .map(([file]) => file.slice(sourceRoot.length + 1));

    expect(violations).toEqual([]);
    expect([...graph.keys()].some((file) => file.endsWith('.jsx') || file.endsWith('.tsx'))).toBe(false);
    expect(sources).toContain('getUserProfileDialogMoreActions');
    expect(graph.has(resolve(profileRoot, 'PeerProfileAvatar.vue'))).toBe(true);
    expect(graph.has(resolve(profileRoot, 'peerProfileController.js'))).toBe(true);
    expect(graph.has(resolve(profileRoot, 'peerProfileMount.js'))).toBe(true);
  });

  it('owns the profile sections and manager-backed cleanup contract', () => {
    const controller = read('src/components/profile/peerProfileController.js');
    const surface = read('src/components/profile/PeerProfile.vue');

    for(const marker of [
      'pinnedGifts',
      'saved_music',
      'personal_channel_id',
      'linkedCommunity',
      'commonGroupsCount',
      'birthday',
      'openStories',
      'toggleMute',
      'copyTextToClipboard'
    ]) {
      expect(controller + surface).toContain(marker);
    }
    expect(controller).toContain('unsubscribeFullPeer?.()');
    expect(controller).toContain('options.setCollapsedOn.classList.remove');
    expect(surface).toContain('data-profile-action="message"');
    expect(surface).toContain('data-profile-action="call"');
    expect(surface).toContain('data-profile-action="more"');
  });
});
