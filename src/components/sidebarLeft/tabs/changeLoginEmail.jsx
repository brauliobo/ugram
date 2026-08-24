import { EnterCodeStep, EnterEmailStep } from '@components/popups/emailSetup';
import { SliderSuperTab } from '@components/slider';
import { render } from 'solid-js/web';
import styles from '@components/sidebarLeft/tabs/changeLoginEmail.module.scss';
import { toastNew } from '@components/toast';
import { AppSettingsTab } from '@components/solidJsTabs';
class ChangeLoginEmailCodeTab extends SliderSuperTab {
    init(args) {
        this.container.classList.add(styles.container);
        this.setTitle('EmailSetup.ChangeEmail');
        this.dispose = render(() => (<EnterCodeStep purpose={{ _: 'emailVerifyPurposeLoginChange' }} footerClass={styles.footer} sentCode={args.sentCode} onExpired={() => {
                this.close();
            }} onSuccess={() => {
                toastNew({ langPackKey: args.isInitialSetup ? 'EmailSetup.SetupToast' : 'EmailSetup.ChangeToast' });
                this.slider.sliceTabsUntilTab(AppSettingsTab, this);
                this.close();
            }}/>), this.content);
    }
    onCloseAfterTimeout() {
        super.onCloseAfterTimeout();
        this.dispose();
    }
}
export default class ChangeLoginEmailTab extends SliderSuperTab {
    init(options) {
        this.container.classList.add(styles.container);
        this.setTitle('EmailSetup.ChangeEmail');
        this.dispose = render(() => (<EnterEmailStep purpose={{ _: 'emailVerifyPurposeLoginChange' }} footerClass={styles.footer} isInitialSetup={options.isInitialSetup} onCodeSent={code => {
                this.slider.createTab(ChangeLoginEmailCodeTab).open({
                    sentCode: code,
                    isInitialSetup: options.isInitialSetup
                });
            }}/>), this.content);
    }
    onCloseAfterTimeout() {
        super.onCloseAfterTimeout();
        this.dispose();
    }
}
