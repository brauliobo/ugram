import {VueRegionMode} from '@/vue';
import currencyStarIcon from '@components/currencyStarIcon';
import InputField from '@components/inputField';
import MakePaidPopup from '@components/popups/MakePaidPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import rootScope from '@lib/rootScope';
import backend from '@backend';

export function InputStarsField(options) {
  const inputField = new InputField({
    inputMode: 'numeric',
    label: options.label,
    placeholder: options.placeholder,
    plainText: true,
    withLinebreaks: false
  });
  inputField.container.classList.add('popup-make-paid-input');
  const star = currencyStarIcon();
  star.classList.add('popup-make-paid-star');
  inputField.container.append(star);
  const onInput = () => {
    const value = '' + +inputField.value;
    let newValue = value.replace(/[^0-9]/g, '');
    if(+newValue > options.max) newValue = '' + options.max;
    inputField.setValueSilently(newValue);
    options.onValue?.(+newValue);
  };
  inputField.input.addEventListener('input', onInput);
  options.middleware.onDestroy(() => inputField.input.removeEventListener('input', onInput));
  return inputField;
}

export default class PopupMakePaid {
  constructor(onSave, editingFrom) {
    this.onSave = onSave;
    this.editingFrom = editingFrom;
    this.destroyed = false;
    this.popup = createVuePopup({
      className: 'popup-make-paid',
      closable: true,
      layoutComponent: MakePaidPopup,
      layoutProps: {
        editingFrom,
        max: undefined,
        onSave
      },
      managers: undefined,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'make-paid-popup'
    });
    void this.initialize();
  }

  async initialize() {
    const appConfig = await backend.session.getAppConfig();
    if(this.destroyed || this.popup.destroyed) return;
    this.popup.setLayoutProps({
      editingFrom: this.editingFrom,
      max: appConfig?.stars_paid_post_amount_max,
      onSave: this.onSave
    });
    this.popup.show();
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.destroyed = true;
    this.popup.destroy();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }
}
