import {mountVueRegion} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import TopbarCallPlate from '@/vue/call/TopbarCallPlate.vue';

export function mountTopbarCallE2E() {
  const middlewareHelper = getMiddleware();
  const host = document.createElement('div');
  host.className = 'pinned-container pinned-call topbar-call-e2e-host';
  document.body.classList.add('forwards', 'is-calling');
  document.body.append(host);
  let snapshot = {
    avatarPeers: [],
    duration: '',
    kind: 'private',
    live: false,
    muted: true,
    state: 'muted',
    statusArgs: undefined,
    statusKey: 'Call.StatusConnecting',
    title: 'Natasha Lemos Lucena',
    visible: true
  };
  const subscribers = new Set();
  const state = {endCalls: 0, muteCalls: 0, openCalls: 0};
  const controller = {
    end: () => state.endCalls++,
    getSnapshot: () => snapshot,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    },
    toggleMute() {
      state.muteCalls++;
      snapshot = {...snapshot, muted: !snapshot.muted, state: snapshot.muted ? 'unmuted' : 'muted'};
      subscribers.forEach((subscriber) => subscriber(snapshot));
    }
  };
  const mountHandle = mountVueRegion({
    component: TopbarCallPlate,
    props: {
      controller,
      middleware: middlewareHelper.get(),
      onOpen: () => state.openCalls++
    },
    target: host
  });
  window.__topbarCallVueE2E = {
    destroy() {
      mountHandle.unmount();
      middlewareHelper.destroy();
      document.body.classList.remove('forwards', 'is-calling');
      host.remove();
    },
    getState: () => ({...state})
  };
}
