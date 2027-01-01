import {peerId, peerUser} from '../world/entities';

export default {
  'stories.getAllStories'({pFlags}, {world, me}) {
    const wantHidden = !!pFlags?.hidden;
    const peerStories = [];
    for(const [userId, account] of world.accounts) {
      if(userId === me || !account.stories?.length) {
        continue;
      }
      const peer = peerUser(userId);
      const isHidden = world.dialogState(me, peer).folderId === 1;
      if(isHidden !== wantHidden) {
        continue;
      }
      peerStories.push({_: 'peerStories', pFlags: {}, peer, stories: account.stories});
    }
    return {
      _: 'stories.allStories',
      pFlags: {},
      count: peerStories.length,
      state: '1',
      peer_stories: peerStories,
      ...world.peersIn(me, peerStories),
      stealth_mode: {_: 'storiesStealthMode'}
    };
  },

  'stories.getPeerStories'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const stories = target._ === 'peerUser' ? (world.account(peerId(target)).stories ?? []) : [];
    const peerStories = {_: 'peerStories', pFlags: {}, peer: target, stories};
    return {
      _: 'stories.peerStories',
      stories: peerStories,
      ...world.peersIn(me, target)
    };
  },

  'stories.getAllReadPeerStories'(params, {world}) {
    return {_: 'updates', updates: [], users: [], chats: [], date: world.now, seq: 0};
  },

  'stories.getPinnedStories'({peer, offset_id, limit}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const all = target._ === 'peerUser' ?
      (world.account(peerId(target)).stories ?? []).filter((s) => s.pFlags?.pinned) :
      [];
    const filtered = offset_id ? all.filter((s) => s.id < offset_id) : all;
    const stories = filtered.slice(0, limit);
    return {
      _: 'stories.stories',
      pFlags: {},
      count: all.length,
      stories,
      ...world.peersIn(me, target)
    };
  }
};
