import {mountVueRegion} from '@/vue';
import SetTransition from '@components/singleTransition';
import PopupElement from '@components/popups';
import PopupCall from '@components/call';
import CallInstance from '@lib/calls/callInstance';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import {RtmpCallInstance} from '@lib/calls/rtmpCallsController';
import {getMiddleware} from '@helpers/middleware';
import TopbarCallBanner from '@/vue/call/TopbarCallBanner.vue';
import {createCallTopbarController} from '@components/call/topbarController';
import backend from '@backend';

const CALL_STATES = ['unmuted', 'muted', 'muted-by-admin', 'connecting'];
const CALL_KINDS = ['private', 'group', 'rtmp'];

export default function createTopbarCall() {
  const middlewareHelper = getMiddleware();
  const container = document.createElement('div');
  container.className = 'pinned-container pinned-call hide';
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'topbar-call';
  container.append(host);
  const controller = createCallTopbarController({eventSource: backend.events});
  let visible = false;

  const open = async() => {
    if(!controller.getSnapshot().visible) {
      return;
    }
    const instance = controller.getInstance();
    if(instance instanceof RtmpCallInstance) {
      const {AppMediaViewerRtmp} = await import('@components/mediaViewer/rtmp');
      if(controller.getInstance() === instance) AppMediaViewerRtmp.closeActivePip();
    } else if(instance instanceof GroupCallInstance) {
      const {default: PopupGroupCall} = await import('@components/groupCall');
      if(controller.getInstance() !== instance) return;
      if(!PopupElement.getPopups(PopupGroupCall).length) PopupElement.createPopup(PopupGroupCall).show();
    } else if(instance instanceof CallInstance) {
      const popups = PopupElement.getPopups(PopupCall);
      if(!popups.find((popup) => popup.getCallInstance() === instance)) PopupElement.createPopup(PopupCall, instance).show();
    }
  };

  const handleSnapshot = (snapshot) => {
    for(const state of CALL_STATES) {
      container.classList.toggle(`is-${state}`, snapshot.state === state);
    }
    for(const kind of CALL_KINDS) {
      container.classList.toggle(`is-${kind}`, snapshot.kind === kind);
    }
    if(visible === snapshot.visible) return;
    visible = snapshot.visible;
    if(visible) container.classList.remove('hide');
    const closingInstance = controller.getInstance();
    SetTransition({
      className: 'is-calling',
      duration: 250,
      element: document.body,
      forwards: visible,
      onTransitionEnd: visible ? undefined : () => {
        if(controller.getInstance() === closingInstance) container.classList.add('hide');
      }
    });
  };

  const mountHandle = mountVueRegion({
    component: TopbarCallBanner,
    props: {
      controller,
      middleware: middlewareHelper.get(),
      onOpen: open,
      onSnapshot: handleSnapshot
    },
    target: host
  });

  return {
    container,
    destroy() {
      controller.dispose();
      mountHandle.unmount();
      middlewareHelper.destroy();
      document.body.classList.remove('is-calling');
      container.remove();
    }
  };
}
