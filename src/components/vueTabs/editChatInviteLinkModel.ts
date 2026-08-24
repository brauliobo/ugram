import type {ExportedChatInvite} from '@layer';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {ChatInvite} from '@components/vueTabs/inviteLinkSharedModel';

export type EditChatInviteLinkPayload = {
  chatId: ChatId,
  invite?: ChatInvite
};

export type EditChatInviteLinkManagers = {
  appChatsManager: Pick<UiManagers['appChatsManager'], 'isBroadcast'>,
  appChatInvitesManager: Pick<UiManagers['appChatInvitesManager'], 'editExportedChatInvite' | 'exportChatInvite'>
};

export type EditChatInviteLinkTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  managers: import('@lib/managers').AppManagers
};

export type EditChatInviteLinkConfig = {
  starsSubscriptionAmountMax?: number,
  starsUsdSellRateX1000?: number
};

export type EditChatInviteLinkDraft = {
  title: string,
  expireDate?: number,
  usageLimit?: number,
  requestNeeded: boolean,
  stars?: number
};

export type EditChatInviteLinkController = {
  getDraft: () => EditChatInviteLinkDraft,
  getInitialDraft: () => EditChatInviteLinkDraft,
  isDirty: (draft: EditChatInviteLinkDraft) => boolean,
  save: (draft: EditChatInviteLinkDraft) => Promise<ChatInvite | undefined>,
  dispose: () => void
};

function sameOptionalNumber(first?: number, second?: number) {
  return (first || 0) === (second || 0);
}

export function normalizeEditChatInviteLinkDraft(draft: EditChatInviteLinkDraft): EditChatInviteLinkDraft {
  const title = draft.title.trim();
  const usageLimit = draft.usageLimit && draft.usageLimit > 0 ? Math.min(9999, Math.floor(draft.usageLimit)) : undefined;
  const stars = draft.stars && draft.stars > 0 ? Math.floor(draft.stars) : undefined;
  return {
    title,
    expireDate: draft.expireDate && draft.expireDate > 0 ? Math.floor(draft.expireDate) : undefined,
    usageLimit,
    requestNeeded: !!draft.requestNeeded,
    stars
  };
}

export function getEditChatInviteLinkInitialDraft(invite?: ChatInvite): EditChatInviteLinkDraft {
  return {
    title: invite?.title || '',
    expireDate: invite?.expire_date,
    usageLimit: invite?.usage_limit ? Math.max(1, Number(invite.usage_limit) - Number(invite.usage || 0)) : undefined,
    requestNeeded: !!invite?.pFlags.request_needed,
    stars: invite?.subscription_pricing?.amount === undefined ? undefined : Number(invite.subscription_pricing.amount)
  };
}

export function createEditChatInviteLinkController(options: {
  payload: EditChatInviteLinkPayload,
  managers: EditChatInviteLinkManagers,
  config?: EditChatInviteLinkConfig,
  now?: () => number,
  onFinish?: (invite: ChatInvite) => MaybePromise<void>,
  close?: () => unknown,
  onError?: (error: unknown) => void
}): EditChatInviteLinkController {
  const initialDraft = getEditChatInviteLinkInitialDraft(options.payload.invite);
  let disposed = false;
  let saving = false;

  return {
    getDraft: () => ({...initialDraft}),
    getInitialDraft: () => ({...initialDraft}),
    isDirty(draft) {
      const normalized = normalizeEditChatInviteLinkDraft(draft);
      return normalized.title !== initialDraft.title ||
        !sameOptionalNumber(normalized.expireDate, initialDraft.expireDate) ||
        !sameOptionalNumber(normalized.usageLimit, initialDraft.usageLimit) ||
        normalized.requestNeeded !== initialDraft.requestNeeded ||
        !sameOptionalNumber(normalized.stars, initialDraft.stars);
    },
    async save(draft) {
      if(disposed || saving) return undefined;
      const normalized = normalizeEditChatInviteLinkDraft(draft);
      if(!normalized.title && !options.payload.invite) return undefined;
      saving = true;
      try {
        let exported: ExportedChatInvite;
        if(options.payload.invite) {
          const result = await options.managers.appChatInvitesManager.editExportedChatInvite({
            chatId: options.payload.chatId,
            link: options.payload.invite.link,
            expireDate: normalized.expireDate,
            requestNeeded: normalized.requestNeeded,
            title: normalized.title,
            usageLimit: normalized.usageLimit
          });
          exported = result.invite;
        } else {
          exported = await options.managers.appChatInvitesManager.exportChatInvite({
            chatId: options.payload.chatId,
            expireDate: normalized.expireDate,
            requestNeeded: normalized.requestNeeded,
            title: normalized.title,
            usageLimit: normalized.usageLimit,
            stars: normalized.stars
          });
        }

        if(disposed || exported?._ !== 'chatInviteExported') return undefined;
        await options.onFinish?.(exported);
        options.close?.();
        return exported;
      } catch(error) {
        options.onError?.(error);
        return undefined;
      } finally {
        saving = false;
      }
    },
    dispose() {
      disposed = true;
    }
  };
}

export function getExpireDateFromHours(hours: number, now = Math.floor(Date.now() / 1000)) {
  return hours > 0 ? now + Math.floor(hours * 3600) : undefined;
}
