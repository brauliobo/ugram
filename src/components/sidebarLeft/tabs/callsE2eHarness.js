import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {mountVueRegion} from '@/vue';
import CallsTab from '@components/sidebarLeft/tabs/calls.vue';
import {createCallsController} from '@components/sidebarLeft/tabs/callsController';

const callFixtures = [
  createCallFixture({id: 104, userId: 44, date: 1783440000, duration: 900, out: true, video: true}),
  createCallFixture({id: 103, userId: 43, date: 1783353600, reason: 'phoneCallDiscardReasonMissed'}),
  createCallFixture({id: 102, userId: 42, date: 1783267200, duration: 44, out: true}),
  createCallFixture({id: 101, userId: 41, date: 1783180800, duration: 113})
];
const titles = new Map([
  [41, 'Natasha Lemos Lucena'],
  [42, 'Oliveira Lair Ribeiro'],
  [43, 'Jeane'],
  [44, 'Anderson Carli MMS']
]);

function createCallFixture({id, userId, date, duration, out = false, video = false, reason}) {
  return {
    _: 'messageService',
    id,
    date,
    peer_id: {_: 'peerUser', user_id: userId},
    pFlags: out ? {out: true} : {},
    action: {
      _: 'messageActionPhoneCall',
      call_id: id,
      pFlags: video ? {video: true} : {},
      duration,
      reason: reason ? {_: reason} : undefined
    }
  };
}

function showRecipientPicker() {
  return new Promise((resolve) => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', 'Select a contact');
    const recipient = document.createElement('button');
    recipient.type = 'button';
    recipient.dataset.testid = 'create-call-recipient';
    recipient.textContent = 'Start call with Natasha Lemos Lucena';
    recipient.addEventListener('click', () => {
      dialog.remove();
      resolve(41..toPeerId());
    }, {once: true});
    dialog.append(recipient);
    document.body.append(dialog);
  });
}

function createRowPresenter() {
  return {
    getTitle: (peerId) => titles.get(peerId.toUserId()),
    createAvatarController: ({peerId}) => {
      const title = titles.get(peerId.toUserId());
      const snapshot = {
        color: 'blue',
        forum: false,
        hasPhoto: false,
        icon: undefined,
        imageUrl: undefined,
        initials: title.split(' ').map((part) => part[0]).slice(0, 2).join(''),
        label: title,
        loading: false,
        monoforum: false,
        subscribed: false,
        videoUrl: undefined
      };
      return {
        dispose: () => {},
        getSnapshot: () => snapshot,
        imageFailed: () => {},
        refresh: async() => {},
        subscribe: (listener) => {
          listener(snapshot);
          return () => {};
        },
        update: async() => {},
        videoFailed: () => {}
      };
    }
  };
}

function mountCallsSurface(controller, state = {}) {
  const middleware = getMiddleware();
  const host = document.createElement('div');
  host.className = 'calls-tab-e2e-host';
  const target = document.createElement('div');
  host.append(target);
  document.body.append(host);
  let mount;
  const bridge = {
    header: document.createElement('div'),
    close: () => true,
    setConfirmationGuard: () => {},
    container: document.createElement('div'),
    content: document.createElement('div'),
    title: document.createElement('div'),
    listenerSetter: undefined,
    middleware: middleware.get(),
    managers: {appCallsManager: {getCallHistory: async () => ({messages: [], isEnd: true})}},
    scrollable: {onScrolledBottom: undefined}
  };
  mount = mountVueRegion({
    component: CallsTab,
    target,
    props: {tab: bridge, controller, rowPresenter: createRowPresenter()}
  });
  Object.assign(state, {
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      document.querySelector('[aria-label="Select a contact"]')?.remove();
      host.remove();
    }
  });
  window.__callsTabVueE2E = state;
  return state;
}

export function mountCallsTabE2E() {
  const startedUserIds = [];
  let historyRequests = 0;
  const controller = createCallsController({
    getCallHistory: async() => {
      historyRequests++;
      return {messages: callFixtures, isEnd: true};
    },
    pickContact: showRecipientPicker,
    startCall: (userId) => startedUserIds.push(userId)
  });
  const state = {};
  Object.defineProperties(state, {
    historyRequests: {get: () => historyRequests},
    startedUserIds: {get: () => [...startedUserIds]}
  });
  return mountCallsSurface(controller, state);
}

export function mountCallsStatesE2E() {
  let rejectInitial;
  let historyRequests = 0;
  const controller = createCallsController({
    getCallHistory: async(offsetId) => {
      historyRequests++;
      if(historyRequests === 1)
        return new Promise((resolve, reject) => rejectInitial = reject);
      if(!offsetId)
        return {messages: [callFixtures[0]], isEnd: false, nextOffsetId: callFixtures[0].id};
      return {messages: [], isEnd: true};
    },
    pickContact: showRecipientPicker,
    startCall: () => {}
  });
  const state = {failInitialLoad: () => rejectInitial(new Error('offline'))};
  Object.defineProperty(state, 'historyRequests', {get: () => historyRequests});
  return mountCallsSurface(controller, state);
}

export function mountEmptyCallsE2E() {
  return mountCallsSurface(createCallsController({
    getCallHistory: async() => ({messages: [], isEnd: true}),
    pickContact: showRecipientPicker,
    startCall: () => {}
  }));
}
