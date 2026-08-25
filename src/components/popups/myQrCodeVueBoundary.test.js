import {existsSync, readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('my QR code Vue boundary', () => {
  it('compiles the native Vue 3 Pug layout', () => {
    const path = './MyQrCodePopup.vue';
    const parsed = parse(read(path), {filename: path});
    expect(parsed.errors).toEqual([]);
    const template = parsed.descriptor.template;
    const compiled = compileTemplate({
      filename: path,
      id: path,
      preprocessLang: template.lang,
      source: template.content
    });
    expect(compiled.errors).toEqual([]);
  });

  it('keeps the owner and its popup-owned transitive sources on Vue without procedural or Solid rendering', () => {
    const sources = [
      './myQrCode.js',
      './MyQrCodePopup.vue',
      './myQrCodeModel.js',
      './myQrCodeCanvas.js'
    ].map(read).join('\n');
    expect(sources).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(sources).toContain('<template lang="pug">');
    expect(sources).not.toMatch(/solid-js|PopupElement|createPopup|AvatarNewTsx|ChatBackgroundLayer|__awaiter/);
    expect(sources).not.toMatch(/apiManager\.invokeApi|apiManagerProxy\.invoke/);
  });

  it('removes the superseded zero-consumer Solid owner and scoped stylesheet', () => {
    expect(existsSync(new URL('./myQrCode.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('./myQrCode.module.scss', import.meta.url))).toBe(false);
  });

  it('keeps the public default call signature and all consumers on the extensionless owner', () => {
    const owner = read('./myQrCode.js');
    expect(owner).toContain('export default async function showMyQrCodePopup(peerId = rootScope.myId, options)');
    const consumers = [
      '../../vue/settings/settingsOverviewProfileActions.js',
      '../../lib/solidjs/hotReloadGuardProvider.jsx',
      '../sidebarLeft/tabs/settings.jsx',
      '../profile/userProfileDialogProduction.js',
      '../peerProfile.jsx'
    ].map(read).join('\n');
    expect(consumers).not.toContain('@components/popups/myQrCode.jsx');
    expect(consumers.match(/@components\/popups\/myQrCode/g)).toHaveLength(4);
  });
});
