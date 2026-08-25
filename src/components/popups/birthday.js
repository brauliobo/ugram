import {VueRegionMode} from '@/vue';
import appSidebarLeft from '@components/sidebarLeft';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import {createVuePopup} from './vuePopupLifecycle';
import BirthdayPopup from './BirthdayPopup.vue';

export async function saveMyBirthday(date) {
  try {
    await rootScope.managers.appProfileManager.setMyBirthday(date);
    return true;
  } catch(error) {
    console.error(error);
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}

export async function suggestUserBirthday(userId, date) {
  try {
    await rootScope.managers.appProfileManager.suggestUserBirthday(userId, date);
    return true;
  } catch(error) {
    console.error(error);
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}

export default async function showBirthdayPopup(props) {
  const privacy = props.suggestForPeer ? null : await rootScope.managers.appPrivacyManager.getPrivacy('inputPrivacyKeyBirthday');
  const isContactsOnly = !privacy || (privacy.length === 2 &&
    privacy[0]._ === 'privacyValueAllowContacts' &&
    privacy[1]._ === 'privacyValueDisallowAll');
  const popup = createVuePopup({
    className: 'popup-birthday',
    closable: true,
    layoutComponent: BirthdayPopup,
    layoutProps: {
      ...props,
      isContactsOnly,
      onPrivacy: async() => {
        const {AppPrivacyBirthdayTab} = await import('@components/solidJsTabs/tabs');
        appSidebarLeft.createTab(AppPrivacyBirthdayTab).open();
      }
    },
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'birthday-popup'
  });
  popup.show();
  return popup;
}
