import type {PrivacyRule, TextWithEntities, User, UserFull} from '@layer';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {SliderSuperTab} from '@components/slider';

export type EditContactTabBridge = VueTabBridge & Pick<SliderSuperTab,
  'container' | 'content' | 'header' | 'listenerSetter' | 'middlewareHelper' | 'managers' | 'slider'
> & {
  title: HTMLElement
};

export type EditContactManagers = {
  usersManager: Pick<UiManagers['appUsersManager'], 'isContact' | 'getUser' | 'addContact' | 'deleteContacts'>,
  privacyManager: Pick<UiManagers['appPrivacyManager'], 'getPrivacy'>,
  profileManager: Pick<UiManagers['appProfileManager'], 'getProfile' | 'refreshFullPeer' | 'updateUserNote' | 'uploadContactProfilePhoto'>,
  notificationsManager: Pick<UiManagers['appNotificationsManager'], 'isPeerLocalMuted' | 'isMuted'>,
  messagesManager: Pick<UiManagers['appMessagesManager'], 'togglePeerMute'>
};

export type EditContactPayload = PeerId;

export type EditContactData = {
  peerId: PeerId,
  userId: UserId,
  user: User.user,
  fullUser?: UserFull.userFull,
  isNew: boolean,
  phonePrivacy: PrivacyRule[],
  notificationsEnabled: boolean,
  originalFirstName: string,
  originalLastName: string
};

export type EditContactDraft = {
  firstName: string,
  lastName: string,
  note?: TextWithEntities,
  sharePhone?: boolean
};

export type EditContactController = {
  isSaving: () => boolean,
  save: (draft: EditContactDraft, data: EditContactData) => Promise<boolean>,
  deleteContact: () => Promise<boolean>,
  toggleNotifications: () => Promise<void>,
  refreshProfile: () => Promise<UserFull | undefined>,
  dispose: () => void
};

function areTextWithEntitiesEqual(left?: TextWithEntities, right?: TextWithEntities) {
  if(left?.text !== right?.text) return false;

  const leftEntities = left?.entities || [];
  const rightEntities = right?.entities || [];
  if(leftEntities.length !== rightEntities.length) return false;

  return leftEntities.every((entity, index) => {
    const other = rightEntities[index];
    return JSON.stringify(entity) === JSON.stringify(other);
  });
}

export function isEditContactDirty(draft: EditContactDraft, data: EditContactData) {
  return draft.firstName !== data.originalFirstName ||
    draft.lastName !== data.originalLastName ||
    (draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, data.fullUser?.note));
}

function canSharePhone(phonePrivacy: PrivacyRule[], userId: UserId) {
  return phonePrivacy.some((rule) => rule._ === 'privacyValueDisallowAll') &&
    !phonePrivacy.some((rule) => rule._ === 'privacyValueAllowUsers' && rule.users.includes(userId));
}

export async function loadEditContactData(
  peerId: EditContactPayload,
  managers: EditContactManagers
): Promise<EditContactData> {
  const userId = peerId.toUserId();
  const [isContact, phonePrivacy, user, fullUser] = await Promise.all([
    managers.usersManager.isContact(userId),
    managers.privacyManager.getPrivacy('inputPrivacyKeyPhoneNumber'),
    managers.usersManager.getUser(userId),
    managers.profileManager.getProfile(userId)
  ]);
  const isNew = !isContact;
  const notificationsEnabled = isNew ? true : !await managers.notificationsManager.isPeerLocalMuted({
    peerId,
    respectType: false
  });

  return {
    peerId,
    userId,
    user: user as User.user,
    fullUser: fullUser as UserFull.userFull,
    isNew,
    phonePrivacy,
    notificationsEnabled,
    originalFirstName: isNew ? '' : user.first_name || '',
    originalLastName: isNew ? '' : user.last_name || ''
  };
}

export function shouldSharePhone(data: EditContactData) {
  return data.isNew && canSharePhone(data.phonePrivacy, data.userId);
}

export function createEditContactController(options: {
  managers: EditContactManagers,
  data: EditContactData,
  close: () => unknown,
  onError?: (error: unknown) => void
}): EditContactController {
  let saving = false;
  let disposed = false;

  return {
    isSaving: () => saving,

    async save(draft, data) {
      if(disposed || saving || !isEditContactDirty(draft, data)) return false;

      saving = true;
      try {
        await options.managers.usersManager.addContact(
          data.userId,
          draft.firstName,
          draft.lastName,
          data.user.phone || '',
          draft.sharePhone
        );

        if(draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, data.fullUser?.note)) {
          await options.managers.profileManager.updateUserNote(data.userId, draft.note);
        }

        if(!disposed) options.close();
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        saving = false;
      }
    },

    async deleteContact() {
      if(disposed || saving) return false;

      saving = true;
      try {
        await options.managers.usersManager.deleteContacts([options.data.userId]);
        if(!disposed) options.close();
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        saving = false;
      }
    },

    async toggleNotifications() {
      if(disposed) return;
      await options.managers.messagesManager.togglePeerMute({peerId: options.data.peerId});
    },

    async refreshProfile() {
      if(disposed) return;
      await options.managers.profileManager.refreshFullPeer(options.data.peerId);
      if(disposed) return;
      const fullUser = await options.managers.profileManager.getProfile(options.data.userId);
      return fullUser as UserFull.userFull;
    },

    dispose() {
      disposed = true;
    }
  };
}
