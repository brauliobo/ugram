import RtmpStartStreamPopup from '@components/rtmp/RtmpStartStreamPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {toastNew} from '@components/toast';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import '@components/rtmp/adminPopup.css';

export function showRtmpStartStreamPopup(options = {}) {
  const managers = options.managers || rootScope.managers;
  const active = Boolean(options.active);
  let data = {url: '', streamKey: '', loading: true};
  let popup;

  function updateBody() {
    popup?.setBodyProps({
      ...data,
      active,
      onRevoke: revoke,
      onAction: handleAction
    });
  }

  async function fetchData(revoke = false) {
    data = {...data, loading: true};
    updateBody();
    try {
      const result = await managers.appGroupCallsManager.fetchRtmpUrl(options.peerId, revoke);
      data = {url: result.url, streamKey: result.key, loading: false};
      updateBody();
    } catch(error) {
      toastNew({langPackKey: 'Error.AnError'});
      popup.forceHide();
    }
  }

  function revoke() {
    void fetchData(true);
  }

  function handleAction() {
    popup.forceHide();
    if(active) {
      options.onEndStream?.();
      return;
    }
    const chatId = options.peerId.toChatId();
    void managers.appGroupCallsManager.createGroupCall(chatId, undefined, undefined, true).then(() => {
      appImManager.joinLiveStream(options.peerId);
    });
  }

  popup = createVuePopup({
    bodyComponent: RtmpStartStreamPopup,
    bodyProps: {
      ...data,
      active,
      onRevoke: revoke,
      onAction: handleAction
    },
    className: 'rtmp-popup',
    closable: true,
    managers,
    mode: VueRegionMode.PURE_VAPOR,
    showAvatar: false,
    testId: 'rtmp-start-stream-popup',
    titleLangKey: active ? 'Rtmp.StreamPopup.TitleSettings' : 'Rtmp.StreamPopup.Title'
  });
  popup.show();
  void fetchData();
  return popup;
}

export default showRtmpStartStreamPopup;
