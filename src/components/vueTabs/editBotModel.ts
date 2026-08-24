import type {Chat, User, BotsBotInfo} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import type {SliderSuperTab} from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {UiManagers} from '@/vue/adapters/managers';

export type EditBotManagers = {
  appUsersManager: Pick<UiManagers['appUsersManager'], 'getUser' | 'updateUsername'>,
  appProfileManager: Pick<UiManagers['appProfileManager'], 'getBotInfo' | 'setBotInfo' | 'uploadProfilePhoto'>,
  appCommunitiesManager: Pick<UiManagers['appCommunitiesManager'], 'getJoinedCommunities'>
};

export type EditBotPayload = {
  peerId: PeerId,
  bioMaxLength: MaybePromise<number>
};

export type EditBotTabBridge = VueTabBridge & Pick<SliderSuperTab,
  'container' | 'content' | 'header' | 'listenerSetter' | 'slider' | 'managers' | 'middlewareHelper'
>;

export type EditBotAvatarEditor = {
  container: HTMLElement,
  clear: () => void,
  getUpload: () => AvatarEditPayload | undefined
};

export type EditBotLegacyWidgets = {
  avatarEditor?: EditBotAvatarEditor,
  mountUsernamesSection?: boolean,
  mountCommunity?: boolean
};

export type EditBotData = {
  botId: BotId,
  peerId: PeerId,
  bioMaxLength: number,
  user: User.user,
  botInfo: BotsBotInfo.botsBotInfo,
  joinedCommunities: Array<Chat.community | Chat.communityForbidden>
};

export type EditBotDraft = {
  firstName: string,
  about: string
};

export type EditBotSaveOptions = {
  draft: EditBotDraft,
  username: string,
  usernameChanged: boolean,
  uploadAvatar?: AvatarEditPayload
};

export type EditBotController = {
  isSaving: () => boolean,
  save: (options: EditBotSaveOptions) => Promise<boolean>,
  dispose: () => void
};

export async function loadEditBotData(
  payload: EditBotPayload,
  managers: EditBotManagers
): Promise<EditBotData> {
  const botId = payload.peerId.toUserId();
  const [bioMaxLength, user, botInfo, joinedCommunities] = await Promise.all([
    Promise.resolve(payload.bioMaxLength),
    managers.appUsersManager.getUser(botId),
    managers.appProfileManager.getBotInfo(botId),
    managers.appCommunitiesManager.getJoinedCommunities().catch((): [] => [])
  ]);

  return {
    botId,
    peerId: payload.peerId,
    bioMaxLength,
    user: user as User.user,
    botInfo,
    joinedCommunities
  };
}

export function isEditBotProfileChanged(
  draft: EditBotDraft,
  data: Pick<EditBotData, 'user' | 'botInfo'>
) {
  return draft.firstName !== data.user.first_name ||
    draft.about !== (data.botInfo.about || '');
}

export function isEditBotDirty(
  draft: EditBotDraft,
  data: Pick<EditBotData, 'user' | 'botInfo'>,
  usernameChanged: boolean,
  hasAvatarPreview: boolean
) {
  return isEditBotProfileChanged(draft, data) || usernameChanged || hasAvatarPreview;
}

export function createEditBotController(options: {
  data: EditBotData,
  managers: EditBotManagers,
  close: () => unknown,
  onError?: (error: unknown) => void
}): EditBotController {
  let saving = false;
  let disposed = false;

  return {
    isSaving: () => saving,

    async save(saveOptions) {
      if(disposed || saving || !isEditBotDirty(
        saveOptions.draft,
        options.data,
        saveOptions.usernameChanged,
        !!saveOptions.uploadAvatar
      )) {
        return false;
      }

      saving = true;
      const promises: Promise<unknown>[] = [
        options.managers.appProfileManager.setBotInfo(
          options.data.botId,
          saveOptions.draft.firstName,
          saveOptions.draft.about
        )
      ];

      if(saveOptions.uploadAvatar) {
        const {file: fileFn, video: videoFn, videoStartTs} = saveOptions.uploadAvatar;
        promises.push(Promise.all([fileFn(), videoFn?.()]).then(([file, video]) => {
          return options.managers.appProfileManager.uploadProfilePhoto({
            file,
            video,
            videoStartTs,
            botId: options.data.botId
          });
        }));
      }

      if(saveOptions.usernameChanged) {
        promises.push(options.managers.appUsersManager.updateUsername(saveOptions.username));
      }

      try {
        await Promise.all(promises);
        if(!disposed) options.close();
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        saving = false;
      }
    },

    dispose() {
      disposed = true;
    }
  };
}
