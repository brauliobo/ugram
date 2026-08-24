import type {Chat} from '@layer';

export type DirectMessagesDraft = {
  enabled: boolean,
  stars: number
};

export function createDirectMessagesDraft(linkedChat?: Chat): DirectMessagesDraft {
  return {
    enabled: !!linkedChat,
    stars: linkedChat?._ === 'channel' ? +linkedChat.send_paid_messages_stars || 0 : 0
  };
}

export function directMessagesDraftHasChanges(
  initial: DirectMessagesDraft,
  draft: DirectMessagesDraft
) {
  return initial.enabled !== draft.enabled || (draft.enabled && initial.stars !== draft.stars);
}

export function getDirectMessagesSaveValues(draft: DirectMessagesDraft) {
  return {
    stars: draft.enabled ? draft.stars : 0,
    enabled: draft.enabled
  };
}
