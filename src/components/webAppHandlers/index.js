import {createCustomMethodAndDataHandlers} from './customMethodAndData';
import {createFullscreenHandlers} from './fullscreen';
import {createLocationHandlers} from './location';
import {createPermissionsAndEmojiHandlers} from './permissionsAndEmoji';
import {createPopupAndPaymentHandlers} from './popupAndPayment';
import {createSharingAndFilesHandlers} from './sharingAndFiles';

export function attachWebAppEventBridge(webApp) {
  const customMethodAndData = createCustomMethodAndDataHandlers(webApp);
  const popupAndPayment = createPopupAndPaymentHandlers(webApp);
  const fullscreen = createFullscreenHandlers(webApp);
  const permissionsAndEmoji = createPermissionsAndEmojiHandlers(webApp);
  const location = createLocationHandlers(webApp);
  const sharingAndFiles = createSharingAndFilesHandlers(webApp);

  const listeners = {
    ...customMethodAndData,
    ...popupAndPayment.handlers,
    ...fullscreen.handlers,
    ...permissionsAndEmoji.handlers,
    ...location.handlers,
    ...sharingAndFiles.handlers
  };

  webApp.telegramWebView?.addMultipleEventsListeners(listeners);

  return () => {
    popupAndPayment.cleanup();
    fullscreen.cleanup();
    permissionsAndEmoji.cleanup();
    location.cleanup();
    sharingAndFiles.cleanup();
  };
}
