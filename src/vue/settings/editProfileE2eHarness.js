import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import EditProfileTab from '@components/vueTabs/EditProfileTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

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
  let mount;
  let pickerStep = 0;
  const state = {
    closed: 0,
    saved: 0,
    uploadedAvatar: 0,
    avatarSelected: 0,
    birthdayAdded: 0,
    chatAutomationOpened: 0,
    confirmationChecks: 0,
    usernameChecks: [],
    updatedUsername: '',
    usernameToggles: [],
    usernameOrders: [],
    personalChannelUpdates: [],
    pickerValues: [],
    cancel() {
      tab.close();
    },
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      host.remove();
      delete window.__editProfileVueE2E;
    }
  };
  const user = {
    _: 'user',
    id: 10,
    first_name: 'Ada',
    last_name: 'Lovelace',
    username: 'ada',
    usernames: [
      {_: 'username', username: 'ada', pFlags: {editable: true, active: true}},
      {_: 'username', username: 'engine', pFlags: {active: true}},
      {_: 'username', username: 'notes', pFlags: {}}
    ],
    pFlags: {}
  };
  const userFull = {_: 'userFull', about: 'Initial bio', pFlags: {}};
  const connectedBot = {_: 'connectedBot', bot_id: 22, date: 1, device: 'Chromium', location: 'Local'};
  const restoreBackend = patchE2eBackend({
    users: {
      getSelf: async() => user,
      updateUsername: async(username) => state.updatedUsername = username,
      checkUsername: async(username) => {
        state.usernameChecks.push(username);
        if(username === 'for_sale')
          throw {type: 'USERNAME_PURCHASE_AVAILABLE'};
        return true;
      },
      toggleUsername: async(options) => state.usernameToggles.push(options),
      reorderUsernames: async(options) => state.usernameOrders.push(options.order)
    },
    profile: {
      getProfile: async() => userFull,
      updateProfile: async() => state.saved++,
      uploadProfilePhoto: async() => state.uploadedAvatar++,
      getAdminedPersonalChannels: async() => [40],
      updatePersonalChannel: async(channelId) => state.personalChannelUpdates.push(channelId)
    },
    business: {getConnectedBot: async() => connectedBot}
  });
  const tab = {
    header,
    content,
    container: host,
    listenerSetter,
    middlewareHelper,
    slider: {},
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: (guard) => state.confirmationGuard = guard
  };
  const avatarUpload = {file: () => Promise.resolve({_: 'inputFile', id: 1})};
  const props = {
    tab,
    payload: {bioMaxLength: 128, user, userFull, connectedBot: Promise.resolve(connectedBot)},
    actions: {
      avatarInitials: 'AL',
      usernameCheckDelay: 0,
      peerTitle: (peerId) => peerId === 22 ? 'Test Automation Bot' : 'Analytical Engine',
      selectAvatar: async() => {
        state.avatarSelected++;
        return {upload: avatarUpload, previewUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='};
      },
      addBirthday: async() => {
        state.birthdayAdded++;
        return true;
      },
      pickPersonalChannel: async() => {
        const next = [40, 0, 40][pickerStep++];
        state.pickerValues.push(next);
        return next;
      },
      confirmUsernameToggle: async() => true
    },
    navigation: {
      openChatAutomation: () => state.chatAutomationOpened++
    },
    confirmUnsaved: async() => {
      state.confirmationChecks++;
      return true;
    }
  };
  mount = mountVue({component: EditProfileTab, target, props});
  window.__editProfileVueE2E = state;
  return state;
}
