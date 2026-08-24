import type {ExportedChatInvite} from '@layer';
import tsNow from '@helpers/tsNow';

export type ChatInvite = ExportedChatInvite.chatInviteExported;

export function isActiveInvite(invite: ChatInvite, now = tsNow(true)) {
  if(invite.pFlags.revoked) {
    return false;
  }

  if(invite.expire_date && invite.expire_date <= now) {
    return false;
  }

  if(invite.usage_limit && invite.usage_limit <= (invite.usage || 0)) {
    return false;
  }

  return true;
}

export function inviteTitle(invite: ChatInvite) {
  return invite.title || invite.link.split('://').pop() || invite.link;
}

