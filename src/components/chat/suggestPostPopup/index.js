import {mountVueRegion, VueRegionMode} from '@/vue';
import SuggestPostPopupContent from '@components/chat/suggestPostPopup/SuggestPostPopupContent.vue';
import {SuggestPostController} from '@components/chat/suggestPostPopup/model';
import PopupElement from '@components/popups';
import showDatePickerPopup from '@components/popups/datePicker';
import PopupStars from '@components/popups/stars';
import {formatFullSentTime} from '@helpers/date';
import {appStateSource, getAppState} from '@stores/appState';
import useStars from '@stores/stars';

export default class SuggestPostPopup extends PopupElement {
  constructor({suggestChange, onFinish, ...options}) {
    super('suggested-post-popup', {
      overlayClosable: true,
      closable: true,
      body: true,
      title: suggestChange ? 'SuggestedPosts.SuggestAChange' : 'SuggestedPosts.SuggestAPost'
    });
    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'suggest-post-popup';
    const controller = new SuggestPostController({
      ...options,
      getAppConfig: () => getAppState().appConfig || {},
      formatTimestamp: (timestamp) => formatFullSentTime(timestamp).textContent,
      subscribeAppConfig: (listener) => appStateSource.subscribe((state, change) => {
        if(change.keys.includes('appConfig')) listener(state.appConfig);
      }),
      showDatePicker: showDatePickerPopup,
      onFinish: (payload) => {
        onFinish(payload);
        this.hide();
      }
    });
    this.body.append(host);
    this.mountHandle = mountVueRegion({
      component: SuggestPostPopupContent,
      target: host,
      props: {controller},
      mode: VueRegionMode.PURE_VAPOR
    });
    this.addEventListener('closeAfterTimeout', () => {
      this.mountHandle.unmount();
      controller.destroy();
      host.remove();
    });
  }
}

export function showSuggestPostPopup({
  canManageDirectMessages,
  spendPurposePeerId,
  onFinish,
  ...options
}) {
  new SuggestPostPopup({
    ...options,
    onFinish: (payload) => {
      const balance = +useStars()() || 0;
      if(!canManageDirectMessages && payload.stars && payload.stars > balance) {
        PopupElement.createPopup(PopupStars, {spendPurposePeerId});
        return;
      }
      onFinish(payload);
    }
  }).show();
}
