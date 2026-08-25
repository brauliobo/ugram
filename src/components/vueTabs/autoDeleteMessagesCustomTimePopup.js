import PopupElement from '@components/popups';
import {mountVueRegion, VueRegionMode} from '@/vue';
import AutoDeleteMessagesCustomTimePopupContent from '@components/vueTabs/AutoDeleteMessagesCustomTimePopup.vue';
class AutoDeleteMessagesCustomTimePopup extends PopupElement {
    constructor({ descriptionLangKey, period, onFinish }) {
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
        this.mountHandle = mountVueRegion({
            component: AutoDeleteMessagesCustomTimePopupContent,
            target: host,
            mode: VueRegionMode.VAPOR_WITH_VDOM,
            props: {
                initialPeriod: period || 0,
                descriptionLangKey,
                onChange: (newPeriod) => {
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
export function showAutoDeleteMessagesCustomTimePopup(options) {
    return PopupElement.createPopup(AutoDeleteMessagesCustomTimePopup, options).show();
}
export default AutoDeleteMessagesCustomTimePopup;
