import {ref} from 'vue';
import type Chat from '@components/chat/chat';
import type ChatTopbar from '@components/chat/topbar';
import type {AppManagers} from '@lib/managers';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatTranslationPlate from '@/vue/chat/ChatTranslationPlate.vue';
import {createTranslationModel, type TranslationModel} from '@components/chat/translationModel';
import {createChatTranslationAdapter} from '@components/chat/translationAdapter';
import type {TopbarPlateController} from '@components/chat/topbarPlate';

export type ChatTranslationPlate = TopbarPlateController & {
  setPeerId: (peerId: PeerId) => void
};

export function mountTranslationPlate(
  model: TranslationModel,
  onVisibilityChange: () => void
): ChatTranslationPlate {
  const hidden = ref(true);
  const setHidden = (nextHidden: boolean) => {
    if(hidden.value === nextHidden) {
      return;
    }

    hidden.value = nextHidden;
    onVisibilityChange();
  };
  const host = document.createElement('div');
  const mountHandle: VueMountHandle = mountVue({
    component: ChatTranslationPlate,
    target: host,
    props: {
      model,
      hidden,
      onVisibleChange: (visible: boolean) => setHidden(!visible)
    }
  });
  const container = host.firstElementChild as HTMLElement;

  return {
    container,
    height: 48,
    hidden: () => hidden.value,
    setHidden,
    isVisible: () => !hidden.value,
    destroy() {
      model.dispose();
      mountHandle.unmount();
      host.remove();
    },
    setPeerId: (peerId) => model.setPeerId(peerId)
  };
}

export default function createChatTranslationPlate(
  topbar: ChatTopbar,
  chat: Chat,
  managers: AppManagers
): ChatTranslationPlate {
  const model = createTranslationModel(createChatTranslationAdapter(chat, managers));
  const plate = mountTranslationPlate(model, topbar.setFloating);
  return plate;
}
