import PopupElement from '@components/popups';
import {mountVueRegion} from '@/vue';
import CallSettingsPopup from '@/vue/call/CallSettingsPopup.vue';
import '@components/call/settingsPopup.scss';
class CallSettingsPopupBoundary extends PopupElement {
    constructor(options) {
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
        this.mountHandle = mountVueRegion({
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
export default function showCallSettingsPopup(options) {
    PopupElement.createPopup(CallSettingsPopupBoundary, options).show();
}
