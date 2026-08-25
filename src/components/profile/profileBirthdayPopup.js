import PopupElement from '@components/popups';
import {i18n} from '@lib/langPack';

class ProfileBirthdayPopup extends PopupElement {
  constructor(birthday) {
    super('popup-profile-birthday', {
      body: true,
      buttons: [{langKey: 'OK'}],
      closable: true,
      overlayClosable: true,
      title: 'Birthday'
    });
    const date = document.createElement('p');
    date.className = 'profile-birthday-popup-date';
    date.append(birthday?.label || i18n('Birthday'));
    this.body.append(date);
  }
}

export default function showPeerBirthdayPopup(birthday) {
  return PopupElement.createPopup(ProfileBirthdayPopup, birthday).show();
}
