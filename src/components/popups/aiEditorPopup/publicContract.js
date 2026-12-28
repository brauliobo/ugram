import AiEditorPopup from '@components/popups/aiEditorPopup/AiEditorPopup.vue';
import {createAiEditorController} from '@components/popups/aiEditorPopup/controller';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import getPeerTranslation from '@hooks/usePeerTranslation';
import rootScope from '@lib/rootScope';
import popupStyles from '@components/popups/aiEditorPopup/aiEditorPopup.module.scss';

let activePopup;

export function openAiEditorPopup(options) {
  activePopup?.hide();
  const peerTranslation = getPeerTranslation(options.peerId);
  const unsubscribeTranslation = peerTranslation.subscribe(() => undefined);
  const popupOptions = {
    ...options,
    language: peerTranslation.language(),
    setLanguage: (language) => peerTranslation.setLanguage(language)
  };
  const model = createAiEditorController(popupOptions);
  const popup = createVuePopup({
    className: `${popupStyles.popup} ai-editor-popup`,
    layoutComponent: AiEditorPopup,
    layoutProps: {
      model,
      myId: rootScope.myId,
      options: popupOptions
    },
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    testId: options.testId || 'ai-editor-popup'
  });
  popup.addEventListener('closeAfterTimeout', unsubscribeTranslation, {once: true});
  popup.addEventListener('closeAfterTimeout', () => {
    if(activePopup === popup) activePopup = undefined;
  }, {once: true});
  activePopup = popup;
  popup.show();
  return popup;
}
