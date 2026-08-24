import PopupElement from '@components/popups';
import {mountVue, type VueMountHandle} from '@/vue';
import CallSettingsPopup from '@/vue/call/CallSettingsPopup.vue';
import type {CallSettingsPopupOptions} from '@components/call/callSettingsController';

import '@components/call/settingsPopup.scss';

export type {CallSettingsPopupOptions} from '@components/call/callSettingsController';

class CallSettingsPopupBoundary extends PopupElement {
  private mountHandle: VueMountHandle;

  constructor(options: CallSettingsPopupOptions) {
    super('call-settings-popup', {
      closable: true,
      body: true,
      scrollable: true,
      title: 'CallSettings.Title'
    });

    this.body.classList.add('call-settings-popup-body');
    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'call-settings-popup';
    this.scrollable.container.append(host);

    this.mountHandle = mountVue({
      component: CallSettingsPopup,
      target: host,
      props: {
        options,
        onClose: () => this.hide()
      }
    });

    this.addEventListener('closeAfterTimeout', () => {
      this.mountHandle.unmount();
      host.remove();
    });
  }
}

export default function showCallSettingsPopup(options: CallSettingsPopupOptions) {
  PopupElement.createPopup(CallSettingsPopupBoundary, options).show();
}
