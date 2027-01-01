import backend from '@backend';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import Passport from '@components/popups/passport/Passport.vue';

export function showPassport(link, onChange) {
  if(!backend.supports('passport')) return;
  const popup = createVuePopup({
    bodyComponent: Passport,
    bodyProps: {link, onChange, close: () => popup.hide(), registerCleanup: (clear) => popup.addEventListener('close', clear)},
    closable: true,
    overlayClosable: false,
    showAvatar: false,
    testId: 'passport',
    titleLangKey: 'TelegramPassport'
  });
  return popup.show();
}
