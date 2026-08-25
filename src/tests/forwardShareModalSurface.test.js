import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const pickerSource = readFileSync(resolve(process.cwd(), 'src/components/popups/pickUser.js'), 'utf8');
const selectorSource = readFileSync(resolve(process.cwd(), 'src/components/appSelectPeers.js'), 'utf8');
const forwardSource = readFileSync(resolve(process.cwd(), 'src/components/popups/forward.jsx'), 'utf8');
const forwardFooterSource = readFileSync(resolve(process.cwd(), 'src/components/popups/PickUserForwardFooter.vue'), 'utf8');
const styleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/popups/_forward.scss'), 'utf8');
const selectionSource = readFileSync(resolve(process.cwd(), 'src/components/popups/forwardShareSelection.js'), 'utf8');
describe('tdesktop-style share and forward surface', () => {
    it('composes the tdesktop share surface from a search row, folders, and a recipient grid', () => {
        expect(pickerSource).toContain("className: 'popup-forward'");
        expect(pickerSource).toContain("setAttribute('data-testid', 'forward-share-search')");
        expect(pickerSource).toContain('mount.dataset.testid = \'forward-share-folder-filters\'');
        expect(pickerSource).toMatch(/else\s+if\(options\.recipientGrid\)/);
        expect(pickerSource).toContain('selector.section.container.dataset.testid = \'forward-share-recipient-list\'');
        expect(pickerSource).toContain('recipientGrid: true');
        expect(pickerSource).toContain('showSelectedChips: options.showSelectedChips');
        expect(selectorSource).toContain('if (!this.showSelectedChips)');
    });
    it('keeps forwarding and copy-link semantics on the existing manager-backed picker', () => {
        expect(forwardSource).toContain('titleLangKey: \'ShareTo\'');
        expect(forwardSource).toContain('recipientGrid: true');
        expect(forwardSource).toContain('multiSelect: \'enabled\'');
        expect(forwardSource).toContain('useTopics: getForwardUseTopics(noTopics)');
        expect(forwardSource).toContain('showSelectedChips: false');
        expect(forwardSource).toContain('chatRightsActions');
        expect(forwardSource).toContain('canCopyLink');
        expect(forwardSource).toContain('createForwardFooterController');
        expect(forwardSource).toContain("type: 'forward-message'");
        expect(selectionSource).toContain('getForwardFooterMode');
        expect(forwardFooterSource).toContain("i18n.t('CopyShareLink')");
    });
    it('uses a four-column circular recipient grid and hides folder filters when there is no second category', () => {
        expect(styleSource).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
        expect(styleSource).toContain('.selector-recipient-grid-avatar');
        expect(styleSource).toContain('.selector-recipient-grid-avatar-container');
        expect(styleSource).toContain('bottom: -.25rem');
        expect(styleSource).toContain('border-radius: 50%');
        expect(styleSource).toContain(':not(:has(.menu-horizontal-div-item + .menu-horizontal-div-item))');
        expect(styleSource).toContain('.popup-forward-footer');
        expect(styleSource).toContain('background-color: var(--background-color)');
        expect(styleSource).toContain('object-fit: cover');
        expect(styleSource).toContain('align-items: center');
        expect(styleSource).toContain('justify-content: center');
    });
    it('keeps recipient cards keyboard-operable and the modal controls named', () => {
        expect(selectorSource).toContain("listenerSetter.add(card)('keydown'");
        expect(selectorSource).toContain("event.key !== 'Enter'");
        expect(selectorSource).toContain("event.key !== ' '");
        expect(readFileSync(resolve(process.cwd(), 'src/components/popups/PickUserPopup.vue'), 'utf8')).toContain("popupProps.canGoBack ? 'Back' : 'Close'");
        expect(pickerSource).not.toContain('|| !e.isTrusted');
        expect(pickerSource).toContain('const nextIsMonoforum = peerId.isAnyChat()');
        expect(pickerSource).toContain("row.container.setAttribute('role', 'button')");
        expect(pickerSource).toContain('row.container.tabIndex = 0');
    });
    it('keeps topic navigation behind an explicit picker option', () => {
        expect(pickerSource).toContain('shouldOpenForumTopicSelector');
        expect(selectionSource).toContain('!!options.useTopics');
        expect(selectionSource).toContain('options.isForum');
        expect(pickerSource).toContain('selector.replaceSelection(selectedParentKeys)');
        expect(pickerSource).toContain('transition?.(fs.container)');
    });
});
