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
