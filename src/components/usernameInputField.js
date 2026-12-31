import debounce from '@helpers/schedulers/debounce';
import InputField, { InputState } from '@components/inputField';
import { isUsernameValid } from '@lib/richTextProcessor/validators';
import backend from '@backend';
export class UsernameInputField extends InputField {
    constructor(options, managers) {
        super(options);
        this.managers = managers;
        this.checkUsernameDebounced = debounce(this.checkUsername.bind(this), 150, false, true);
        options.listenerSetter.add(this.input)('input', () => {
            var _a, _b, _c, _d;
            const value = this.getValue();
            this.error = undefined;
            if (value === this.originalValue || !value.length) {
                this.setState(InputState.Neutral);
                (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a);
                return;
            }
            else if (!isUsernameValid(value)) {
                this.setError(this.options.invalidText);
            }
            else {
                this.setState(InputState.Neutral);
            }
            if (this.input.classList.contains('error')) {
                (_d = (_c = this.options).onChange) === null || _d === void 0 ? void 0 : _d.call(_c);
                return;
            }
            this.checkUsernameDebounced(value);
        });
    }
    getValue() {
        let value = this.value;
        if (this.options.head) {
            value = value.slice(this.options.head.length);
            this.setValueSilently(this.options.head + value);
        }
        return value;
    }
    checkUsername(username) {
        if (this.checkUsernamePromise)
            return;
        this.error = undefined;
        let checkPromise;
        if (this.options.peerId) {
            checkPromise = backend.chats.checkUsername(this.options.peerId.toChatId(), username);
        }
        else {
            checkPromise = backend.users.checkUsername(username);
        }
        const promise = this.checkUsernamePromise = checkPromise.then((available) => {
            if (this.getValue() !== username)
                return;
            if (available) {
                this.setState(InputState.Valid, this.options.availableText);
            }
            else {
                this.setError(this.options.takenText);
            }
        }, (err) => {
            if (this.getValue() !== username)
                return;
            this.error = err;
            switch (this.error.type) {
                case 'USERNAME_PURCHASE_AVAILABLE': {
                    this.setError(this.options.takenText);
                    break;
                }
                case 'USERNAME_INVALID':
                default: {
                    this.setError(this.options.invalidText);
                    break;
                }
            }
        }).then(() => {
            var _a, _b;
            if (this.checkUsernamePromise === promise) {
                this.checkUsernamePromise = undefined;
            }
            (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a);
            const value = this.getValue();
            if (value !== username && this.isValidToChange() && isUsernameValid(value)) {
                this.checkUsername(value);
            }
        });
    }
    ;
}
