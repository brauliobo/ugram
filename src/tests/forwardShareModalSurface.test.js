import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
const pickerSource = read('src/components/popups/PickUserPopup.vue');
const controllerSource = read('src/components/popups/forwardPickerController.js');
const nativePickerSource = read('src/components/popups/nativeSharePicker.js');
const forwardSource = read('src/components/popups/forward.js');
const footerSource = read('src/components/popups/PickUserForwardFooter.vue');

describe('tdesktop-style share and forward surface', () => {
  it('uses a four-column circular grid without stale selection chips', () => {
    expect(pickerSource).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
    expect(pickerSource).toContain('data-testid="forward-share-recipient-list"');
    expect(pickerSource).toContain('aria-multiselectable="true"');
    expect(pickerSource).toContain('popup-forward-selection');
    expect(pickerSource).not.toContain('selector-search-chips');
    expect(pickerSource).not.toContain('showSelectedChips');
  });

  it('keeps search, topic drill-in, and explicit multi-select in neutral state', () => {
    expect(controllerSource).toContain('createPeerSelectorController');
    expect(controllerSource).toContain('shouldOpenForumTopicSelector');
    expect(controllerSource).toContain('activateTopic');
    expect(controllerSource).toContain('selected');
    expect(controllerSource).not.toMatch(/solid-js|\.jsx|createSignal|createRoot/);
    expect(nativePickerSource).toContain('VueRegionMode.PURE_VAPOR');
    expect(nativePickerSource).toContain('multiSelect !== false');
    expect(nativePickerSource).toContain('if(!selected.length) return false');
  });

  it('routes forwarding through the native share picker and preserves footer semantics', () => {
    expect(forwardSource).toContain('showNativeSharingPickerPopup');
    expect(forwardSource).toContain("titleLangKey: 'ShareTo'");
    expect(forwardSource).toContain("multiSelect: 'enabled'");
    expect(forwardSource).toContain('useTopics: getForwardUseTopics(noTopics)');
    expect(forwardSource).toContain('createForwardFooterController');
    expect(footerSource).toContain("i18n.t('CopyShareLink')");
    expect(footerSource).toContain(":disabled=\"snapshot.mode !== 'send'\"");
  });

  it('keeps recipient and topic controls keyboard-operable and named', () => {
    expect(pickerSource).toContain('@keydown.capture="handleKeydown"');
    expect(pickerSource).toContain('role="option"');
    expect(pickerSource).toContain('input-test-id="forward-share-search"');
    expect(pickerSource).toContain('data-testid="forward-topic-list"');
    expect(pickerSource).toContain('aria-label="t(popupProps.placeholder || \'Search\')"');
  });

  it('keeps the popup graph free of Solid and legacy mount ownership', () => {
    const sources = [
      pickerSource,
      controllerSource,
      nativePickerSource,
      read('src/components/popups/vuePopupLifecycle.js'),
      read('src/components/popups/NativePopup.vue')
    ].join('\n');
    expect(sources).not.toMatch(/solid-js|solid-js\/web|\bmountVue\s*\(|createApp|renderComponent/);
  });
});
