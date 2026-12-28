import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const root = process.cwd();
const read = (file) => readFileSync(`${root}/src/${file}`, 'utf8');

describe('residual route and custom-element compatibility graph', () => {
  it('has native owners for the assigned residual roots', () => {
    const nativeOwners = [
      'components/chatTypeMenu/index.js',
      'components/emptySearchPlaceholder/index.js',
      'components/communities/communityAvatar.js',
      'components/communities/communityLinkSection.js',
      'components/communities/communityPeerDialogList.js',
      'components/sidebarRight/tabs/sharedMediaTab.js',
      'components/solidJsTabs/promiseCollector.js',
      'components/solidJsTabs/superTabProvider.js'
    ];

    for(const file of nativeOwners) {
      expect(existsSync(`${root}/src/${file}`), file).toBe(true);
      expect(read(file), file).not.toMatch(/\.jsx|createComponent\(|from ['"]solid-js(?:\/web|\/store)?['"]/);
    }
  });

  it('keeps simpleFormField static-dead after the production graph audit', () => {
    expect(existsSync(`${root}/src/components/simpleFormField/index.jsx`)).toBe(true);
    expect(read('components/simpleFormField/index.jsx')).toContain('export default SimpleFormField');
    expect(read('components/chat/suggestPostPopup/publishTimeFieldNative.js')).not.toContain('simpleFormField/index');
  });

  it('keeps the excluded shared-media body behind one explicit adapter', () => {
    const tab = read('components/sidebarRight/tabs/sharedMediaTab.js');
    const adapter = read('components/sidebarRight/tabs/sharedMediaLegacyAdapter.js');

    expect(tab).not.toMatch(/from ['"]solid-js(?:\/web|\/store)?['"]/);
    expect(tab).toContain('mountSharedMediaLegacy');
    expect(adapter).toContain("import('./sharedMedia.jsx')");
    expect(adapter).toContain('withSuperTabContext');
    expect(adapter).toContain('withPromiseCollectorContext');
  });

  it('migrates custom-element routes off defineSolidElement to Pure Vapor', () => {
    const factory = read('lib/solidjs/defineSolidElement.jsx');
    expect(factory).toContain('customElements.define');
    expect(existsSync(`${root}/src/components/addToFolderDropdownMenu/index.jsx`)).toBe(false);
    expect(existsSync(`${root}/src/components/sidebarLeft/tabs/editFolderInput/index.jsx`)).toBe(false);
    expect(read('components/addToFolderDropdownMenu/index.js')).not.toContain('defineSolidElement');
    expect(read('components/addToFolderDropdownMenu/index.js')).toContain('mountVueRegion');
    expect(read('components/sidebarLeft/tabs/editFolderInput/index.js')).not.toContain('defineSolidElement');
    expect(read('components/sidebarLeft/tabs/editFolderInput/index.js')).toContain('mountVueRegion');
    expect(read('components/chatTypeMenu/index.js')).not.toContain('defineSolidElement');
    expect(read('components/emptySearchPlaceholder/index.js')).not.toContain('defineSolidElement');
  });

  it('keeps neutral tab and promise contexts available to the excluded body', () => {
    expect(read('components/solidJsTabs/superTabProvider.js')).toContain('export function withSuperTabContext');
    expect(read('components/solidJsTabs/promiseCollector.js')).toContain('export function withPromiseCollectorContext');
    expect(read('components/solidJsTabs/superTabProvider.js')).not.toContain('createContext');
    expect(read('components/solidJsTabs/promiseCollector.js')).not.toContain('createContext');
  });
});
