import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => ({
  peers: {},
  lastPopup: undefined,
  destroyCallbacks: [],
  setInnerPeer: vi.fn(),
  avatarDispose: vi.fn()
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => mocks.peers[peerId]
  }
}));

vi.mock('@lib/appImManager', () => ({
  default: {
    setInnerPeer: mocks.setInnerPeer
  }
}));

vi.mock('@lib/langPack', () => ({
  i18n: (key, args) => document.createTextNode(args?.length ? `${key}:${args.join(',')}` : key)
}));

vi.mock('@components/avatarNew', () => ({
  AvatarNew: (props) => {
    const element = document.createElement('span');
    element.dataset.testid = 'vapor-private-chat-avatar';
    element.dataset.peerId = String(props.peerId);
    return {element, dispose: mocks.avatarDispose};
  }
}));

vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: () => Promise.resolve('Vapor Community Peer')
}));

vi.mock('@components/popups/index.js', () => {
  class PopupElement {
    constructor() {
      mocks.lastPopup = this;
      this.element = document.createElement('div');
      this.header = document.createElement('div');
      this.body = document.createElement('div');
      this.footer = document.createElement('div');
      this.middlewareHelper = {
        get: () => ({
          onDestroy: (callback) => {
            mocks.destroyCallbacks.push(callback);
          }
        })
      };
      this.hidden = false;
      this.shown = false;
    }

    show() {
      this.shown = true;
      return this;
    }

    hide() {
      this.hidden = true;
    }
  }
  return {default: PopupElement};
});

import {mountVueRegion, VueRegionMode} from '@/vue';
import CommunityPrivateChat from '@components/popups/CommunityPrivateChat.vue';
import showCommunityPrivateChat from '@components/popups/communityPrivateChat';

const root = process.cwd();
const read = (relPath) => readFileSync(resolve(root, relPath), 'utf8');

