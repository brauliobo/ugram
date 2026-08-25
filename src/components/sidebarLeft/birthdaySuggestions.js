import {mountVueRegion, VueRegionMode} from '@/vue';
import BirthdaySuggestion from '@components/sidebarLeft/BirthdaySuggestion.vue';
import {createBirthdaySuggestionsController} from '@components/sidebarLeft/birthdaySuggestionsController';
import PopupElement from '@components/popups';
import showBirthdayPopup, {saveMyBirthday} from '@components/popups/birthday';
import showPickUserPopup from '@components/popups/pickUser';
import PopupSendGift from '@components/popups/sendGift';
import {toastNew} from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {i18n} from '@lib/langPack';

const HOST_TAG = 'birthday-suggestion-vapor-host';

function ensureHostElement() {
  if(customElements.get(HOST_TAG)) return;
  customElements.define(HOST_TAG, class BirthdaySuggestionVaporHost extends HTMLElement {
    connectedCallback() {
      this.mountSuggestion?.();
    }

    disconnectedCallback() {
      queueMicrotask(() => {
        if(!this.isConnected) this.unmountSuggestion?.();
      });
    }
  });
}

export default function createBirthdaySuggestions(options = {}) {
  ensureHostElement();
  const mounts = new Set();
  const controller = createBirthdaySuggestionsController({
    ...options,
    actions: {
      openGift: ({peerId, birthday}) => PopupElement.createPopup(PopupSendGift, {peerId, birthday}),
      saveBirthday: saveMyBirthday,
      showBirthdaySetup: showBirthdayPopup,
      showDismissedToast: () => toastNew({langPackKey: 'Suggestion.BirthdayContacts.Dismissed'}),
      showRecipientPicker: showPickUserPopup
    },
    getPeerTitle,
    translate: (key) => i18n(key)
  });

  function mount(kind) {
    const host = document.createElement(HOST_TAG);
    host.className = 'birthday-suggestion-vue-host';
    let handle;
    host.mountSuggestion = () => {
      if(handle) return;
      handle = mountVueRegion({
        component: BirthdaySuggestion,
        mode: VueRegionMode.PURE_VAPOR,
        props: {controller, kind},
        target: host
      });
      mounts.add(handle);
    };
    host.unmountSuggestion = () => {
      if(!handle) return;
      mounts.delete(handle);
      handle.unmount();
      handle = undefined;
    };
    return host;
  }

  function dispose() {
    mounts.forEach((handle) => handle.unmount());
    mounts.clear();
    controller.dispose();
  }

  options.onDestroy?.(dispose);
  return {
    contacts: {
      available: controller.contactAvailable,
      component: () => mount('contacts')
    },
    dispose,
    setup: {
      available: controller.setupAvailable,
      component: () => mount('setup')
    },
    subscribe: controller.subscribe
  };
}
