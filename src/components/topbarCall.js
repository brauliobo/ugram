import {mountVueRegion} from '@/vue';
import SetTransition from '@components/singleTransition';
import PopupElement from '@components/popups';
import PopupCall from '@components/call';
import PopupGroupCall from '@components/groupCall';
import {AppMediaViewerRtmp} from '@components/mediaViewer/rtmp';
import CallInstance from '@lib/calls/callInstance';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import {RtmpCallInstance} from '@lib/calls/rtmpCallsController';
import rootScope from '@lib/rootScope';
import {getMiddleware} from '@helpers/middleware';
import TopbarCallPlate from '@/vue/call/TopbarCallPlate.vue';
import {createCallTopbarController} from '@components/call/topbarController';

export default function createTopbarCall(managers) {
  const middlewareHelper = getMiddleware();
  const container = document.createElement('div');
  container.className = 'pinned-container pinned-call hide';
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'topbar-call';
  container.append(host);
  const controller = createCallTopbarController({eventSource: rootScope, managers});
  let visible = false;

  const open = () => {
    const instance = controller.getInstance();
    if(instance instanceof RtmpCallInstance) {
      AppMediaViewerRtmp.closeActivePip();
    }
    else if(instance instanceof GroupCallInstance) {
      if(!PopupElement.getPopups(PopupGroupCall).length) PopupElement.createPopup(PopupGroupCall).show();
    }
    else if(instance instanceof CallInstance) {
      const popups = PopupElement.getPopups(PopupCall);
      if(!popups.find((popup) => popup.getCallInstance() === instance)) PopupElement.createPopup(PopupCall, instance).show();
    }
  };

  const handleSnapshot = (snapshot) => {
    for(const state of ['unmuted', 'muted', 'muted-by-admin', 'connecting']) {
      container.classList.toggle(`is-${state}`, snapshot.state === state);
    }
    for(const kind of ['private', 'group', 'rtmp']) {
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
  const unsubscribe = controller.subscribe(handleSnapshot);
  handleSnapshot(controller.getSnapshot());
  const mountHandle = mountVueRegion({
    component: TopbarCallPlate,
    props: {controller, middleware: middlewareHelper.get(), onOpen: open},
    target: host
  });

  return {
    container,
    destroy() {
      unsubscribe();
      controller.dispose();
      mountHandle.unmount();
      middlewareHelper.destroy();
      document.body.classList.remove('is-calling');
      container.remove();
    }
  };
}
