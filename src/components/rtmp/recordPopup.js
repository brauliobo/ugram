import RtmpRecordPopup from '@components/rtmp/RtmpRecordPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {toastNew} from '@components/toast';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import rootScope from '@lib/rootScope';
import '@components/rtmp/recordPopup.css';

export function showRtmpRecordPopup(options = {}) {
  const managers = options.managers || rootScope.managers;
  const popup = createVuePopup({
    bodyComponent: RtmpRecordPopup,
    bodyProps: {
      onSubmit: (params) => {
        popup.forceHide();
        managers.appGroupCallsManager.startRecording(rtmpCallsController.currentCall.inputCall, params).catch(() => {
          toastNew({langPackKey: 'Rtmp.RecordPopup.Failed'});
        });
      }
    },
    className: 'rtmp-record-popup',
    closable: true,
    managers,
    mode: VueRegionMode.PURE_VAPOR,
    showAvatar: false,
    testId: 'rtmp-record-popup',
    titleLangKey: 'Rtmp.RecordPopup.Title'
  });
  popup.show();
  return popup;
}

export default showRtmpRecordPopup;
