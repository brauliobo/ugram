var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import deferredPromise from '@helpers/cancellablePromise';
import safeAssign from '@helpers/object/safeAssign';
import appImManager from '@lib/appImManager';
import { i18n } from '@lib/langPack';
import useContentSettings from '@stores/contentSettings';
import Button from '@components/buttonTsx';
import styles from '@components/popups/ageVerification.module.scss';
export class AgeVerificationPopup extends PopupElement {
    constructor(options) {
        super(styles.popup, {
            title: 'AgeVerification.Title',
            body: true,
            closable: true,
            overlayClosable: true
        });
        this._switchedToWebApp = false;
        safeAssign(this, options);
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const appConfig = yield this.managers.apiManager.getAppConfig();
            this.appendSolidBody(() => this._construct({ appConfig }));
        });
    }
    _construct({ appConfig }) {
        let textKey;
        if (appConfig.verify_age_country === 'GB') {
            textKey = 'AgeVerification.TextGB';
        }
        else {
            textKey = 'AgeVerification.Text';
        }
        const handleVerify = () => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const bot = yield this.managers.appUsersManager.resolveUserByUsername((_a = appConfig.verify_age_bot_username) !== null && _a !== void 0 ? _a : 'TelegramAge');
            this._switchedToWebApp = true;
            this.destroy();
            appImManager.openWebApp({
                botId: bot.id,
                main: true,
                noConfirmation: true,
                forcePopup: true,
                onClose: () => {
                    this.onVerify(!!useContentSettings().ageVerified());
                }
            });
        });
        return (<>
        <div class={styles.text}>
          {i18n(textKey)}
        </div>
        <Button class={`${styles.button} btn-color-primary btn-primary`} onClick={handleVerify}>
          {i18n('AgeVerification.Action')}
        </Button>
      </>);
    }
    static create() {
        const promise = deferredPromise();
        const popup = PopupElement.createPopup(AgeVerificationPopup, {
            onVerify: (verified) => promise.resolve(verified)
        });
        popup.addEventListener('close', () => {
            if (!popup._switchedToWebApp) {
                promise.resolve(false);
            }
        });
        popup.show();
        return promise;
    }
}
