import {mountVue, type VueMountHandle} from '@/vue';
import AutoDeleteMessagesTab from '@components/vueTabs/AutoDeleteMessagesTab.vue';
import type {
  AutoDeleteMessagesManagers,
  AutoDeleteMessagesTabPayload
} from '@components/vueTabs/autoDeleteMessagesModel';

type AutoDeleteMessagesE2EState = {
  savedPeriods: number[],
  onSavedPeriods: number[],
  closeCalls: number,
  destroyed: boolean,
  getSnapshot: () => {
    optionCount: number,
    selectedValue?: string,
    saveVisible: boolean,
    popupCount: number
  },
  destroy: () => void
};

function createHost(className: string) {
  const host = document.createElement('div');
  host.className = className;
  document.body.append(host);
  return host;
}

export function mountAutoDeleteMessagesE2E() {
  const host = createHost('auto-delete-messages-e2e-host');
  const header = createHost('auto-delete-messages-e2e-header');
  const savedPeriods: number[] = [];
  const onSavedPeriods: number[] = [];
  let closeCalls = 0;
  let destroyed = false;
  const mountHandle: {value?: VueMountHandle} = {};

  const state: AutoDeleteMessagesE2EState = {
    savedPeriods,
    onSavedPeriods,
    closeCalls,
    destroyed,
    getSnapshot: () => ({
      optionCount: host.querySelectorAll('[data-testid="auto-delete-option"]').length,
      selectedValue: host.querySelector<HTMLElement>('[data-testid="auto-delete-option"][aria-checked="true"]')?.dataset.value,
      saveVisible: !!header.querySelector('[data-testid="auto-delete-messages-save"]:not(.hide)'),
      popupCount: document.querySelectorAll('.popup.auto-delete-messages-custom-time-popup').length
    }),
    destroy() {
      if(destroyed) return;
      destroyed = true;
      mountHandle.value?.unmount();
      document.querySelector('.popup.auto-delete-messages-custom-time-popup')?.remove();
      host.remove();
      header.remove();
      delete (window as any).__autoDeleteMessagesVueE2E;
      state.destroyed = true;
    }
  };

  const managers: AutoDeleteMessagesManagers = {
    appPrivacyManager: {
      setDefaultAutoDeletePeriod: async(period) => {
        savedPeriods.push(period);
        return true;
      }
    }
  };

  const tab = {
    header,
    close: () => {
      closeCalls++;
      state.closeCalls = closeCalls;
      return true;
    },
    setConfirmationGuard: () => {}
  };

  const payload: AutoDeleteMessagesTabPayload = {
    period: 0,
    onSaved(period) {
      onSavedPeriods.push(period);
    }
  };

  mountHandle.value = mountVue({
    component: AutoDeleteMessagesTab,
    target: host,
    props: {tab, payload, managers}
  });

  (window as any).__autoDeleteMessagesVueE2E = state;
  return state;
}
