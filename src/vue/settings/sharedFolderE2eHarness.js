import '@helpers/peerIdPolyfill';
import ListenerSetterClass from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import apiManagerProxy from '@lib/apiManagerProxy';
import {reconcilePeer} from '@stores/peers';
import {mountVue} from '@/vue';
import SharedFolderTab from '@components/vueTabs/SharedFolderTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';
import {createSharedFolderTabProps} from '@components/vueTabs/sharedFolderModel';
import backend, {BACKEND_EVENTS} from '@backend';

function group(id, title, options = {}) {
  return {
    _: 'channel',
    id,
    access_hash: id,
    title,
    photo: {_: 'chatPhotoEmpty'},
    date: 1,
    participants_count: options.participantsCount,
    pFlags: {megagroup: !options.broadcast, broadcast: options.broadcast},
    usernames: options.eligible ? [{_: 'username', username: `group${id}`, pFlags: {active: true}}] : [],
    admin_rights: options.eligible ? {_: 'chatAdminRights', pFlags: {invite_links: true}} : undefined
  };
}

function user(id, title, bot = false) {
  return {
    _: 'user',
    id,
    access_hash: id,
    first_name: title,
    photo: {_: 'userProfilePhotoEmpty'},
    pFlags: {bot}
  };
}

function createFilter(title = 'E2E shared folder', includePeerIds = [-202, -303, -404, -505, 606, 707]) {
  return {
    _: 'dialogFilterChatlist',
    id: 7,
    title: {_: 'textWithEntities', text: title, entities: []},
    include_peers: [],
    exclude_peers: [],
    pinned_peers: [],
    pFlags: {},
    includePeerIds,
    excludePeerIds: [-808]
  };
}

function createInvite(peerIds = [-202]) {
  return {
    _: 'exportedChatlistInvite',
    title: 'E2E shared folder',
    url: 'https://t.me/+e2e',
    peers: peerIds.map((peerId) => ({_: 'peerChannel', channel_id: Math.abs(peerId)}))
  };
}

function installPeer(peerId, peer, previousPeers) {
  previousPeers.set(peerId, apiManagerProxy.mirrors.peers[peerId]);
  apiManagerProxy.mirrors.peers[peerId] = peer;
  reconcilePeer(peerId, peer);
}

export function mountSharedFolderE2E(options = {}) {
  const peers = new Map([
    [-202, group(202, 'Eligible Group', {eligible: true, participantsCount: 12})],
    [-303, group(303, 'Read-only Group')],
    [-404, group(404, 'Added Group', {eligible: true, participantsCount: 34})],
    [-505, group(505, 'Read-only Channel', {broadcast: true})],
    [606, user(606, 'Private Person')],
    [707, user(707, 'Helper Bot', true)],
    [-808, group(808, 'Excluded Group', {eligible: true})],
    [-909, group(909, 'Updated Group', {eligible: true, participantsCount: 56})]
  ]);
  const previousPeers = new Map();
  peers.forEach((peer, peerId) => installPeer(peerId, peer, previousPeers));

  const filter = createFilter();
  const invite = options.noInvite ? undefined : createInvite();
  const host = document.createElement('div');
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  const listenerSetter = new ListenerSetterClass();
  const middlewareHelper = getMiddleware();
  host.className = 'shared-folder-e2e-host';
  host.append(header, target, content, title);
  document.body.append(host);

  let mount;
  const state = {
    closed: 0,
    copied: [],
    deleted: 0,
    deleteEvents: 0,
    destroyed: false,
    edited: 0,
    failNextDelete: false,
    failNextLoad: !!options.failInitialLoad,
    failNextSave: false,
    guard: undefined,
    loadCalls: 0,
    notifications: [],
    reportedErrors: [],
    saveCalls: 0,
    saved: undefined,
    confirmCalls: 0,
    confirmResult: true,
    updateFilter() {
      backend.events.emitLocal(BACKEND_EVENTS.FILTER_UPDATE, createFilter('Updated folder', [-202, -909]));
    },
    async confirmClose() {
      return state.guard?.();
    },
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      previousPeers.forEach((peer, peerId) => {
        if(peer === undefined) delete apiManagerProxy.mirrors.peers[peerId];
        else apiManagerProxy.mirrors.peers[peerId] = peer;
        reconcilePeer(peerId, peer);
      });
      host.remove();
      state.destroyed = true;
      delete window.__sharedFolderVueE2E;
    }
  };

  const restoreBackend = patchE2eBackend({
    peers: {
      async getPeer(peerId) {
        state.loadCalls++;
        if(state.failNextLoad) {
          state.failNextLoad = false;
          throw new Error('deterministic load failure');
        }
        return peers.get(peerId);
      }
    },
    profile: {
      async getCachedFullChat(chatId) {
        return {_: 'channelFull', id: chatId, participants_count: peers.get(-chatId)?.participants_count, pFlags: {}};
      }
    },
    dialogs: {
      async editExportedInvite(_id, _url, peerIds) {
        state.saveCalls++;
        if(state.failNextSave) {
          state.failNextSave = false;
          throw new Error('deterministic save failure');
        }
        state.saved = peerIds.slice();
        return createInvite(peerIds);
      },
      async deleteExportedInvite() {
        if(state.failNextDelete) {
          state.failNextDelete = false;
          throw new Error('deterministic delete failure');
        }
        state.deleted++;
        return true;
      }
    }
  });
  const actions = {
    copyLink(url) {
      state.copied.push(url);
    },
    notify(langPackKey) {
      state.notifications.push(langPackKey);
    },
    reportError(context, error) {
      state.reportedErrors.push({context, message: error.message});
    },
    async confirmUnsaved() {
      state.confirmCalls++;
      return state.confirmResult;
    }
  };
  const tab = {
    header,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: (guard) => {
      state.guard = guard;
    },
    container: host,
    content,
    title,
    listenerSetter,
    middleware: middlewareHelper.get()
  };

  mount = mountVue({
    component: SharedFolderTab,
    target,
    props: createSharedFolderTabProps({
      tab,
      payload: {filter, chatlistInvite: invite},
      actions,
      loadAnimation: async() => undefined,
      onDelete: () => state.deleteEvents++,
      onEdit: () => state.edited++
    })
  });
  window.__sharedFolderVueE2E = state;
  return state;
}
