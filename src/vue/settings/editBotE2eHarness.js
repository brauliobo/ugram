import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import EditBotTab from '@components/vueTabs/EditBotTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

export function mountEditBotE2E() {
  const host = document.createElement('div');
  host.className = 'edit-bot-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  const content = document.createElement('div');
  content.className = 'edit-bot-e2e-content';
  host.append(target, content);
  const middleware = getMiddleware();
  let mount;
  const state = {
    avatarPicks: 0,
    botFatherUrls: [],
    checkedUsernames: [],
    closed: 0,
    confirmations: [],
    confirmationGuards: [],
    notifications: [],
    openedCommunities: [],
    openedCommunityPicker: 0,
    reorderedUsernames: [],
    toggledUsernames: []
  };
  const user = {
    _: 'user',
    id: 10,
    first_name: 'Test Bot',
    username: 'testbot',
    linked_community_id: 20,
    usernames: [
      {username: 'testbot', pFlags: {active: true, editable: true}},
      {username: 'secondbot', pFlags: {active: true}},
      {username: 'thirdbot', pFlags: {active: true}}
    ],
    pFlags: {bot: true, bot_can_edit: true}
  };
  const community = {_: 'community', id: 20, title: 'Bot Community', pFlags: {}};
  const restoreBackend = patchE2eBackend({
    users: {
      getUser: async() => user,
      checkUsername: async(username) => {
        state.checkedUsernames.push(username);
        return true;
      },
      updateUsername: async(username) => {
        state.updatedUsername = username;
      },
      toggleUsername: async(payload) => {
        state.toggledUsernames.push(payload);
      },
      reorderUsernames: async(payload) => {
        state.reorderedUsernames.push(payload);
      }
    },
    profile: {
      getBotInfo: async() => ({
        _: 'bots.botInfo',
        name: 'Test Bot',
        about: 'Initial about',
        description: 'Description'
      }),
      getChatFull: async() => ({_: 'communityFull', id: 20}),
      setBotInfo: async(botId, name, about) => {
        state.setBotInfo = {botId, name: name || '', about: about || ''};
      },
      uploadProfilePhoto: async(payload) => {
        state.uploadedAvatar = payload;
      }
    },
    communities: {
      getJoinedCommunities: async() => [community],
      togglePeerLink: async(payload) => {
        state.communityToggle = payload;
      }
    }
  });
  const actions = {
    confirm: async(options) => {
      state.confirmations.push(options.titleLangKey);
    },
    notify: (key) => state.notifications.push(key),
    openAddCommunity: (peerId) => {
      state.openedCommunityPicker++;
      state.openedCommunityPeerId = peerId;
    },
    openBotFather: (link) => state.botFatherUrls.push(link.url),
    openCommunity: (communityId) => state.openedCommunities.push(communityId),
    pickAvatar: ({onSelected}) => {
      state.avatarPicks++;
      onSelected({
        previewBlob: new Blob([
          '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="blue"/></svg>'
        ], {type: 'image/svg+xml'}),
        uploadAvatar: {
          file: async() => ({_: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: ''})
        }
      });
    }
  };
  const tab = {
    close: () => {
      state.closed++;
      return true;
    },
    container: host,
    content,
    middleware: middleware.get(),
    setConfirmationGuard: (value) => state.confirmationGuards.push(value)
  };
  mount = mountVue({
    component: EditBotTab,
    target,
    props: {
      actions,
      payload: {peerId: 10..toPeerId(false), bioMaxLength: 128, usernameDebounceMs: 0},
      tab
    }
  });
  state.destroy = () => {
    restoreBackend();
    mount?.unmount();
    mount = undefined;
    middleware.destroy();
    host.remove();
    delete window.__editBotVueE2E;
  };
  window.__editBotVueE2E = state;
  return state;
}
