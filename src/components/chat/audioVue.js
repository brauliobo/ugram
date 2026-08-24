import { mountVue } from '@/vue';
import ChatAudioPlate from '@/vue/chat/ChatAudioPlate.vue';
export function mountChatAudioPlate(model) {
    const host = document.createElement('div');
    const mountHandle = mountVue({
        component: ChatAudioPlate,
        target: host,
        props: { model }
    });
    const container = host.firstElementChild;
    return {
        container,
        destroy() {
            model.dispose();
            mountHandle.unmount();
            host.remove();
        }
    };
}
