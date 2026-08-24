import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const pickerSource = readFileSync(resolve(process.cwd(), 'src/components/popups/pickUser.tsx'), 'utf8');
const forwardSource = readFileSync(resolve(process.cwd(), 'src/components/popups/forward.tsx'), 'utf8');
const styleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/popups/_forward.scss'), 'utf8');

describe('tdesktop-style share and forward surface', () => {
  it('keeps the title, search, recent peers, folders, recipient list, and footer as one popup composition', () => {
    expect(pickerSource).toContain('class="popup-forward"');
    expect(pickerSource).toContain('selector.selectorSearch.section.container.dataset.testid = \'forward-share-search\'');
    expect(pickerSource).toContain('group.container.dataset.testid = \'forward-share-recent-peers\'');
    expect(pickerSource).toContain('mount.dataset.testid = \'forward-share-folder-filters\'');
    expect(pickerSource).toContain('selector.section.container.dataset.testid = \'forward-share-recipient-list\'');
  });

  it('keeps forwarding and copy-link semantics on the existing manager-backed picker', () => {
    expect(forwardSource).toContain('titleLangKey: \'ShareWith\'');
    expect(forwardSource).toContain('showTopPeers: true');
    expect(forwardSource).toContain('chatRightsActions');
    expect(forwardSource).toContain('canCopyLink');
    expect(forwardSource).toContain('i18n(\'CopyLink\')');
  });

  it('uses connected rows and hides folder filters when there is no second category', () => {
    expect(styleSource).toContain('border-bottom: 1px solid var(--border-color)');
    expect(styleSource).toContain(':not(:has(.menu-horizontal-div-item + .menu-horizontal-div-item))');
    expect(styleSource).toContain('.popup-forward-footer');
    expect(styleSource).toContain('background-color: var(--background-color)');
  });
});
