var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, onMount } from 'solid-js';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import AccountController from '@lib/accounts/accountController';
import { changeAccount } from '@lib/accounts/changeAccount';
import { getInputPasskeyCredential } from '@appManagers/utils/account/getInputPasskeyResponse';
import { GrowHeightReveal } from '@helpers/solid/animations';
import rootScope from '@lib/rootScope';
import Button from '@components/buttonTsx';
import { toastNew } from '@components/toast';
let _fetchPasskeyOptionPromise;
export default function PasskeyLoginButton(props = {}) {
    if (!IS_WEB_AUTHN_SUPPORTED)
        return null;
    const [visible, setVisible] = createSignal(false);
    const [submitting, setSubmitting] = createSignal(false);
    let passkeyOptionJSON;
    let passkeyInitDcId;
    const fetchPasskeyOption = (overwrite) => {
        if (overwrite) {
            _fetchPasskeyOptionPromise = undefined;
        }
        _fetchPasskeyOptionPromise || (_fetchPasskeyOptionPromise = Promise.all([
            rootScope.managers.apiManager.getBaseDcId(),
            rootScope.managers.appAccountManager.initPasskeyLogin()
        ]));
        return _fetchPasskeyOptionPromise.then(([dcId, passkeyLoginOptions]) => {
            passkeyInitDcId = (dcId || undefined);
            passkeyOptionJSON = passkeyLoginOptions.options.data;
            setVisible(true);
        });
    };
    const onClick = () => __awaiter(this, void 0, void 0, function* () {
        setSubmitting(true);
        try {
            const userIds = yield AccountController.getUserIds();
            const credential = yield navigator.credentials.get({
                publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(JSON.parse(passkeyOptionJSON).publicKey)
            });
            const inputPasskeyCredential = getInputPasskeyCredential(credential);
            const [dcId, userId] = inputPasskeyCredential.response.user_handle
                .split(':').map((n) => parseInt(n));
            const existingIndex = userIds.indexOf(userId);
            if (existingIndex !== -1) {
                changeAccount(existingIndex + 1);
                return;
            }
            yield rootScope.managers.apiManager.setBaseDcId(dcId);
            yield rootScope.managers.appAccountManager.finishPasskeyLogin(inputPasskeyCredential, passkeyInitDcId === dcId ? undefined : passkeyInitDcId);
            import('../pages/bootstrapIm').then((m) => m.bootstrapIm());
        }
        catch (err) {
            if (err.type === 'SESSION_PASSWORD_NEEDED') {
                import('../pages/authFlow').then(({ navigateAuth }) => navigateAuth({ name: 'password' }));
                return;
            }
            else if (err.type === 'PASSKEY_CREDENTIAL_NOT_FOUND') {
                toastNew({ langPackKey: 'Login.Passkey.Error.NotFound' });
            }
            else {
                toastNew({ langPackKey: 'Login.Passkey.Error' });
            }
            yield fetchPasskeyOption(true);
            setSubmitting(false);
        }
    });
    onMount(() => {
        fetchPasskeyOption();
    });
    return (<GrowHeightReveal when={visible()}>
      <Button class="btn-primary btn-secondary btn-primary-transparent primary" disabled={submitting() || props.disabled} onClick={onClick} text="Login.Passkey"/>
    </GrowHeightReveal>);
}
