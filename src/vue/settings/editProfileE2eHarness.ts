import type {ConnectedBot, User, UserFull} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import EditProfileTab from '@components/vueTabs/EditProfileTab.vue';
import type {
  EditProfileAvatarEditor,
  EditProfileManagers,
  EditProfileTabBridge,
  EditProfileTabPayload
} from '@components/vueTabs/editProfileModel';

type EditProfileE2EState = {
  closed: number,
  saved: number,
  uploadedAvatar: number,
  avatarCleared: boolean,
  chatAutomationOpened: number,
  confirmationChecks: number,
  confirmationGuard?: () => Promise<boolean>,
  cancel: () => void,
  destroy: () => void
};

export function mountEditProfileE2E() {
  const host = document.createElement('div');
  host.className = 'edit-profile-e2e-host';
  document.body.append(host);

  const target = document.createElement('div');
  const content = document.createElement('div');
  const header = document.createElement('div');
  host.append(target, content, header);

  const listenerSetter = new ListenerSetter();
  const middlewareHelper = getMiddleware();
  let mount: VueMountHandle | undefined;
  let uploadAvatar: AvatarEditPayload | undefined;
  let closed = 0;
  let saved = 0;
  let uploadedAvatar = 0;
  let avatarCleared = false;
  let chatAutomationOpened = 0;
  let confirmationChecks = 0;

  const state: EditProfileE2EState = {
    closed,
    saved,
    uploadedAvatar,
    avatarCleared,
    chatAutomationOpened,
    confirmationChecks,
    cancel: () => {},
    destroy() {
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__editProfileVueE2E;
    }
  };

  const avatarContainer = document.createElement('button');
  avatarContainer.type = 'button';
  avatarContainer.className = 'avatar-edit';
  avatarContainer.dataset.testid = 'edit-profile-avatar-bridge';
  avatarContainer.addEventListener('click', () => {
    uploadAvatar = {
      file: () => Promise.resolve({_:'inputFile', id: 1} as never) as any
    };
    avatarEditor.onChange?.(uploadAvatar);
  });
  const avatarEditor: EditProfileAvatarEditor = {
    container: avatarContainer,
    clear: () => {
      avatarCleared = true;
      state.avatarCleared = true;
    },
    getUpload: () => uploadAvatar,
    onChange: undefined
  };

  const user = {
    _: 'user',
    id: 10,
    first_name: 'Ada',
    last_name: 'Lovelace',
    username: 'ada',
    pFlags: {}
  } as User.user;
  const userFull = {
    _: 'userFull',
    about: 'Initial bio',
    pFlags: {}
  } as UserFull.userFull;
  const connectedBot = {
    _: 'connectedBot',
    bot_id: 22,
    date: 1,
    device: 'Chromium',
    location: 'Local'
  } as ConnectedBot.connectedBot;

  const managers: EditProfileManagers = {
    appUsersManager: {
      updateUsername: async() => {},
      checkUsername: async() => true
    },
    appProfileManager: {
      getProfile: async() => userFull,
      updateProfile: async() => {
        saved++;
        state.saved = saved;
      },
      uploadProfilePhoto: async() => {
        uploadedAvatar++;
        state.uploadedAvatar = uploadedAvatar;
      },
      getAdminedPersonalChannels: async() => [],
      updatePersonalChannel: async() => {}
    },
    appBusinessManager: {
      getConnectedBot: async() => connectedBot
    }
  };

  const tab = {
    header,
    content,
    container: host,
    listenerSetter,
    middlewareHelper,
    managers,
    slider: {},
    close: () => {
      closed++;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: (guard?: () => void | boolean | Promise<unknown>) => {
      state.confirmationGuard = guard as (() => Promise<boolean>) | undefined;
    }
  } as unknown as EditProfileTabBridge;
  state.cancel = () => {
    tab.close();
  };

  const props = {
    tab,
    payload: {
      bioMaxLength: 128,
      user,
      userFull,
      connectedBot: Promise.resolve(connectedBot)
    } as EditProfileTabPayload,
    managers,
    legacyWidgets: {
      avatarEditor,
      mountUsernamesSection: false
    },
    connectedBotTitle: async() => 'Test Automation Bot',
    openChatAutomation: () => {
      chatAutomationOpened++;
      state.chatAutomationOpened = chatAutomationOpened;
    },
    confirmUnsaved: async() => {
      confirmationChecks++;
      state.confirmationChecks = confirmationChecks;
      return true;
    }
  };

  mount = mountVue({component: EditProfileTab, target, props});
  (window as any).__editProfileVueE2E = state;
  return state;
}
