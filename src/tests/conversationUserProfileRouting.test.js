import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {NULL_PEER_ID} from '@appManagers/constants';
import {ScreenSize} from '@helpers/mediaSizes';
import '@helpers/peerIdPolyfill';
import {
  activateConversationSenderAvatarFromKeyboard,
  configureConversationSenderAvatar,
  ConversationUserProfilePresentation,
  getConversationUserProfilePresentation,
  isBarePeerMessageLink,
  openPeerProfileByUsername,
  routeConversationSenderAvatarTarget,
  routeInConversationSenderAvatar,
  tryOpenInConversationUserProfile
} from '@components/chat/userProfileRouting';

const userPeerId = (42).toPeerId();
const nonUserPeerId = (42).toPeerId(true);

describe('conversation user/group/channel profile routing', () => {
  it.each([
    [ScreenSize.mobile, ConversationUserProfilePresentation.navigation],
    [ScreenSize.medium, ConversationUserProfilePresentation.navigation],
    [ScreenSize.large, ConversationUserProfilePresentation.modal]
  ])('maps screen class %s to %s presentation', (screenSize, expected) => {
    expect(getConversationUserProfilePresentation(screenSize)).toBe(expected);
  });

  it('opens the unified profile modal for users, groups, and channels on desktop', () => {
    const openProfile = vi.fn();
    expect(tryOpenInConversationUserProfile({
      peerId: userPeerId,
      presentation: ConversationUserProfilePresentation.modal,
      isPeerIdentity: true,
      openProfile
    })).toBe(true);
    expect(tryOpenInConversationUserProfile({
      peerId: nonUserPeerId,
      presentation: ConversationUserProfilePresentation.modal,
      isPeerIdentity: true,
      openProfile
    })).toBe(true);
    expect(openProfile).toHaveBeenNthCalledWith(1, userPeerId);
    expect(openProfile).toHaveBeenNthCalledWith(2, nonUserPeerId);
  });

  it.each([
    ['mobile or tablet navigation', {presentation: ConversationUserProfilePresentation.navigation}],
    ['non-identity click', {isPeerIdentity: false}],
    ['null peer id', {peerId: NULL_PEER_ID}]
  ])('keeps the existing conversation path for %s', (_name, overrides) => {
    const openProfile = vi.fn();
    expect(tryOpenInConversationUserProfile({
      peerId: overrides.peerId ?? userPeerId,
      presentation: overrides.presentation || ConversationUserProfilePresentation.modal,
      isPeerIdentity: overrides.isPeerIdentity !== false,
      openProfile
    })).toBe(false);
    expect(openProfile).not.toHaveBeenCalled();
  });

  describe('bare peer mentions and username links', () => {
    it('classifies bare mentions and t.me/username links separately from post/bot/text links', () => {
      expect(isBarePeerMessageLink({domain: 'kazumaamuza'})).toBe(true);
      expect(isBarePeerMessageLink({domain: 'mychannel', stack: {}})).toBe(true);
      expect(isBarePeerMessageLink({domain: 'mychannel', post: '42'})).toBe(false);
      expect(isBarePeerMessageLink({domain: 'mygroup', thread: '10'})).toBe(false);
      expect(isBarePeerMessageLink({domain: 'mychannel', comment: '5'})).toBe(false);
      expect(isBarePeerMessageLink({domain: 'mybot', start: 'abc'})).toBe(false);
      expect(isBarePeerMessageLink({domain: 'mybot', startgroup: ''})).toBe(false);
      expect(isBarePeerMessageLink({domain: 'myuser', text: 'hello'})).toBe(false);
      expect(isBarePeerMessageLink({domain: 'mychannel', t: '120'})).toBe(false);
      expect(isBarePeerMessageLink({})).toBe(false);
    });

    it('resolves @username mentions and opens profile modal for both users and channels', async() => {
      const openProfile = vi.fn();
      const onError = vi.fn();
      const userId = await openPeerProfileByUsername({
        username: 'kazumaamuza',
        resolveUsername: vi.fn(async() => ({_: 'user', id: 77})),
        openProfile,
        onError
      });
      const channelId = await openPeerProfileByUsername({
        username: 'news_channel',
        resolveUsername: vi.fn(async() => ({_: 'channel', id: 88})),
        openProfile,
        onError
      });

      expect(userId).toBe((77).toPeerId(false));
      expect(channelId).toBe((88).toPeerId(true));
      expect(openProfile).toHaveBeenNthCalledWith(1, (77).toPeerId(false));
      expect(openProfile).toHaveBeenNthCalledWith(2, (88).toPeerId(true));
      expect(onError).not.toHaveBeenCalled();
    });

    it('delegates username resolution errors to onError without opening modal', async() => {
      const openProfile = vi.fn();
      const onError = vi.fn();
      const err = {type: 'USERNAME_NOT_OCCUPIED'};
      await openPeerProfileByUsername({
        username: 'nonexistent',
        resolveUsername: vi.fn(async() => { throw err; }),
        openProfile,
        onError
      });
      expect(openProfile).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(err);
    });
  });

  describe('message sender avatars', () => {
    const route = (overrides = {}) => {
      const callbacks = {
        openConversation: vi.fn(),
        openProfile: vi.fn(),
        showHiddenAccount: vi.fn()
      };
      const result = routeInConversationSenderAvatar({
        peerId: userPeerId,
        presentation: ConversationUserProfilePresentation.modal,
        ...callbacks,
        ...overrides
      });
      return {callbacks, result};
    };

    it('opens a desktop profile modal for both user and channel senders without navigating', () => {
      const userRoute = route({peerId: userPeerId});
      expect(userRoute.result).toBe('profile');
      expect(userRoute.callbacks.openProfile).toHaveBeenCalledWith(userPeerId);
      expect(userRoute.callbacks.openConversation).not.toHaveBeenCalled();

      const channelRoute = route({peerId: nonUserPeerId});
      expect(channelRoute.result).toBe('profile');
      expect(channelRoute.callbacks.openProfile).toHaveBeenCalledWith(nonUserPeerId);
      expect(channelRoute.callbacks.openConversation).not.toHaveBeenCalled();
    });

    it('preserves conversation navigation on mobile/tablet presentation', () => {
      const {callbacks, result} = route({
        presentation: ConversationUserProfilePresentation.navigation,
        peerId: userPeerId
      });
      expect(result).toBe('conversation');
      expect(callbacks.openConversation).toHaveBeenCalledWith(userPeerId);
      expect(callbacks.openProfile).not.toHaveBeenCalled();
    });

    it('preserves the hidden-account toast without opening or navigating', () => {
      const {callbacks, result} = route({peerId: NULL_PEER_ID});
      expect(result).toBe('hidden');
      expect(callbacks.showHiddenAccount).toHaveBeenCalledOnce();
      expect(callbacks.openProfile).not.toHaveBeenCalled();
      expect(callbacks.openConversation).not.toHaveBeenCalled();
    });

    it('routes a delegated production avatar target', () => {
      const avatar = document.createElement('div');
      avatar.className = 'bubbles-group-avatar';
      avatar.dataset.peerId = userPeerId.toString();
      const child = document.createElement('span');
      avatar.append(child);
      const openProfile = vi.fn();

      expect(routeConversationSenderAvatarTarget({
        target: child,
        presentation: ConversationUserProfilePresentation.modal,
        openConversation: vi.fn(),
        openProfile,
        showHiddenAccount: vi.fn()
      })).toBe('profile');
      expect(openProfile).toHaveBeenCalledWith(userPeerId);
    });
  });

  it('gives sender avatars button semantics and routes Enter and Space through click', () => {
    const host = document.createElement('div');
    const avatar = configureConversationSenderAvatar(document.createElement('div'), 'Open profile');
    const onClick = vi.fn();
    avatar.addEventListener('click', onClick);
    host.addEventListener('keydown', activateConversationSenderAvatarFromKeyboard);
    host.append(avatar);

    expect(avatar.getAttribute('role')).toBe('button');
    expect(avatar.tabIndex).toBe(0);
    expect(avatar.getAttribute('aria-label')).toBe('Open profile');

    for(const key of ['Enter', ' ']) {
      const event = new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true});
      avatar.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('keeps profile routing out of sidebar dialog rows', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/lib/appDialogsManager.js'), 'utf8');
    expect(source).not.toContain('userProfileRouting');
    expect(source).not.toContain('userProfilePopup');
  });
});
