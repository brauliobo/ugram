import {logger, LogTypes} from '@lib/logger';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import rootScope from '@lib/rootScope';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import backend from '@backend';
import {FolderKind} from '@backend/model';

export const log = logger('AddToFolderDropdownMenu', LogTypes.Debug);

export async function fetchDialogFilters() {
  const filters = await backend.dialogs.getDialogFilters();
  return filters
    .filter((filter) => filter.id !== FOLDER_ID_ARCHIVE && filter.id !== FOLDER_ID_ALL)
    .sort((a, b) => {
      if(!a.id || !b.id) {
        return 0;
      }
      return a?.localId - b?.localId;
    });
}

const p = (id) => Math.abs(id);

export async function addToFilter(filter, peerId) {
  log.debug('addToFilter before', filter);
  filter = Object.assign({}, filter);
  if(backend.model.dialog.folderKind(filter) === FolderKind.REGULAR) {
    filter.excludePeerIds = filter.excludePeerIds?.filter((excludedPeerId) => p(excludedPeerId) !== p(peerId));
    filter.exclude_peers = filter.exclude_peers?.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId));
  }
  const hasPinned = filter.pinnedPeerIds.find((pinnedPeerId) => p(pinnedPeerId) === p(peerId));
  if(!hasPinned) {
    filter.includePeerIds = [...(filter.includePeerIds || []).filter((includedPeerId) => p(includedPeerId) !== p(peerId)), peerId];
    filter.include_peers = [...(filter.include_peers || []).filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId)), await backend.peers.resolvePeerRef(peerId)];
  }
  log.debug('addToFilter after', filter);
  await backend.dialogs.updateDialogFilter(filter);
}

export async function removeFromFilter(filter, peerId) {
  log.debug('removeFromFilter before', filter);
  filter = Object.assign({}, filter);
  filter.includePeerIds = filter.includePeerIds?.filter((includedPeerId) => p(peerId) !== p(includedPeerId));
  filter.include_peers = filter.include_peers?.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId));
  filter.pinnedPeerIds = filter.pinnedPeerIds?.filter((pinnedPeerId) => p(peerId) !== p(pinnedPeerId));
  filter.pinned_peers = filter.pinned_peers?.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId));
  if(backend.model.dialog.folderKind(filter) === FolderKind.REGULAR) {
    filter.excludePeerIds = [...(filter.excludePeerIds || []).filter((excludedPeerId) => p(excludedPeerId) !== p(peerId)), peerId];
    filter.exclude_peers = [...(filter.exclude_peers || []).filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId)), await backend.peers.resolvePeerRef(peerId)];
  }
  log.debug('removeFromFilter after', filter);
  await backend.dialogs.updateDialogFilter(filter);
}

export function wrapFolderTitleInSpan(title, middleware) {
  const span = document.createElement('span');
  const fragment = wrapFolderTitle(title, middleware, true);
  span.append(fragment);
  const renderer = span.querySelector('custom-emoji-renderer-element');
  renderer?.setTextColor('primary-text-color');
  const treeWalker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
  const nodes = [];
  const charSpansGroups = [];
  while(treeWalker.nextNode()) {
    nodes.push(treeWalker.currentNode);
  }
  for(const node of nodes) {
    const fragment = document.createDocumentFragment();
    const charSpans = node.nodeValue.split('').map((char) => {
      const charSpan = document.createElement('span');
      charSpan.innerText = char;
      return charSpan;
    });
    charSpansGroups.push(charSpans);
    fragment.append(...charSpans);
    node.parentNode.replaceChild(fragment, node);
  }
  return {
    span,
    charSpansGroups
  };
}
