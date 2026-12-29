import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {NULL_PEER_ID, REPLIES_PEER_ID} from '@appManagers/constants';
import {
  createForwardedHeader,
  shouldShowBubbleSenderName,
  shouldShowSenderNameAboveForward
} from '@components/chat/bubbles';
import {processCssSegment} from '../../scripts/check-design-tokens.mjs';

vi.hoisted(() => {
  window.matchMedia = () => ({matches: false});
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: new Proxy({}, {get: () => vi.fn()})
}));

const MY_ID = 1001;
const OTHER_USER_ID = 2002;
const CHANNEL_ID = -1003003;
const OTHER_CHANNEL_ID = -1004004;

describe('bubble sender name visibility', () => {
  it('shows sender name on broadcast channel posts just like regular group messages', () => {
    const broadcastChat = {
      peerId: CHANNEL_ID,
      isBroadcast: true,
      isLikeGroup: false,
      isMonoforum: false
    };
    const channelPost = {
      fromId: CHANNEL_ID,
      post_author: 'Editorial Desk'
    };

    expect(shouldShowBubbleSenderName({
      chat: broadcastChat,
      message: channelPost,
      isOut: false,
      isSponsored: false,
      myId: MY_ID
    })).toBe(true);
  });

  it('shows sender name on regular group incoming messages and anonymous admin posts', () => {
    const groupChat = {
      peerId: -5005,
      isBroadcast: false,
      isLikeGroup: true,
      isMonoforum: false
    };

    expect(shouldShowBubbleSenderName({
      chat: groupChat,
      message: {fromId: OTHER_USER_ID},
      isOut: false,
      isSponsored: false,
      myId: MY_ID
    })).toBe(true);

    expect(shouldShowBubbleSenderName({
      chat: groupChat,
      message: {fromId: -5005},
      isOut: true,
      isSponsored: false,
      myId: MY_ID
    })).toBe(true);

    expect(shouldShowBubbleSenderName({
      chat: groupChat,
      message: {fromId: MY_ID},
      isOut: true,
      isSponsored: false,
      myId: MY_ID
    })).toBe(false);
  });

  it('shows sender name on incoming private DM messages while skipping own outgoing and Saved Messages', () => {
    const dmChat = {
      peerId: OTHER_USER_ID,
      isBroadcast: false,
      isLikeGroup: false,
      isMonoforum: false
    };

    expect(shouldShowBubbleSenderName({
      chat: dmChat,
      message: {fromId: OTHER_USER_ID},
      isOut: false,
      isSponsored: false,
      myId: MY_ID
    })).toBe(true);

    expect(shouldShowBubbleSenderName({
      chat: dmChat,
      message: {fromId: MY_ID},
      isOut: true,
      isSponsored: false,
      myId: MY_ID
    })).toBe(false);

    const savedChat = {
      peerId: MY_ID,
      isBroadcast: false,
      isLikeGroup: true,
      isMonoforum: false
    };

    expect(shouldShowBubbleSenderName({
      chat: savedChat,
      message: {fromId: MY_ID},
      isOut: false,
      isSponsored: false,
      myId: MY_ID
    })).toBe(false);
  });

  it('never adds a duplicate sender header to sponsored messages', () => {
    expect(shouldShowBubbleSenderName({
      chat: {peerId: CHANNEL_ID, isBroadcast: true, isLikeGroup: false, isMonoforum: false},
      message: {fromId: CHANNEL_ID},
      isOut: false,
      isSponsored: true,
      myId: MY_ID
    })).toBe(false);
  });
});

