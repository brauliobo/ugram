var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement, { addCancelButton } from '.';
import deferredPromise from '@helpers/cancellablePromise';
import rootScope from '@lib/rootScope';
import { InputState } from '@components/inputField';
import PasswordInputField from '@components/passwordInputField';
import PopupPeer from '@components/popups/peer';
export function passwordPopup(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e;
        let state = yield rootScope.managers.passwordManager.getState();
        const passwordInputField = new PasswordInputField({
            labelText: (_a = state.hint) !== null && _a !== void 0 ? _a : '',
            onRawInput: () => {
                passwordInputField.setState(InputState.Neutral);
            }
        });
        let resolved = false;
        const deferred = deferredPromise();
        const buttonOptions = {
            langKey: (_c = (_b = options.button) === null || _b === void 0 ? void 0 : _b.langKey) !== null && _c !== void 0 ? _c : 'Confirm',
            langArgs: (_e = (_d = options.button) === null || _d === void 0 ? void 0 : _d.langArgs) !== null && _e !== void 0 ? _e : [],
            callback: () => __awaiter(this, void 0, void 0, function* () {
                buttonOptions.element.disabled = true;
                try {
                    const inputCheckPassword = yield rootScope.managers.passwordManager.getInputCheckPassword(passwordInputField.value, state);
                    const result = yield options.callback(inputCheckPassword);
                    deferred.resolve(result);
                    resolved = true;
                    return true;
                }
                catch (err) {
                    console.error(err);
                    if (err.type === 'PASSWORD_HASH_INVALID') {
                        passwordInputField.setState(InputState.Error, 'PASSWORD_HASH_INVALID');
                    }
                    else if (err.type.startsWith('FLOOD_WAIT_')) {
                        passwordInputField.setState(InputState.Error, 'PasscodeLock.TooManyAttempts');
                    }
                    else {
                        passwordInputField.setState(InputState.Error, 'Error.AnError');
                    }
                    state = yield rootScope.managers.passwordManager.getState();
                    return false;
                }
                finally {
                    buttonOptions.element.disabled = false;
                }
            })
        };
        const popup = PopupElement.createPopup(PopupPeer, 'popup-confirmation', Object.assign(Object.assign({}, options), { inputField: passwordInputField, buttons: addCancelButton([buttonOptions]) }));
        popup.addEventListener('closeAfterTimeout', () => {
            if (!resolved) {
                deferred.reject();
            }
        });
        popup.show();
        return deferred;
    });
}
