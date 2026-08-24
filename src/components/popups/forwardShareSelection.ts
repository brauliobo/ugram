export function shouldOpenForumTopicSelector(options: {
  useTopics?: boolean,
  isForum: boolean,
  isBotforum: boolean,
  isMonoforum: boolean
}) {
  return !!options.useTopics && (
    options.isForum ||
    options.isBotforum ||
    options.isMonoforum
  );
}

export type ForwardSelectedItem = {
  peerId: PeerId,
  threadId?: number,
  monoforumThreadId?: PeerId,
  key: string
};

export function updateForwardSelection(
  selected: ForwardSelectedItem[],
  item: ForwardSelectedItem,
  adding: boolean
) {
  const next = selected.filter((selectedItem) => {
    if(selectedItem.key === item.key) {
      return false;
    }

    if(!adding && selectedItem.peerId === item.peerId) {
      return false;
    }

    if(adding && item.threadId !== undefined && selectedItem.peerId === item.peerId) {
      return false;
    }

    return true;
  });

  if(adding) {
    next.push(item);
  }

  return next;
}

export function getForwardSelectionPeerIds(selected: ForwardSelectedItem[]) {
  return [...new Set(selected.map(({peerId}) => peerId))];
}

export function getForwardForumParentPeerIds(keys: Array<PeerId | string>) {
  return [...new Set(keys.map((key) => Number(('' + key).split('_')[0]) as PeerId))];
}

export type ForwardFooterMode = 'hidden' | 'copy-link' | 'send';

export function getForwardFooterMode(options: {
  canCopyLink: boolean,
  hasSelection: boolean,
  hasMessage: boolean
}): ForwardFooterMode {
  if(options.canCopyLink && !options.hasSelection && !options.hasMessage) {
    return 'copy-link';
  }

  if(options.hasSelection || options.hasMessage) {
    return 'send';
  }

  return 'hidden';
}
