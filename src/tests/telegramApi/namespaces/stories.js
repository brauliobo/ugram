import {peerId, peerUser} from '../world/entities';
import {peerStoriesList} from '../world/extras';

export default {
  'stories.getAllStories'({pFlags}, {world, me}) {
    const wantHidden = !!pFlags?.hidden;
    const peerStories = [];
    for(const [userId, account] of world.accounts) {
      const stories = (account.stories || []).filter((story) => !story.expire_date || story.expire_date > world.now);
      if(userId === me || !stories.length) {
        continue;
      }
      const peer = peerUser(userId);
      const isHidden = world.dialogState(me, peer).folderId === 1;
      if(isHidden !== wantHidden) {
        continue;
      }
      peerStories.push({_: 'peerStories', pFlags: {}, peer, stories});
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
    const stories = peerStoriesList(world, peerId(target)).slice().sort((a, b) => a.id - b.id);
    return {
      _: 'stories.peerStories',
      stories: {_: 'peerStories', pFlags: {}, peer: target, stories},
      ...world.peersIn(me, target)
    };
  },

  'stories.getAllReadPeerStories'(params, {world}) {
    return {_: 'updates', updates: [], users: [], chats: [], date: world.now, seq: 0};
  },

  'stories.getStoriesByID'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const byId = new Map(peerStoriesList(world, peerId(target)).map((story) => [story.id, story]));
    const stories = (id || []).map((storyId) => byId.get(storyId)).filter(Boolean);
    return {
      _: 'stories.stories',
      pFlags: {},
      count: stories.length,
      stories,
      ...world.peersIn(me, target)
    };
  },

  'stories.getPinnedStories'({peer, offset_id = 0, limit = 100}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const fromAccount = peerStoriesList(world, peerId(target))
      .filter((s) => s.pFlags?.pinned)
      .sort((a, b) => b.id - a.id);
    const explicit = target._ === 'peerUser' ?
      world.account(peerId(target)).pinnedStories :
      world.chats.get(target.channel_id)?.pinnedStories;
    const allPinned = explicit ?? fromAccount;
    const filtered = offset_id ? allPinned.filter((s) => s.id < offset_id) : allPinned;
    const stories = filtered.slice(0, limit);
    return {
      _: 'stories.stories',
      pFlags: {},
      count: allPinned.length,
      stories,
      pinned_to_top: [],
      ...world.peersIn(me, target, stories)
    };
  },

  'stories.getStoriesArchive'({peer, offset_id = 0, limit = 100}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const all = peerStoriesList(world, peerId(target))
      .filter((s) => !s.pFlags?.pinned)
      .sort((a, b) => b.id - a.id);
    const filtered = offset_id ? all.filter((s) => s.id < offset_id) : all;
    const stories = filtered.slice(0, limit);
    return {
      _: 'stories.stories',
      pFlags: {},
      count: all.length,
      stories,
      ...world.peersIn(me, target, stories)
    };
  },

  'stories.getAlbums'() {
    return {_: 'stories.albums', hash: 0, albums: []};
  },

  'stories.deleteStories'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const list = peerStoriesList(world, peerId(target));
    const deleted = [];
    for(const storyId of id || []) {
      const idx = list.findIndex((s) => s.id === storyId);
      if(idx !== -1) {
        list.splice(idx, 1);
        deleted.push(storyId);
      }
    }
    return deleted;
  },

  'stories.readStories'({max_id}) {
    return [max_id];
  }
};
