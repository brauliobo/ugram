import {peerUser} from '../world/entities';
import {extrasFor} from '../world/others';

function peerKey(target) {
  if(target?._ === 'peerUser') return target.user_id;
  if(target?._ === 'peerChat') return -target.chat_id;
  if(target?._ === 'peerChannel') return -target.channel_id;
  return target;
}

export default {
  'contacts.resolveUsername'({username}, {world, me, error}) {
    const clean = String(username || '').replace(/^@/, '').toLowerCase();
    for(const user of world.users.values()) {
      if(user.username?.toLowerCase() === clean) {
        const peer = peerUser(user.id);
        return {_: 'contacts.resolvedPeer', peer, ...world.peersIn(me, peer)};
      }
    }
    throw error('USERNAME_NOT_OCCUPIED');
  },

  'stories.getPeerStories'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const map = extrasFor(world).storiesByPeer.get(peerKey(target));
    const stories = map ? [...map.values()].sort((a, b) => a.id - b.id) : [];
    return {
      _: 'stories.peerStories',
      stories: {_: 'peerStories', peer: target, stories},
      ...world.peersIn(me, target)
    };
  },

  'stories.getStoriesByID'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const map = extrasFor(world).storiesByPeer.get(peerKey(target));
    const stories = (id || []).map((storyId) => map?.get(storyId)).filter(Boolean);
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
    const map = extrasFor(world).storiesByPeer.get(peerKey(target));
    const allPinned = map ? [...map.values()].filter((s) => s.pFlags?.pinned).sort((a, b) => b.id - a.id) : [];
    const filtered = offset_id ? allPinned.filter((s) => s.id < offset_id) : allPinned;
    const stories = filtered.slice(0, limit);
    return {
      _: 'stories.stories',
      pFlags: {},
      count: allPinned.length,
      stories,
      pinned_to_top: [],
      ...world.peersIn(me, target)
    };
  },

  'stories.getStoriesArchive'({peer, offset_id = 0, limit = 100}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const map = extrasFor(world).storiesByPeer.get(peerKey(target));
    const all = map ? [...map.values()].filter((s) => !s.pFlags?.pinned).sort((a, b) => b.id - a.id) : [];
    const filtered = offset_id ? all.filter((s) => s.id < offset_id) : all;
    const stories = filtered.slice(0, limit);
    return {
      _: 'stories.stories',
      pFlags: {},
      count: all.length,
      stories,
      ...world.peersIn(me, target)
    };
  },

  'stories.getAlbums'() {
    return {_: 'stories.albums', hash: 0, albums: []};
  },

  'stories.deleteStories'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const map = extrasFor(world).storiesByPeer.get(peerKey(target));
    const deleted = [];
    for(const storyId of id || []) {
      if(map?.delete(storyId)) deleted.push(storyId);
    }
    return deleted;
  },

  'stories.readStories'({max_id}) {
    return [max_id];
  }
};
