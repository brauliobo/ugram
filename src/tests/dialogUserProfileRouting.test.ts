import {describe, expect, it, vi} from 'vitest';
import {tryOpenDialogUserProfile} from '@components/autonomousDialogList/userProfileRouting';

const peerId = 42 as PeerId;
const myId = 7 as PeerId;

const route = (overrides: Partial<Parameters<typeof tryOpenDialogUserProfile>[0]> = {}) => {
  const openProfile = vi.fn();
  const result = tryOpenDialogUserProfile({
    peer: {_:'user'},
    peerId,
    myId,
    isMobile: false,
    openProfile,
    ...overrides
  });

  return {openProfile, result};
};

describe('dialog user profile routing', () => {
  it('opens the existing profile surface for a regular desktop user row', () => {
    const {openProfile, result} = route();

    expect(result).toBe(true);
    expect(openProfile).toHaveBeenCalledWith(peerId);
  });

  it.each([
    ['mobile', {isMobile: true}],
    ['bot', {peer: {_:'user', pFlags: {bot: true}}}],
    ['group', {peer: {_:'chat'}}],
    ['channel', {peer: {_:'channel'}}],
    ['self', {peerId: myId}],
    ['message result', {lastMsgId: 12}],
    ['thread', {threadId: 3}],
    ['monoforum row', {monoforumParentPeerId: 9}],
    ['all chats projection', {isAllChats: true}],
    ['shift preview', {shiftKey: true}],
    ['modified click', {metaKey: true}]
  ])('keeps the existing chat path for %s', (_name, overrides) => {
    const {openProfile, result} = route(overrides);

    expect(result).toBe(false);
    expect(openProfile).not.toHaveBeenCalled();
  });
});
