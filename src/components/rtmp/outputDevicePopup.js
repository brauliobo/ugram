import OutputDevicePopup from '@components/rtmp/OutputDevicePopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import '@components/rtmp/outputDevicePopup.scss';

export default function showOutputDevicePopup(options) {
  let chosenDeviceId = options.currentId || '';
  let staleNotified = false;
  const popup = createVuePopup({
    bodyComponent: OutputDevicePopup,
    bodyProps: {
      currentId: chosenDeviceId,
      kind: options.kind,
      onSelection: (deviceId) => {
        chosenDeviceId = deviceId;
      },
      onStaleCurrentId: () => {
        if(staleNotified) return;
        staleNotified = true;
        options.onStaleCurrentId?.();
      }
    },
    buttons: [{
      callback: () => options.onPick(chosenDeviceId),
      isDefault: true,
      langKey: 'Save',
      testId: 'rtmp-output-save'
    }],
    className: 'rtmp-output-popup',
    closable: true,
    containerAttrs: {'data-device-kind': options.kind},
    managers: options.managers || rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    showAvatar: false,
    testId: 'rtmp-output-popup',
    titleLangKey: options.titleLangKey || 'Rtmp.OutputPopup.Title'
  });
  popup.show();
  return popup;
}
