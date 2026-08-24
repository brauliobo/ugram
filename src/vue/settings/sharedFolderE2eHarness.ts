import '@helpers/peerIdPolyfill';
import type {Chat, DialogFilter, ExportedChatlistInvite, Peer, User} from '@layer';
import type ListenerSetter from '@helpers/listenerSetter';
import ListenerSetterClass from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import SharedFolderTab from '@components/vueTabs/SharedFolderTab.vue';
import type {
  SharedFolderManagers,
  SharedFolderPayload,
  SharedFolderPrimitives,
  SharedFolderSelector,
  SharedFolderTabBridge
} from '@components/vueTabs/sharedFolderModel';
import {createSharedFolderTabProps} from '@components/vueTabs/sharedFolderModel';

type SharedFolderE2EState = {
  saved?: PeerId[],
  selected?: PeerId[],
  deleted: number,
  closed: number,
  guard?: () => MaybePromise<boolean | void>,
  destroy: () => void
};

function group(id: number, eligible: boolean): Chat.channel {
  return {
    _: 'channel',
    id,
    access_hash: id,
    title: eligible ? 'Eligible Group' : 'Read-only Channel',
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    pFlags: {megagroup: true},
    usernames: eligible ? [{_: 'username', username: 'eligible', pFlags: {active: true}}] : [],
    admin_rights: eligible ? {_:'chatAdminRights', pFlags: {invite_links: true}} : undefined
  } as unknown as Chat.channel;
}

function createFilter(): DialogFilter.dialogFilterChatlist {
  return {
    _: 'dialogFilterChatlist',
    id: 7,
    title: {_: 'textWithEntities', text: 'E2E shared folder', entities: []},
    include_peers: [],
    exclude_peers: [],
    pinned_peers: [],
    pFlags: {},
    includePeerIds: [-202, -303, -404]
  } as unknown as DialogFilter.dialogFilterChatlist;
}

function createInvite(peers: Peer[]): ExportedChatlistInvite {
  return {
    _: 'exportedChatlistInvite',
    title: 'E2E shared folder',
    url: 'https://t.me/+e2e',
    peers
  };
}

function channelPeer(id: number): Peer.peerChannel {
  return {_: 'peerChannel', channel_id: id} as Peer.peerChannel;
}

export function mountSharedFolderE2E() {
  const eligible = group(202, true);
  const added = group(404, true);
  const unshareable = group(303, false);
  const peers = new Map<PeerId, Chat | User>([
    [-202, eligible],
    [-404, added],
    [-303, unshareable]
  ]);
  const filter = createFilter();
  const invite = createInvite([channelPeer(202)]);
  const host = document.createElement('div');
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  const listenerSetter: ListenerSetter = new ListenerSetterClass();
  const middlewareHelper = getMiddleware();
  host.className = 'shared-folder-e2e-host';
  host.append(target, header, content, title);
  document.body.append(host);

  let currentSelector: SharedFolderSelector;
  let mount: VueMountHandle | undefined;
  const state: SharedFolderE2EState = {
    deleted: 0,
    closed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__sharedFolderVueE2E;
    }
  };

  const selectorFactory = (options: Parameters<SharedFolderPrimitives['createSelector']>[0]): SharedFolderSelector => {
    const container = document.createElement('div');
    const list = document.createElement('div');
    const selected = new Set<PeerId | string>();
    container.className = 'selector shared-folder-selector';
    list.className = 'chatlist';
    container.append(list);
    options.appendTo.append(container);
    const selector = {
      list,
      scrollable: {
        attachBorderListeners: () => {},
        prepend: (...nodes: Node[]) => list.prepend(...nodes)
      },
      selected,
      checkbox(checked = false) {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = checked;
        return checkbox;
      },
      addInitial(values: PeerId[]) {
        values.forEach((value) => selected.add(value));
      },
      add({key}: {key: PeerId | string}) {
        selected.add(key);
        state.selected = [...selected] as PeerId[];
        options.onChange();
        return true;
      },
      remove(key: PeerId | string) {
        selected.delete(key);
        state.selected = [...selected] as PeerId[];
        options.onChange();
        return true;
      },
      renderResultsFunc(peerIds: PeerId[]) {
        return options.renderResultsFunc(peerIds);
      },
      destroy() {
        container.remove();
      }
    } as unknown as SharedFolderSelector;
    currentSelector = selector;
    return selector;
  };

  const bridge: SharedFolderPrimitives = {
    createSelector: selectorFactory,
    async renderDialog({peerId, container, selected, checkbox}) {
      const peer = peers.get(peerId)!;
      const row = document.createElement('div');
      row.className = 'row chatlist-chat';
      row.dataset.peerId = String(peerId);
      row.dataset.testid = `shared-peer-${String(peerId)}`;
      row.textContent = 'title' in peer ? peer.title : 'Private chat';
      checkbox.dataset.testid = `shared-peer-checkbox-${String(peerId)}`;
      checkbox.checked = selected;
      checkbox.addEventListener('change', () => {
        if(checkbox.checked) currentSelector.add({key: peerId});
        else currentSelector.remove(peerId);
      });
      row.prepend(checkbox);
      container.append(row);
      return {container: row, subtitle: row};
    },
    createInviteLink({onDelete}) {
      const section = document.createElement('div');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = 'shared-folder-delete-link';
      button.textContent = 'Delete link';
      button.addEventListener('click', () => void onDelete());
      section.append(button);
      return section;
    },
    renderFolderTitle: (title) => document.createTextNode(title.text),
    renderChatMembers: () => document.createTextNode('Members'),
    rejectSelection: (element) => element.classList.add('rejected')
  };

  const managers: SharedFolderManagers = {
    appPeersManager: {
      getPeer: async(peerId) => peers.get(peerId)!
    },
    filtersStorage: {
      editExportedInvite: async(_id, _url, peerIds) => {
        state.saved = peerIds;
        return {...invite, peers: peerIds.map((peerId) => channelPeer(Math.abs(peerId)))};
      },
      deleteExportedInvite: async() => {
        state.deleted++;
        return true;
      }
    }
  };
  const tab: SharedFolderTabBridge = {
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
    middleware: middlewareHelper.get(),
    managers: managers as unknown as SharedFolderTabBridge['managers'],
    scrollable: {container: host} as unknown as SharedFolderTabBridge['scrollable']
  };

  mount = mountVue({
    component: SharedFolderTab,
    target,
    props: createSharedFolderTabProps({
      tab,
      payload: {filter, chatlistInvite: invite},
      managers,
      bridge,
      loadAnimation: async() => undefined,
      onDelete: () => {},
      onEdit: () => {}
    })
  });
  (window as any).__sharedFolderVueE2E = state;
  return state;
}
