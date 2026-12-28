import MyQrCodePopup from '@components/popups/MyQrCodePopup.vue';
import {createMyQrCodeModel} from '@components/popups/myQrCodeModel';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {copyTextToClipboard, writeClipboardItem} from '@helpers/clipboard';
import themeController from '@helpers/themeController';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {markRaw} from 'vue';

async function copyQrCode(blob, profileUrl) {
  if(blob) {
    try {
      await writeClipboardItem({'image/png': blob});
      toastNew({langPackKey: 'QRCode.Copied'});
      return;
    } catch(error) {
      console.error('QRCode image copy failed', error);
    }
  }
  try {
    await copyTextToClipboard(profileUrl);
    toastNew({langPackKey: 'QRCode.CopiedLink'});
  } catch(error) {
    console.error('QRCode link copy failed', error);
    toastNew({langPackKey: 'Error.AnError'});
  }
}

export function createMyQrCodePopup(options, dependencies = {}) {
  const managers = dependencies.managers || rootScope.managers;
  const theme = dependencies.themeController || themeController;
  const testId = dependencies.testId || 'my-qr-popup';
  const model = createMyQrCodeModel(options, {
    eventSource: dependencies.eventSource,
    managers,
    mode: dependencies.mode || VueRegionMode.PURE_VAPOR,
    myId: dependencies.myId,
    settingsAdapter: dependencies.settingsAdapter,
    themeController: theme
  });
  const popup = createVuePopup({
    animateApp: dependencies.animateApp,
    buttons: [],
    className: 'popup-my-qr-native',
    closable: true,
    layoutComponent: MyQrCodePopup,
    layoutProps: {
      copyQrCode: dependencies.copyQrCode || copyQrCode,
      createWallpaperSource: dependencies.createWallpaperSource,
      avatarComponent: dependencies.avatarComponent ? markRaw(dependencies.avatarComponent) : undefined,
      loadQrConstructor: dependencies.loadQrConstructor || (() => import('qr-code-styling').then((module) => module.default)),
      managers,
      model,
      onRenderError: dependencies.onRenderError,
      paintQrCode: dependencies.paintQrCode,
      testId,
      themePickerComponent: dependencies.themePickerComponent ? markRaw(dependencies.themePickerComponent) : undefined,
      themeController: theme
    },
    managers,
    mode: dependencies.mode || VueRegionMode.PURE_VAPOR,
    navigation: dependencies.navigation,
    overlayClosable: true,
    rtl: dependencies.rtl,
    showAvatar: false,
    testId,
    titleLangKey: 'QRCode.Title'
  });
  popup.show(dependencies.animate !== false);
  return popup;
}

export default async function showMyQrCodePopup(peerId = rootScope.myId, options) {
  const managers = rootScope.managers;
  const peer = peerId === rootScope.myId ?
    await managers.appUsersManager.getSelf() :
    await managers.appPeersManager.getPeer(peerId);
  if(!peer)
    return;
  createMyQrCodePopup({peer, peerId, url: options?.url});
}
