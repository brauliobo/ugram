import { ref } from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatTranslationPlate from '@/vue/chat/ChatTranslationPlate.vue';
import { createTranslationModel } from '@components/chat/translationModel';
import { createChatTranslationAdapter } from '@components/chat/translationAdapter';
export function mountTranslationPlate(model, onVisibilityChange) {
    const hidden = ref(true);
    const setHidden = (nextHidden) => {
        if (hidden.value === nextHidden) {
            return;
        }
        hidden.value = nextHidden;
        onVisibilityChange();
    };
    const host = document.createElement('div');
    const mountHandle = mountVueRegion({
        component: ChatTranslationPlate,
        target: host,
        mode: VueRegionMode.VAPOR_WITH_VDOM,
        props: {
            model,
            hidden,
            onVisibleChange: (visible) => setHidden(!visible)
        }
    });
    const container = host.firstElementChild;
    return {
        container,
        height: 48,
        hidden: () => hidden.value,
        setHidden,
        isVisible: () => !hidden.value,
        destroy() {
            model.dispose();
            if(container.parentNode !== host) {
                host.append(container);
            }
            mountHandle.unmount();
            host.remove();
        },
        setPeerId: (peerId) => model.setPeerId(peerId)
    };
}
export default function createChatTranslationPlate(topbar, chat, managers) {
    const model = createTranslationModel(createChatTranslationAdapter(chat, managers));
    const plate = mountTranslationPlate(model, topbar.setFloating);
    return plate;
}
