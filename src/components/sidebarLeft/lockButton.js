import { mountVue } from '@/vue';
import LockButton from '@/vue/sidebar/LockButton.vue';
export default function createLockButton(options = {}) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'btn-icon sidebar-lock-button';
    const mount = mountVue({
        component: LockButton,
        target: element,
        props: {
            button: element,
            initialEnabled: options.initialEnabled,
            onVisibilityChange: options.onVisibilityChange
        }
    });
    return {
        element,
        dispose: () => mount.unmount()
    };
}