describe('sender name above forwarded header', () => {
  it('shows the actual sender above forwarded messages in groups, channels, and DMs', () => {
    expect(shouldShowSenderNameAboveForward({
      needName: true,
      message: {fromId: OTHER_USER_ID},
      isOut: false,
      iPostedAsSomeoneElse: true,
      isRegularSaved: false,
      isForwardFromChannel: false,
      chatPeerId: -5005
    })).toBe(true);

    expect(shouldShowSenderNameAboveForward({
      needName: true,
      message: {fromId: CHANNEL_ID},
      isOut: false,
      iPostedAsSomeoneElse: true,
      isRegularSaved: false,
      isForwardFromChannel: false,
      chatPeerId: CHANNEL_ID
    })).toBe(true);
  });

  it('suppresses duplicate sender line for auto-forwarded channel posts, Saved Messages, Replies, and own outgoing forwards', () => {
    expect(shouldShowSenderNameAboveForward({
      needName: true,
      message: {fromId: CHANNEL_ID},
      isOut: false,
      iPostedAsSomeoneElse: true,
      isRegularSaved: false,
      isForwardFromChannel: true,
      chatPeerId: -5005
    })).toBe(false);

    expect(shouldShowSenderNameAboveForward({
      needName: true,
      message: {fromId: MY_ID},
      isOut: false,
      iPostedAsSomeoneElse: false,
      isRegularSaved: true,
      isForwardFromChannel: false,
      chatPeerId: MY_ID
    })).toBe(false);

    expect(shouldShowSenderNameAboveForward({
      needName: true,
      message: {fromId: OTHER_USER_ID},
      isOut: false,
      iPostedAsSomeoneElse: true,
      isRegularSaved: false,
      isForwardFromChannel: false,
      chatPeerId: REPLIES_PEER_ID
    })).toBe(false);

    expect(shouldShowSenderNameAboveForward({
      needName: false,
      message: {fromId: MY_ID},
      isOut: true,
      iPostedAsSomeoneElse: false,
      isRegularSaved: false,
      isForwardFromChannel: false,
      chatPeerId: -5005
    })).toBe(false);
  });
});

describe('redesigned forwarded-from header', () => {
  it('renders forward icon, muted label, clickable source chip with avatar, title, and optional author', () => {
    const title = document.createElement('span');
    title.classList.add('peer-title');
    title.textContent = 'O INFORMANTE';
    title.dataset.peerId = '' + OTHER_CHANNEL_ID;

    const avatarNode = document.createElement('avatar-element');
    avatarNode.classList.add('bubble-name-forwarded-avatar', 'forwarded-header-avatar');

    const header = createForwardedHeader({
      title,
      titlePeerId: OTHER_CHANNEL_ID,
      savedFrom: `${OTHER_CHANNEL_ID}_42`,
      postAuthor: 'Newsroom',
      storyFromPeerId: undefined,
      isHidden: false,
      avatarNode
    });

    expect(header.classList.contains('forwarded-header')).toBe(true);
    expect(header.querySelector('.forwarded-header-prefix')).not.toBeNull();
    expect(header.querySelector('.forwarded-header-icon')).not.toBeNull();

    const label = header.querySelector('.forwarded-header-label');
    expect(label).not.toBeNull();
    expect(label.textContent.trim().length).toBeGreaterThan(0);

    const chip = header.querySelector('.forwarded-header-source');
    expect(chip).not.toBeNull();
    expect(chip.classList.contains('is-no-avatar')).toBe(false);
    expect(chip.classList.contains('is-hidden-source')).toBe(false);
    expect(chip.dataset.peerId).toBe(String(OTHER_CHANNEL_ID));
    expect(chip.dataset.savedFrom).toBe(`${OTHER_CHANNEL_ID}_42`);
    expect(chip.querySelector('.forwarded-header-avatar')).toBe(avatarNode);
    expect(chip.querySelector('.peer-title')).toBe(title);

    const author = chip.querySelector('.forwarded-header-author');
    expect(author).not.toBeNull();
    expect(author.textContent).toContain('Newsroom');
  });

  it('preserves hidden-account click metadata (NULL_PEER_ID) when forwarded sender is hidden', () => {
    const title = document.createElement('span');
    title.classList.add('peer-title');
    title.textContent = 'Private User';
    title.dataset.peerId = String(NULL_PEER_ID);

    const header = createForwardedHeader({
      title,
      titlePeerId: undefined,
      savedFrom: '',
      postAuthor: undefined,
      storyFromPeerId: undefined,
      isHidden: true,
      avatarNode: undefined
    });

    const chip = header.querySelector('.forwarded-header-source');
    expect(chip).not.toBeNull();
    expect(chip.classList.contains('is-no-avatar')).toBe(true);
    expect(chip.classList.contains('is-hidden-source')).toBe(true);
    expect(chip.dataset.peerId).toBe(String(NULL_PEER_ID));
    expect(chip.dataset.savedFrom).toBeUndefined();
    expect(chip.querySelector('.peer-title')).toBe(title);
  });
});

describe('_chatBubble.scss design token compliance', () => {
  it('has zero raw px/rem/em/ms/s design-token violations in _chatBubble.scss', () => {
    const scssPath = path.resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss');
    const scss = fs.readFileSync(scssPath, 'utf8');
    const report = processCssSegment(scss, {fix: false});

    expect(report.violations).toEqual([]);
  });
});
