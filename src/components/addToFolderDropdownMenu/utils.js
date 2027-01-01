import {logger, LogTypes} from '@lib/logger';
import rootScope from '@lib/rootScope';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import backend from '@backend';
import {FolderKind} from '@backend/model';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@backend/constants';

export const log = logger('AddToFolderDropdownMenu', LogTypes.Debug);

export async function fetchDialogFilters() {
  const filters = await backend.folders.list();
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
  const peers = backend.model.dialog.folderPeers(filter);
  let included = peers.included;
  let excluded = peers.excluded;
  filter = Object.assign({}, filter);
  if(backend.model.dialog.folderKind(filter) === FolderKind.REGULAR) {
    filter.excludePeerIds = filter.excludePeerIds?.filter((excludedPeerId) => p(excludedPeerId) !== p(peerId));
    excluded = peers.excluded.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId));
  }
  const hasPinned = filter.pinnedPeerIds.find((pinnedPeerId) => p(pinnedPeerId) === p(peerId));
  if(!hasPinned) {
    filter.includePeerIds = [...(filter.includePeerIds || []).filter((includedPeerId) => p(includedPeerId) !== p(peerId)), peerId];
    included = [...peers.included.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId)), await backend.peers.resolvePeerRef(peerId)];
  }
  filter = backend.model.dialog.withFolderPeers(filter, {
    pinned: peers.pinned,
    included,
    excluded
  });
  log.debug('addToFilter after', filter);
  await backend.folders.update({folder: filter});
}

export async function removeFromFilter(filter, peerId) {
  log.debug('removeFromFilter before', filter);
  const peers = backend.model.dialog.folderPeers(filter);
  filter = Object.assign({}, filter);
  filter.includePeerIds = filter.includePeerIds?.filter((includedPeerId) => p(peerId) !== p(includedPeerId));
  const included = peers.included.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId));
  filter.pinnedPeerIds = filter.pinnedPeerIds?.filter((pinnedPeerId) => p(peerId) !== p(pinnedPeerId));
  const pinned = peers.pinned.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId));
  let excluded = peers.excluded;
  if(backend.model.dialog.folderKind(filter) === FolderKind.REGULAR) {
    filter.excludePeerIds = [...(filter.excludePeerIds || []).filter((excludedPeerId) => p(excludedPeerId) !== p(peerId)), peerId];
    excluded = [...peers.excluded.filter((inputPeer) => p(backend.model.peer.peerId(inputPeer)) !== p(peerId)), await backend.peers.resolvePeerRef(peerId)];
  }
  filter = backend.model.dialog.withFolderPeers(filter, {
    pinned,
    included,
    excluded
  });
  log.debug('removeFromFilter after', filter);
  await backend.folders.update({folder: filter});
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
