import type {LangPackKey} from '@lib/langPack';
import PopupElement from '@components/popups';
import {mountVue, type VueMountHandle} from '@/vue';
import AutoDeleteMessagesCustomTimePopupContent from '@components/vueTabs/AutoDeleteMessagesCustomTimePopup.vue';

export type AutoDeleteMessagesCustomTimePopupOptions = {
  descriptionLangKey: LangPackKey,
  period: number,
  HotReloadGuard?: unknown,
  onFinish: (period: number) => void
};

class AutoDeleteMessagesCustomTimePopup extends PopupElement {
  private period: number;
  private mountHandle: VueMountHandle;

  constructor({descriptionLangKey, period, onFinish}: AutoDeleteMessagesCustomTimePopupOptions) {
    super('auto-delete-messages-custom-time-popup', {
      overlayClosable: true,
      closable: true,
      body: true,
      title: 'AutoDeleteMessages',
      buttons: [
        {
          langKey: 'Save',
          callback: () => {
            onFinish(this.period);
          }
        },
        {
          langKey: 'Cancel',
          isCancel: true
        }
      ],
      old: true
    });

    this.period = period;

    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'auto-delete-messages-custom-time-popup';
    this.body.append(host);
    this.mountHandle = mountVue({
      component: AutoDeleteMessagesCustomTimePopupContent,
      target: host,
      props: {
        initialPeriod: period || 0,
        descriptionLangKey,
        onChange: (newPeriod: number) => {
          this.period = newPeriod;
        }
      }
    });

    this.addEventListener('closeAfterTimeout', () => {
      this.mountHandle.unmount();
      host.remove();
    });
  }
}

export function showAutoDeleteMessagesCustomTimePopup(options: AutoDeleteMessagesCustomTimePopupOptions) {
  return PopupElement.createPopup(AutoDeleteMessagesCustomTimePopup, options).show();
}

export default AutoDeleteMessagesCustomTimePopup;