describe('Wave 2E: Communities & Admin Recent Actions Pure Vue Vapor + Pug', () => {
  beforeEach(() => {
    mocks.lastPopup = undefined;
    mocks.destroyCallbacks = [];
    mocks.setInnerPeer.mockClear();
    mocks.avatarDispose.mockClear();
    mocks.peers = {};
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('removes all retired JSX files across communities, forumTab, popups, and adminRecentActions', () => {
    const retiredFiles = [
      'src/components/communities/addChatToCommunity.jsx',
      'src/components/communities/addGroupToCommunity.jsx',
      'src/components/communities/communityAvatarElement.jsx',
      'src/components/communities/communityChatSettings.jsx',
      'src/components/communities/communityChildBadge.jsx',
      'src/components/communities/communityDialog.jsx',
      'src/components/communities/communityPendingRequest.jsx',
      'src/components/communities/communityPendingRequests.jsx',
      'src/components/communities/communityShared.jsx',
      'src/components/communities/editBotCommunitySection.jsx',
      'src/components/communities/editCommunity.jsx',
      'src/components/popups/communityPrivateChat.jsx',
      'src/components/forumTab/communityChats.jsx',
      'src/components/sidebarRight/tabs/adminRecentActions/chatPhoto.jsx',
      'src/components/sidebarRight/tabs/adminRecentActions/expandToggleButton.jsx',
      'src/components/sidebarRight/tabs/adminRecentActions/noActionsPlaceholder.jsx'
    ];

    for(const file of retiredFiles) {
      expect(existsSync(resolve(root, file)), file).toBe(false);
    }

    const remainingCommunityJsx = readdirSync(resolve(root, 'src/components/communities'))
      .filter((name) => name.endsWith('.jsx'));
    const remainingAdminJsx = readdirSync(resolve(root, 'src/components/sidebarRight/tabs/adminRecentActions'))
      .filter((name) => name.endsWith('.jsx'));

    expect(remainingCommunityJsx).toEqual([]);
    expect(remainingAdminJsx).toEqual([]);
  });

  it('keeps CommunityPrivateChat and all community/admin surfaces on Pure Vue Vapor + Pug', () => {
    const adapterSource = read('src/components/popups/communityPrivateChat.js');
    expect(adapterSource).toContain('mountVueRegion');
    expect(adapterSource).toContain('VueRegionMode.PURE_VAPOR');
    expect(adapterSource).not.toMatch(/solid-js|createApp|createVaporApp|vaporInteropPlugin/);

    const vaporSfcFiles = [
      'src/components/popups/CommunityPrivateChat.vue',
      'src/components/communities/CommunityChildBadge.vue',
      'src/components/forumTab/CommunityForumSurface.vue',
      'src/components/vueTabs/AddChatToCommunityTab.vue',
      'src/components/vueTabs/AddGroupToCommunityTab.vue',
      'src/components/vueTabs/CommunityChatSettingsTab.vue',
      'src/components/vueTabs/CommunityPendingRequestRow.vue',
      'src/components/vueTabs/CommunityPendingRequestsTab.vue',
      'src/components/vueTabs/EditBotCommunitySection.vue',
      'src/components/vueTabs/EditCommunityTab.vue',
      'src/components/vueTabs/AdminRecentActionsTab.vue',
      'src/components/vueTabs/AdminRecentActionsLogEntry.vue',
      'src/components/vueTabs/AdminRecentActionsPeer.vue',
      'src/components/vueTabs/AdminRecentActionsValue.vue'
    ];

    for(const file of vaporSfcFiles) {
      const source = read(file);
      expect(source, file).toMatch(/^<script setup vapor>/);
      expect(source, file).toContain('<template lang="pug">');
      expect(source, file).not.toMatch(/solid-js|createApp|createVaporApp|vaporInteropPlugin/);
    }
  });

  it('mounts CommunityPrivateChat.vue directly in PURE_VAPOR mode and cleans up on unmount', () => {
    const bodyHost = document.createElement('div');
    const footerTarget = document.createElement('div');
    const avatarElement = document.createElement('span');
    avatarElement.dataset.testid = 'direct-avatar';
    document.body.append(bodyHost, footerTarget);

    const onOpenChat = vi.fn();
    const onMessageOwner = vi.fn();

    const mounted = mountVueRegion({
      mode: VueRegionMode.PURE_VAPOR,
      component: CommunityPrivateChat,
      target: bodyHost,
      props: {
        title: 'Secret Group',
        subtitle: '12 members',
        infoText: 'This group is private.',
        openLabel: 'Open Chat',
        ownerLabel: 'Message Owner',
        canOpenChat: true,
        ownerDisabled: false,
        avatarElement,
        footerTarget,
        onOpenChat,
        onMessageOwner
      }
    });

    expect(bodyHost.querySelector('[data-testid="media-header"]')).not.toBeNull();
    expect(bodyHost.querySelector('[data-testid="direct-avatar"]')).toBe(avatarElement);
    expect(bodyHost.querySelector('[data-icon="eye2"]')).not.toBeNull();
    expect(bodyHost.textContent).toContain('Secret Group');
    expect(bodyHost.textContent).toContain('12 members');
    expect(bodyHost.textContent).toContain('This group is private.');

    const buttons = [...footerTarget.querySelectorAll('button')];
    expect(buttons.map((btn) => btn.textContent)).toEqual(['Open Chat', 'Message Owner']);
    expect(buttons[1].disabled).toBe(false);

    buttons[0].click();
    buttons[1].click();
    expect(onOpenChat).toHaveBeenCalledTimes(1);
    expect(onMessageOwner).toHaveBeenCalledTimes(1);

    mounted.unmount();
    expect(bodyHost.querySelector('[data-testid="media-header"]')).toBeNull();
    expect(footerTarget.querySelectorAll('button').length).toBe(0);
  });

  it('renders bot wording, disables owner CTA when requester is missing, and disposes on destroy', async() => {
    const botPeerId = 55..toPeerId(false);
    mocks.peers[botPeerId] = {
      _: 'user',
      id: 55,
      pFlags: {bot: true}
    };

    showCommunityPrivateChat({
      peerId: botPeerId,
      canOpenChat: false
    });
    await Promise.resolve();

    const popup = mocks.lastPopup;
    expect(popup.shown).toBe(true);
    expect(popup.body.querySelector('[data-testid="vapor-private-chat-avatar"]')).not.toBeNull();
    expect(popup.body.textContent).toContain('Community.PrivateBotInfo');

    const buttons = [...popup.footer.querySelectorAll('button')];
    expect(buttons.map((btn) => btn.textContent)).toEqual(['Community.MessageBotOwner']);
    expect(buttons[0].disabled).toBe(true);

    for(const callback of mocks.destroyCallbacks) {
      callback();
    }
    expect(mocks.avatarDispose).toHaveBeenCalledTimes(1);
    expect(popup.footer.querySelectorAll('button').length).toBe(0);
  });
});
