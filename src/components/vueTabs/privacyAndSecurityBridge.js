import { AppPasskeysTab } from '@components/solidJsTabs/tabs';
export function createPrivacyAndSecurityLegacyBridge(options) {
    const slider = options.tab.slider;
    return {
        openPasskeys(controller) {
            void slider.createTab(AppPasskeysTab).open(controller);
        }
    };
}
