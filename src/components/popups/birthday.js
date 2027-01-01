import {VueRegionMode} from '@/vue';
import appSidebarLeft from '@components/sidebarLeft';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import {createVuePopup} from './vuePopupLifecycle';
import BirthdayPopup from './BirthdayPopup.vue';
import backend from '@backend';
import {PrivacyKeyKind, PrivacyRuleKind} from '@backend/model';

export async function saveMyBirthday(date) {
  try {
    await backend.profile.setBirthday(date);
    return true;
  } catch(error) {
    console.error(error);
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}

export async function suggestUserBirthday(userId, date) {
  try {
    await backend.profile.suggestBirthday(userId, date);
    return true;
  } catch(error) {
    console.error(error);
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}

export default async function showBirthdayPopup(props) {
  const privacy = props.suggestForPeer ? null : await backend.privacy.getRule(PrivacyKeyKind.BIRTHDAY);
  const isContactsOnly = !privacy || (privacy.length === 2 &&
    backend.model.privacy.ruleKind(privacy[0]) === PrivacyRuleKind.ALLOW_CONTACTS &&
    backend.model.privacy.ruleKind(privacy[1]) === PrivacyRuleKind.DISALLOW_ALL);
  const popup = createVuePopup({
    className: 'popup-birthday',
    closable: true,
    layoutComponent: BirthdayPopup,
    layoutProps: {
      ...props,
      isContactsOnly,
      onPrivacy: async() => {
        appSidebarLeft.openPrivacyBirthday();
      }
    },
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'birthday-popup'
  });
  popup.show();
  return popup;
}
