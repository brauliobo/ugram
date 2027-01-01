import {BackendErrorKind} from '@backend/model';
import CreateContactPopupContent from '@components/popups/CreateContactPopup.vue';
import {validateCreateContact} from '@components/popups/popupBatch2Model';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {toastNew} from '@components/toast';
import {formatPhoneNumber} from '@helpers/formatPhoneNumber';
import I18n from '@lib/langPack';
import backend from '@backend';

export default function showCreateContactPopup(options = {}) {
  const draft = {firstName: '', lastName: '', phone: ''};
  let focusInvalid;
  let setPhone;
  const popup = createVuePopup({
    animateApp: options.animateApp,
    bodyComponent: CreateContactPopupContent,
    bodyProps: {
      onChange: (patch) => Object.assign(draft, patch),
      registerFocusInvalid: (callback) => focusInvalid = callback,
      registerSetPhone: (callback) => setPhone = callback
    },
    buttons: withCancelButton([{
      id: 'add',
      isDefault: true,
      langKey: 'Add',
      testId: options.testId ? `${options.testId}-add` : 'create-contact-add',
      callback: () => {
        const contact = validateCreateContact(draft);
        if(!contact.valid) {
          focusInvalid?.(contact);
          popup.setError(I18n.format(contact.nameValid ? 'Error.AnError' : 'EditContact.FirstNameRequired', true));
          return false;
        }
        return backend.contacts.import({
          firstName: contact.firstName,
          lastName: contact.lastName,
          phone: contact.phone
        }).then(() => true, (error) => {
          if(backend.model.error.kind(error) === BackendErrorKind.CONTACT_NOT_FOUND) {
            toastNew({langPackKey: 'Contacts.PhoneNumber.NotRegistred'});
            return false;
          }
          throw error;
        });
      }
    }]),
    className: 'popup-create-contact popup-create-contact-native',
    closable: true,
    keepBodyWhileLoading: true,
    mode: VueRegionMode.PURE_VAPOR,
    navigation: options.navigation,
    overlayClosable: false,
    showAvatar: false,
    testId: options.testId || 'create-contact-popup',
    titleLangKey: 'AddContactTitle'
  });
  popup.show();
  void backend.users.getSelf().then((user) => {
    if(popup.destroyed || draft.phone) return;
    const formatted = formatPhoneNumber(user.phone);
    const dialCode = backend.model.auth.countryDialCode(formatted.code);
    if(dialCode) {
      draft.phone = `+${dialCode}`;
      setPhone?.(draft.phone);
    }
  });
}
