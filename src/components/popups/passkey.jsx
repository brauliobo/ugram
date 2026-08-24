var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import { getInputPasskeyCredential } from '@appManagers/utils/account/getInputPasskeyResponse';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import { toastNew } from '@components/toast';
import showFeatureDetailsPopup from '@components/popups/featureDetails';
export function createPasskey() {
    return __awaiter(this, void 0, void 0, function* () {
        const registrationOptions = yield rootScope.managers.appAccountManager.initPasskeyRegistration();
        const publicKeyCredentialCreationOptions = PublicKeyCredential.parseCreationOptionsFromJSON(JSON.parse(registrationOptions.options.data).publicKey);
        // if(IS_BETA) {
        //   console.log(publicKeyCredentialCreationOptions);
        //   publicKeyCredentialCreationOptions.rp = {
        //     id: 'localhost',
        //     name: 'Telegram Messenger'
        //   };
        // }
        try {
            const credential = yield navigator.credentials.create({ publicKey: publicKeyCredentialCreationOptions });
            const passkey = yield rootScope.managers.appAccountManager.registerPasskey(getInputPasskeyCredential(credential));
            toastNew({ langPackKey: 'Passkey.Created' });
            return passkey;
        }
        catch (err) {
            console.error('passkey error', err);
            toastNew({ langPackKey: 'Passkey.CreationError' });
            throw err;
        }
    });
}
export default function showPasskeyPopup(onCreation) {
    showFeatureDetailsPopup({
        rows: [
            { icon: 'key', title: i18n('Passkey.Row1.Title'), subtitle: i18n('Passkey.Row1.Subtitle') },
            { icon: 'faceid', title: i18n('Passkey.Row2.Title'), subtitle: i18n('Passkey.Row2.Subtitle') },
            { icon: 'lock', title: i18n('Passkey.Row3.Title'), subtitle: i18n('Passkey.Row3.Subtitle') }
        ],
        sticker: {
            name: 'key',
            size: 120
        },
        title: i18n('Passkey.Title'),
        subtitle: i18n('Passkey.Subtitle'),
        buttons: IS_WEB_AUTHN_SUPPORTED ? [{
                text: i18n('Passkey.Create'),
                onClick: (close) => __awaiter(this, void 0, void 0, function* () {
                    try {
                        const passkey = yield createPasskey();
                        close();
                        onCreation === null || onCreation === void 0 ? void 0 : onCreation(passkey);
                    }
                    catch (err) {
                        return false;
                    }
                })
            }, {
                text: i18n('Passkey.Skip'),
                onClick: () => { },
                isCancel: true,
                isSecondary: true
            }] : [{
                text: i18n('Passkey.Unsupported'),
                isCancel: true
            }]
    });
}
