import {describe, expect, it} from 'vitest';
import {canManageDirectMessagesFromPeer, canSendFromPeer, isPremiumRequiredFromPeer, readNoForwards, readPeerFlags, readStarsAmount} from './peerFlags';

describe('peerFlags', () => {
  it('derives broadcast, bot and send rights from the peer snapshot', () => {
    expect(readPeerFlags({_: 'channel', pFlags: {broadcast: true}})).toMatchObject({isBroadcast: true, isMegagroup: false});
    expect(readPeerFlags({_: 'channel', pFlags: {megagroup: true}})).toMatchObject({isBroadcast: false, isMegagroup: true, isAnyGroup: true});
    expect(readPeerFlags({_: 'user', id: 9, pFlags: {bot: true}}).isBot).toBe(true);
    expect(canSendFromPeer({_: 'user', id: 8, pFlags: {}})).toBe(true);
    expect(canSendFromPeer({_: 'user', id: 8, pFlags: {deleted: true}})).toBe(false);
    expect(canSendFromPeer({_: 'channel', pFlags: {creator: true}})).toBe(true);
    expect(readNoForwards({_: 'channel', pFlags: {noforwards: true}})).toBe(true);
    expect(readStarsAmount({send_paid_messages_stars: '5'})).toBe(5);
    expect(isPremiumRequiredFromPeer({_: 'user', pFlags: {contact_require_premium: true}}, undefined, false)).toBe(true);
    expect(canManageDirectMessagesFromPeer({_: 'channel', admin_rights: {pFlags: {manage_direct_messages: true}}, pFlags: {}})).toBe(true);
  });
});
