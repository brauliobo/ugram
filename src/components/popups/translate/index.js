import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import Languages from '@lib/tinyld/languages';
import TranslatePopup from './TranslatePopup.vue';

export function openTranslatePopup(options) {
  const popup = createVuePopup({
    className: 'translate-popup-shell',
    closable: true,
    layoutComponent: TranslatePopup,
    layoutProps: {
      ...options,
      languages: options.languages || Languages.map(([iso2]) => iso2)
    },
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: options.testId || 'translate-popup'
  });
  popup.addEventListener('closeAfterTimeout', () => options.onCloseAfterTimeout?.());
  popup.show();
  return popup;
}
