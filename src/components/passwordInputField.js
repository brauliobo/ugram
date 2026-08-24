import cancelEvent from '@helpers/dom/cancelEvent';
import Icon from '@components/icon';
import InputField from '@components/inputField';
export class PasswordInputHelpers {
    constructor(container, input) {
        this.container = container;
        this.input = input;
        this.passwordVisible = false;
        this.onVisibilityClick = (e) => {
            var _a;
            cancelEvent(e);
            this.passwordVisible = !this.passwordVisible;
            this.toggleVisible.replaceChildren(Icon(this.passwordVisible ? 'eye2' : 'eye1'));
            this.input.type = this.passwordVisible ? 'text' : 'password';
            (_a = this.onVisibilityClickAdditional) === null || _a === void 0 ? void 0 : _a.call(this);
        };
        input.type = 'password';
        input.setAttribute('required', '');
        input.name = 'notsearch_password';
        input.autocomplete = 'off';
        // * https://stackoverflow.com/a/35949954/6758968
        const stealthy = document.createElement('input');
        stealthy.classList.add('stealthy');
        stealthy.tabIndex = -1;
        stealthy.type = 'password';
        input.parentElement.prepend(stealthy);
        input.parentElement.insertBefore(stealthy.cloneNode(), input.nextSibling);
        /* if(IS_SAFARI && !IS_MOBILE_SAFARI) {
          input.setAttribute('readonly', '');
          input.addEventListener('focus', () => {
            input.removeAttribute('readonly');
          }, {once: true});
        } */
        const toggleVisible = this.toggleVisible = document.createElement('span');
        toggleVisible.classList.add('toggle-visible');
        toggleVisible.append(Icon('eye1'));
        container.classList.add('input-field-password');
        container.append(toggleVisible);
        toggleVisible.addEventListener('click', this.onVisibilityClick);
        toggleVisible.addEventListener('touchend', this.onVisibilityClick);
    }
}
export default class PasswordInputField extends InputField {
    constructor(options = {}) {
        super(Object.assign({ plainText: true, allowStartingSpace: true }, options));
        this.helpers = new PasswordInputHelpers(this.container, this.input);
    }
}
