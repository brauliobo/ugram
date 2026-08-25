import {VueRegionMode} from '@/vue';
import {wrapEmailPattern} from '@components/vueTabs/emailPattern';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import EmailSetupPopup from './EmailSetupPopup.vue';

let isCurrentlyShowing = false;

export {wrapEmailPattern};

export function showEmailSetupPopup(options = {}) {
  if(isCurrentlyShowing) return;
  isCurrentlyShowing = true;
  let success = false;
  const popup = createVuePopup({
    className: 'popup-email-setup',
    closable: !options.noskip,
    layoutComponent: EmailSetupPopup,
    layoutProps: {
      ...options,
      isInitialSetup: options.isInitialSetup !== false,
      managers: rootScope.managers,
      onPageChange: (page) => popup.update({closable: page || !options.noskip}),
      onSuccess: () => {
        success = true;
        options.onSuccess?.();
      }
    },
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: !options.noskip,
    showAvatar: false,
    testId: 'email-setup-popup'
  });
  popup.addEventListener('closeAfterTimeout', () => {
    isCurrentlyShowing = false;
    if(!success) options.onDismiss?.();
  });
  popup.show();
  return popup;
}
