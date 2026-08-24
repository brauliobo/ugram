import type {ConnectedBot, InputFile, User, UserFull} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import type {CancellablePromise} from '@helpers/cancellablePromise';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {SliderSuperTab} from '@components/slider';

export type EditProfileTabPayload = {
  bioMaxLength: MaybePromise<number>,
  user: MaybePromise<User.user>,
  userFull: MaybePromise<UserFull.userFull>,
  connectedBot: MaybePromise<ConnectedBot.connectedBot | undefined>,
  focusOn?: string
};

export type EditProfileTabBridge = VueTabBridge & Pick<SliderSuperTab,
  'container' | 'content' | 'header' | 'listenerSetter' | 'middlewareHelper' | 'managers' | 'slider'
>;

export type EditProfileManagers = {
  appUsersManager: Pick<UiManagers['appUsersManager'], 'updateUsername' | 'checkUsername'>,
  appProfileManager: Pick<UiManagers['appProfileManager'],
    'getProfile' | 'updateProfile' | 'uploadProfilePhoto' | 'getAdminedPersonalChannels' | 'updatePersonalChannel'
  >,
  appBusinessManager: Pick<UiManagers['appBusinessManager'], 'getConnectedBot'>
};

export type EditProfileData = {
  bioMaxLength: number,
  user: User.user,
  userFull: UserFull.userFull
};

export type EditProfileDraft = {
  firstName: string,
  lastName: string,
  bio: string
};

export type EditProfileSaveOptions = {
  draft: EditProfileDraft,
  username: string,
  usernameChanged: boolean,
  personalChannelId: ChatId,
  uploadAvatar?: AvatarEditPayload
};

export type EditProfileAvatarEditor = {
  container: HTMLElement,
  clear: () => void,
  getUpload: () => AvatarEditPayload | undefined,
  onChange?: (upload: AvatarEditPayload) => void
};

export type EditProfileLegacyWidgets = {
  avatarEditor?: EditProfileAvatarEditor,
  mountUsernamesSection?: boolean
};

export type EditProfileController = {
  isSaving: () => boolean,
  save: (options: EditProfileSaveOptions) => Promise<boolean>,
  dispose: () => void
};

export type EditProfileConnectedBotState = {
  bot?: ConnectedBot.connectedBot,
  loaded: boolean,
  failed: boolean
};

export type EditProfileConnectedBotController = {
  getSnapshot: () => EditProfileConnectedBotState,
  subscribe: (listener: (snapshot: EditProfileConnectedBotState) => void) => () => void,
  load: (source: MaybePromise<ConnectedBot.connectedBot | undefined>) => Promise<boolean>,
  update: (bot?: ConnectedBot.connectedBot) => void,
  dispose: () => void
};

export async function loadEditProfileData(
  payload: EditProfileTabPayload
): Promise<EditProfileData> {
  const [bioMaxLength, user, userFull] = await Promise.all([
    Promise.resolve(payload.bioMaxLength),
    Promise.resolve(payload.user),
    Promise.resolve(payload.userFull)
  ]);

  return {bioMaxLength, user, userFull};
}

export function isEditProfileDirty(
  draft: EditProfileDraft,
  data: EditProfileData,
  usernameChanged: boolean,
  personalChannelChanged: boolean,
  hasAvatar: boolean
) {
  return draft.firstName !== (data.user.first_name || '') ||
    draft.lastName !== (data.user.last_name || '') ||
    draft.bio !== (data.userFull.about || '') ||
    usernameChanged ||
    personalChannelChanged ||
    hasAvatar;
}

export function createEditProfileController(options: {
  data: EditProfileData,
  managers: EditProfileManagers,
  initialPersonalChannelId: ChatId,
  close: () => unknown,
  onAvatarUpload?: (upload: {file: CancellablePromise<InputFile>, video?: CancellablePromise<InputFile>}) => void,
  onError?: (error: unknown) => void
}): EditProfileController {
  let saving = false;
  let disposed = false;

  return {
    isSaving: () => saving,

    async save(saveOptions) {
      const personalChannelChanged = saveOptions.personalChannelId !== options.initialPersonalChannelId;
      if(disposed || saving || !isEditProfileDirty(
        saveOptions.draft,
        options.data,
        saveOptions.usernameChanged,
        personalChannelChanged,
        !!saveOptions.uploadAvatar
      )) {
        return false;
      }

      saving = true;
      try {
        const operations: Promise<unknown>[] = [options.managers.appProfileManager.updateProfile(
          saveOptions.draft.firstName,
          saveOptions.draft.lastName,
          saveOptions.draft.bio
        )];

        if(saveOptions.uploadAvatar) {
          const {file: fileFn, video: videoFn, videoStartTs} = saveOptions.uploadAvatar;
          const file = fileFn();
          const video = videoFn?.();
          options.onAvatarUpload?.({file, video});
          operations.push(Promise.all([file, video]).then(([uploadedFile, uploadedVideo]) => {
            return options.managers.appProfileManager.uploadProfilePhoto({
              file: uploadedFile,
              video: uploadedVideo,
              videoStartTs
            });
          }));
        }

        if(saveOptions.usernameChanged) {
          operations.push(options.managers.appUsersManager.updateUsername(saveOptions.username));
        }

        if(personalChannelChanged) {
          operations.push(options.managers.appProfileManager.updatePersonalChannel(saveOptions.personalChannelId || undefined));
        }

        await Promise.all(operations);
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

export function createEditProfileConnectedBotController(
  initial: MaybePromise<ConnectedBot.connectedBot | undefined>
): EditProfileConnectedBotController {
  let bot: ConnectedBot.connectedBot | undefined;
  let loaded = false;
  let failed = false;
  let disposed = false;
  let requestVersion = 0;
  const listeners = new Set<(snapshot: EditProfileConnectedBotState) => void>();

  const getSnapshot = (): EditProfileConnectedBotState => ({bot, loaded, failed});
  const emit = () => {
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const controller: EditProfileConnectedBotController = {
    getSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },

    async load(source) {
      const version = ++requestVersion;
      loaded = false;
      failed = false;
      emit();

      try {
        const nextBot = await Promise.resolve(source);
        if(disposed || version !== requestVersion) return false;

        bot = nextBot;
        loaded = true;
        emit();
        return true;
      } catch{
        if(!disposed && version === requestVersion) {
          loaded = false;
          failed = true;
          emit();
        }

        return false;
      }
    },

    update(nextBot) {
      if(disposed) return;

      ++requestVersion;
      bot = nextBot;
      loaded = true;
      failed = false;
      emit();
    },

    dispose() {
      disposed = true;
      listeners.clear();
    }
  };

  void controller.load(initial);
  return controller;
}
