import type {AvatarEditPayload} from '@components/avatarEdit';
import type {MissingInvitee} from '@layer';
import type {Middleware} from '@helpers/middleware';
import type SidebarSlider from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {UiManagers} from '@/vue/adapters/managers';

export type NewGroupTabPayload = {
  peerIds: PeerId[],
  isGeoChat?: boolean,
  onCreate?: (chatId: ChatId) => MaybePromise<void>,
  openAfter?: boolean,
  title?: string,
  asChannel?: boolean
};

export type NewGroupManagers = Pick<UiManagers['appChatsManager'], 'createChat' | 'createChannel' | 'inviteToChannel' | 'editPhoto'>;
export type NewGroupUsersManager = Pick<UiManagers['appUsersManager'], 'getUser' | 'getSelf'>;

export type NewGroupTabBridge = VueTabBridge & {
  title: HTMLElement,
  container: HTMLElement,
  content: HTMLElement,
  slider: SidebarSlider,
  middleware: Middleware
};

export type NewGroupAvatarEditor = {
  container: HTMLElement,
  clear: () => void,
  getUpload: () => AvatarEditPayload | undefined
};

export type NewGroupNavigation = {
  openChat: (chatId: ChatId) => MaybePromise<void>
};

export type NewGroupLimitHandler = (getPromise: () => Promise<ChatId>) => Promise<ChatId>;
export type NewGroupMissingInviteesHandler = (chatId: ChatId, missingInvitees: MissingInvitee[]) => MaybePromise<void>;

export type NewGroupSubmission = {
  title: string,
  userIds: UserId[],
  uploadAvatar?: AvatarEditPayload,
  isGeoChat: boolean,
  latitude?: number,
  longitude?: number,
  address?: string,
  asChannel: boolean
};

export type NewGroupValidation = {
  titleValid: boolean,
  locationValid: boolean,
  canSubmit: boolean
};

export type NewGroupControllerOptions = {
  managers: NewGroupManagers,
  handleChannelsTooMuch: NewGroupLimitHandler,
  navigation?: NewGroupNavigation,
  onCreate?: (chatId: ChatId) => MaybePromise<void>,
  close: () => unknown,
  openAfter: boolean,
  handleMissingInvitees: NewGroupMissingInviteesHandler,
  onError?: (error: unknown) => void
};

export function validateNewGroupFields(title: string, isGeoChat: boolean, address?: string, latitude?: number, longitude?: number): NewGroupValidation {
  const titleValid = !!title.trim() && [...title].length <= 128;
  const locationValid = !isGeoChat || (!!address?.trim() && latitude !== undefined && longitude !== undefined);

  return {
    titleValid,
    locationValid,
    canSubmit: titleValid && locationValid
  };
}

export function createNewGroupController(options: NewGroupControllerOptions) {
  let submitting = false;
  let disposed = false;

  return {
    isSubmitting: () => submitting,

    async submit(submission: NewGroupSubmission) {
      if(disposed || submitting) return false;

      const validation = validateNewGroupFields(
        submission.title,
        submission.isGeoChat,
        submission.address,
        submission.latitude,
        submission.longitude
      );
      if(!validation.canSubmit) return false;

      submitting = true;
      try {
        const userIds = submission.userIds;
        let resultPromise: Promise<{chatId: ChatId, missingInvitees: MissingInvitee[]}>

        if(submission.isGeoChat) {
          resultPromise = options.handleChannelsTooMuch(() => options.managers.createChannel({
            title: submission.title,
            about: '',
            geo_point: {
              _: 'inputGeoPoint',
              lat: submission.latitude,
              long: submission.longitude
            },
            address: submission.address,
            megagroup: true
          })).then(async(chatId) => ({
            chatId,
            missingInvitees: userIds.length ? await options.managers.inviteToChannel(chatId, userIds.map((userId) => userId.toPeerId(false))) : []
          }));
        } else if(submission.asChannel) {
          resultPromise = options.handleChannelsTooMuch(() => options.managers.createChannel({
            megagroup: true,
            title: submission.title,
            about: ''
          })).then(async(chatId) => ({
            chatId,
            missingInvitees: userIds.length ? await options.managers.inviteToChannel(chatId, userIds.map((userId) => userId.toPeerId(false))) : []
          }));
        } else {
          resultPromise = options.managers.createChat(submission.title, userIds).then((result) => ({
            chatId: result.chatId,
            missingInvitees: result.missingInvitees
          }));
        }

        const result = await resultPromise;
        if(submission.uploadAvatar) {
          void Promise.resolve()
          .then(() => submission.uploadAvatar.file())
          .then((inputFile) => options.managers.editPhoto(result.chatId, inputFile))
          .catch((error) => options.onError?.(error));
        }

        await options.onCreate?.(result.chatId);
        options.close();
        if(options.openAfter) {
          await options.navigation?.openChat(result.chatId);
        }
        await options.handleMissingInvitees(result.chatId, result.missingInvitees);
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
