import {getStoryPrivacyRules} from '@components/stories/storyPrivacy';
import RtmpStartStreamPopup from '@components/rtmp/RtmpStartStreamPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {toastNew} from '@components/toast';
import appImManager from '@lib/appImManager';
import '@components/rtmp/adminPopup.css';
import backend from '@backend';

export function showRtmpStartStreamPopup(options = {}) {
  const active = Boolean(options.active);
  let data = {url: '', streamKey: '', loading: true};
  let popup;

  function bodyProps() {
    return {
      story: !!options.story,
      personal: options.peerId === backend.session.peekMyId(),
      ...data,
      active,
      onRevoke: revoke,
      onAction: handleAction
    };
  }

  async function fetchData(revoke = false) {
    data = {...data, loading: true};
    popup.setBodyProps(bodyProps());
    try {
      const result = await backend.calls.getLivestreamCredentials({peerId: options.peerId, revoke});
      data = {url: result.url, streamKey: result.key, loading: false};
      popup.setBodyProps(bodyProps());
    } catch(error) {
      toastNew({langPackKey: 'Error.AnError'});
      popup.forceHide();
    }
  }

  function revoke() {
    void fetchData(true);
  }

  async function handleAction(privacy) {
    if(active) {
      popup.forceHide();
      options.onEndStream();
      return;
    }
    const {peerId} = options;
    data.loading = true;
    popup.setBodyProps(bodyProps());
    try {
      let story;
      if(options.story) {
        story = await backend.stories.startLive({peerId, privacyRules: getStoryPrivacyRules(privacy)});
      } else {
        await backend.calls.createGroup({peerId, rtmp: true});
      }
      popup.forceHide();
      await appImManager.joinLiveStream(peerId, story);
    } catch{
      data.loading = false;
      popup.setBodyProps(bodyProps());
      toastNew({langPackKey: 'Error.AnError'});
    }
  }

  popup = createVuePopup({
    bodyComponent: RtmpStartStreamPopup,
    bodyProps: bodyProps(),
    className: 'rtmp-popup',
    closable: true,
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
