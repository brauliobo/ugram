import type {AvatarEditPayload} from '@components/avatarEdit';
import type addChatUsers from '@components/addChatUsers';
import type SidebarSlider from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {UiManagers} from '@/vue/adapters/managers';

export type NewChannelManagers = Pick<UiManagers['appChatsManager'], 'createChannel' | 'editPhoto'>;

export type NewChannelTabPayload = {
  onCreate?: (chatId: ChatId) => MaybePromise<void>,
  openAfter?: boolean
};

export type NewChannelTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  slider: SidebarSlider
};

export type NewChannelNavigation = {
  appImManager: {
    setInnerPeer: (options: {peerId: PeerId}) => MaybePromise<unknown>
  },
  appSidebarLeft: {
    removeTabFromHistory: (tab: unknown) => unknown
  },
  addChatUsers: typeof addChatUsers
};

export type NewChannelAvatarEditor = {
  container: HTMLElement,
  clear: () => void,
  getUpload: () => AvatarEditPayload | undefined
};

export type NewChannelSubmission = {
  title: string,
  about: string,
  uploadAvatar?: AvatarEditPayload
};

export type NewChannelValidation = {
  titleValid: boolean,
  aboutValid: boolean,
  canSubmit: boolean
};

export type NewChannelLimitHandler = (getPromise: () => Promise<ChatId>) => Promise<ChatId>;

export type NewChannelControllerOptions = {
  managers: NewChannelManagers,
  handleChannelsTooMuch: NewChannelLimitHandler,
  openAfter: boolean,
  onCreate?: (chatId: ChatId) => MaybePromise<void>,
  close: () => unknown,
  openChannel: (chatId: ChatId) => MaybePromise<void>,
  onError?: (error: unknown) => void
};

export type NewChannelController = {
  isSubmitting: () => boolean,
  submit: (submission: NewChannelSubmission) => Promise<boolean>,
  dispose: () => void
};

function textLength(value: string) {
  return [...value].length;
}

export function validateNewChannelFields(title: string, about: string): NewChannelValidation {
  const titleValid = !!title.trim() && textLength(title) <= 128;
  const aboutValid = textLength(about) <= 255;

  return {
    titleValid,
    aboutValid,
    canSubmit: titleValid && aboutValid
  };
}

export function createNewChannelController(options: NewChannelControllerOptions): NewChannelController {
  let submitting = false;
  let disposed = false;

  return {
    isSubmitting: () => submitting,

    async submit(submission) {
      if(disposed || submitting || !validateNewChannelFields(submission.title, submission.about).canSubmit) {
        return false;
      }

      submitting = true;
      try {
        const channelId = await options.handleChannelsTooMuch(() => options.managers.createChannel({
          title: submission.title,
          about: submission.about,
          broadcast: true
        }));

        if(submission.uploadAvatar) {
          void Promise.resolve()
          .then(() => submission.uploadAvatar.file())
          .then((inputFile) => options.managers.editPhoto(channelId, inputFile))
          .catch((error) => options.onError?.(error));
        }

        await options.onCreate?.(channelId);
        if(!options.openAfter) {
          options.close();
          return true;
        }

        void Promise.resolve(options.openChannel(channelId)).catch((error) => options.onError?.(error));
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        submitting = false;
      }
    },

    dispose() {
      disposed = true;
    }
  };
}
