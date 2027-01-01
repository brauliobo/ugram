import {peerUser, peerChannel} from '../world/entities';
import {groupCallsOf} from '../world/groupCalls';
import {mediaOf} from '../world/media';
import {privacyFlagsFromRules, toOutputPrivacyRules} from '../world/stories';

function activeStoriesOf(record, now) {
  return (record.stories || []).filter((s) => s.expire_date > now).sort((a, b) => a.id - b.id);
}

function peerStoriesFor(world, me, peer) {
  const {record} = world.stories.store(peer);
  const stories = activeStoriesOf(record, world.now)
  .map((story) => world.stories.storyView(me, peer, story, {allowSkipped: true}));
  return {_: 'peerStories', pFlags: {}, peer, max_read_id: world.stories.maxReadId(me, peer), stories};
}

function pinnedTopOrder(record, stories) {
  const rank = new Map((record.pinnedToTopIds || []).map((id, idx) => [id, idx]));
  return stories.slice().sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : Infinity;
    const rb = rank.has(b.id) ? rank.get(b.id) : Infinity;
    if(ra !== rb) return ra - rb;
    return b.id - a.id;
  });
}

function storyPeers(world) {
  return [
    ...Array.from(world.accounts.keys(), peerUser),
    ...Array.from(world.chats.values()).filter(chat => chat.kind !== 'group').map(chat => peerChannel(chat.id))
  ];
}

export default {
  'stories.startLive'({peer, privacy_rules, pFlags, random_id, messages_enabled}, {world, me, server, error}) {
    const target = world.peerFromInput(me, peer, error);
    const call = groupCallsOf(server).newCall(me, {rtmpStream: pFlags.rtmp_stream});
    call.messagesEnabled = messages_enabled;
    const story = world.stories.addStory(target, {
      pinned: !!pFlags.pinned, privacyRules: privacy_rules, notify: false,
      media: {_: 'messageMediaVideoStream', pFlags: {rtmp_stream: pFlags.rtmp_stream}, call: call.inputFor(me)}
    });
    call.story = {peer: target, id: story.id};
    world.stories.publishStoryUpdate(target, story, me);
    return server.updates(me, [
      {_: 'updateStoryID', id: story.id, random_id},
      {_: 'updateStory', peer: target, story: world.stories.storyView(me, target, story)}
    ]);
  },

  'stories.searchPosts'({hashtag, area, offset, limit}, {world, me}) {
    const results = [];
    for(const peer of storyPeers(world)) {
      const {record} = world.stories.store(peer);
      for(const story of record.stories) {
        if(!story.pFlags.public || (!story.pFlags.pinned && story.expire_date <= world.now)) continue;
        if(hashtag && !story.caption?.toLowerCase().split(/\s+/).includes('#' + hashtag.toLowerCase())) continue;
        if(area && !story.areas?.some(item => item.geo.lat === area.geo.lat && item.geo.long === area.geo.long)) continue;
        results.push({_: 'foundStory', peer, story: world.stories.storyView(me, peer, story)});
      }
    }
    const start = Number(offset);
    const stories = results.slice(start, start + limit);
    return {
      _: 'stories.foundStories', pFlags: {}, stories, count: results.length,
      next_offset: start + limit < results.length ? String(start + limit) : undefined,
      ...world.peersIn(me, stories)
    };
  },

  'stories.getAllReadPeerStories'(_, {world, me, server}) {
    const updates = storyPeers(world).map(peer => ({
      _: 'updateReadStories', peer, max_id: world.stories.maxReadId(me, peer)
    })).filter(update => update.max_id);
    return server.updates(me, updates);
  },

  'stories.getPeerMaxIDs'({id}, {world, me, error}) {
    return id.map(input => {
      const peer = world.peerFromInput(me, input, error);
      const last = peerStoriesFor(world, me, peer).stories.at(-1);
      return {_: 'recentStory', pFlags: {live: last?.media?._ === 'messageMediaVideoStream'}, max_id: last?.id};
    });
  },

  'stories.toggleAllStoriesHidden'({hidden}, {world, me}) {
    for(const peer of storyPeers(world)) {
      if(peer.user_id !== me) world.stories.setHidden(me, peer, hidden);
    }
    return true;
  },

  'stories.getAllStories'({pFlags}, {world, me}) {
    const sw = world.stories;
    const wantHidden = !!pFlags?.hidden;
    const peerStories = [];
    for(const peer of storyPeers(world)) {
      if(peer.channel_id && !world.chats.get(peer.channel_id).members.has(me)) continue;
      if(sw.isHidden(me, peer) !== wantHidden) continue;
      const entry = peerStoriesFor(world, me, peer);
      if(entry.stories.length) peerStories.push(entry);
    }
    const owners = world.peersIn(me, peerStories);
    for(const owner of [...owners.users, ...owners.chats]) {
      if(wantHidden) owner.pFlags.stories_hidden = true;
    }
    return {
      _: 'stories.allStories',
      pFlags: {},
      count: peerStories.length,
      state: String(world.now),
      peer_stories: peerStories,
      ...owners,
      stealth_mode: sw.viewerState(me).stealthMode
    };
  },

  'stories.getPeerStories'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const peerStories = peerStoriesFor(world, me, target);
    return {
      _: 'stories.peerStories',
      stories: peerStories,
      ...world.peersIn(me, peerStories)
    };
  },

  'stories.getStoriesByID'({peer, id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    if(!id.length || id.some((storyId) => storyId <= 0)) {
      throw error('STORY_ID_INVALID');
    }
    const {record} = sw.store(target);
    const stories = id
    .map((storyId) => record.stories.find((s) => s.id === storyId))
    .filter(Boolean)
    .map((s) => {
      s._skippedFor?.delete(me);
      return sw.storyView(me, target, s, {allowSkipped: false});
    });
    return {
      _: 'stories.stories',
      pFlags: {},
      count: stories.length,
      stories,
      ...world.peersIn(me, target, stories)
    };
  },

  'stories.getPinnedStories'({peer, offset_id, limit}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const pinned = record.pinnedStories ?? record.stories.filter((s) => s.pFlags.pinned);
    const ordered = pinnedTopOrder(record, pinned);
    let start = 0;
    if(offset_id) {
      const idx = ordered.findIndex((s) => s.id === offset_id);
      if(idx !== -1) {
        start = idx + 1;
      } else {
        const pinnedSet = new Set(record.pinnedToTopIds || []);
        const fallbackIdx = ordered.findIndex((s) => !pinnedSet.has(s.id) && s.id < offset_id);
        start = fallbackIdx === -1 ? ordered.length : fallbackIdx;
      }
    }
    const slice = ordered.slice(start, start + limit);
    const stories = slice.map((s) => sw.storyView(me, target, s));
    const pinnedToTop = record.pinnedToTopIds.filter((sid) => pinned.some((s) => s.id === sid));
    return {
      _: 'stories.stories',
      pFlags: {},
      count: pinned.length,
      stories,
      ...(pinnedToTop.length && {pinned_to_top: pinnedToTop}),
      ...world.peersIn(me, target, stories)
    };
  },

  'stories.getStoriesArchive'({peer, offset_id, limit}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const archived = record.stories
    .filter((s) => !s.pFlags.pinned)
    .sort((a, b) => b.id - a.id);
    const filtered = offset_id ? archived.filter((s) => s.id < offset_id) : archived;
    const stories = filtered.slice(0, limit).map((s) => sw.storyView(me, target, s));
    return {
      _: 'stories.stories',
      pFlags: {},
      count: archived.length,
      stories,
      ...world.peersIn(me, target, stories)
    };
  },

  'stories.readStories'({peer, max_id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const nextMax = sw.setReadMax(me, target, max_id);
    return [nextMax];
  },

  'stories.incrementStoryViews'({peer, id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    for(const storyId of id) {
      sw.addView(target, storyId, me);
    }
    return true;
  },

  'stories.getStoriesViews'({peer, id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const views = id.map((storyId) => {
      const story = record.stories.find((s) => s.id === storyId);
      const view = sw.storyView(me, target, story)?.views;
      return view || {_: 'storyViews', pFlags: {}, views_count: 0};
    });
    const peerData = world.peersIn(me, views);
    return {_: 'stories.storyViews', views, users: peerData.users};
  },

  'stories.getStoryViewsList'({peer, id, q, offset, limit, pFlags}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const entry = record.storyViews.get(id);
    const allViews = (entry?.views || []).slice();
    if(pFlags?.reactions_first) {
      allViews.sort((a, b) => Number(!!b.reaction) - Number(!!a.reaction));
    }
    const query = q?.trim().toLowerCase();
    const filtered = query ? allViews.filter((v) => {
      const user = world.users.get(v.userId);
      const name = `${user?.firstName || ''} ${user?.lastName || ''} ${user?.username || ''}`.toLowerCase();
      return name.includes(query);
    }) : allViews;
    const start = Number(offset);
    const page = filtered.slice(start, start + limit);
    const views = page.map((v) => ({
      _: 'storyView',
      pFlags: {},
      user_id: v.userId,
      date: v.date,
      ...(v.reaction && {reaction: v.reaction})
    }));
    const nextOffset = start + page.length < filtered.length ? String(start + page.length) : undefined;
    const reactionsCount = allViews.filter((v) => v.reaction).length;
    return {
      _: 'stories.storyViewsList',
      pFlags: {},
      count: filtered.length,
      views_count: allViews.length,
      forwards_count: entry?.forwardsCount || 0,
      reactions_count: reactionsCount,
      views,
      chats: [],
      users: page.map((v) => world.userView(me, v.userId)),
      ...(nextOffset && {next_offset: nextOffset})
    };
  },

  'stories.getStoryReactionsList'({peer, id, offset, limit}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const all = (record.storyReactions.get(id) || []).slice();
    const start = Number(offset);
    const page = all.slice(start, start + limit);
    const reactions = page.map((r) => ({
      _: 'storyReaction',
      peer_id: peerUser(r.userId),
      date: r.date,
      reaction: r.reaction
    }));
    const nextOffset = start + page.length < all.length ? String(start + page.length) : undefined;
    return {
      _: 'stories.storyReactionsList',
      pFlags: {},
      count: all.length,
      reactions,
      chats: [],
      users: page.map((r) => world.userView(me, r.userId)),
      ...(nextOffset && {next_offset: nextOffset})
    };
  },

  'stories.exportStoryLink'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const {record} = world.stories.store(target);
    const story = record.stories.find(item => item.id === id);
    if(!story?.pFlags.public) throw error('STORY_ID_INVALID');
    const owner = world.isChannel(target) ? world.chatView(me, target.channel_id) : world.userView(me, target.user_id);
    return {_: 'exportedStoryLink', link: 'https://example.com/' + owner.username + '/s/' + id};
  },

  'stories.sendReaction'({peer, story_id, reaction}, {server, world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    if(!record.stories.some((s) => s.id === story_id)) {
      throw error('STORY_ID_INVALID');
    }
    sw.setReaction(target, story_id, me, reaction, {notify: false});
    const update = {
      _: 'updateSentStoryReaction',
      peer: target,
      story_id,
      reaction: reaction || {_: 'reactionEmpty'}
    };
    world.publish(me, update);
    return server.updates(me, [update]);
  },

  'stories.report'({peer, id, option, message}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const account = world.account(me);
    account.storyReports ??= [];
    account.storyReports.push({peer: target, id, option, message});
    return {_: 'reportResultReported'};
  },

  'stories.togglePeerStoriesHidden'({peer, hidden}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    world.stories.setHidden(me, target, !!hidden);
    return true;
  },

  'stories.activateStealthMode'({pFlags}, {server, world, me}) {
    const sw = world.stories;
    const stealth = {
      _: 'storiesStealthMode',
      pFlags: {},
      ...(pFlags.future && {active_until_date: Math.floor(Date.now() / 1000) + 1500}),
      cooldown_until_date: Math.floor(Date.now() / 1000) + 10800
    };
    sw.viewerState(me).stealthMode = stealth;
    return server.updates(me, [{_: 'updateStoriesStealthMode', stealth_mode: stealth}]);
  },

  'stories.canSendStory'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const {record} = world.stories.store(target);
    const remaining = Math.max(0, 100 - activeStoriesOf(record, world.now).length);
    return {_: 'stories.canSendStoryCount', count_remains: remaining};
  },

  'stories.getChatsToSend'(params, {world, me}) {
    const chats = [...world.chats.values()]
    .filter((chat) => chat.kind !== 'group' && (chat.creatorId === me || chat.roles?.get(me)?.adminRights?.pFlags?.post_stories))
    .map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chats', chats};
  },

  'stories.sendStory'({pFlags, peer, media, caption, entities, privacy_rules, random_id, period, albums}, {server, world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const materialized = mediaOf(world).materializeInputMedia(me, media, error);
    const story = sw.addStory(target, {
      media: materialized,
      caption,
      entities,
      pinned: !!pFlags?.pinned,
      noForwards: !!pFlags?.noforwards,
      privacyRules: privacy_rules,
      albums,
      period: period || 86400,
      notify: false
    });
    const view = sw.storyView(me, target, story);
    const updates = [
      {_: 'updateStoryID', id: story.id, random_id},
      {_: 'updateStory', peer: target, story: view}
    ];
    sw.publishStoryUpdate(target, story, me);
    return server.updates(me, updates);
  },

  'stories.editStory'({peer, id, media, caption, entities, privacy_rules}, {server, world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const story = record.stories.find((s) => s.id === id);
    if(!story) {
      throw error('STORY_ID_INVALID');
    }
    if(media) {
      story.media = mediaOf(world).materializeInputMedia(me, media, error);
    }
    sw.editStory(target, id, {caption, entities, notify: false});
    if(privacy_rules !== undefined) {
      story.privacy = toOutputPrivacyRules(privacy_rules);
      delete story.pFlags.public;
      delete story.pFlags.contacts;
      delete story.pFlags.close_friends;
      delete story.pFlags.selected_contacts;
      Object.assign(story.pFlags, privacyFlagsFromRules(story.privacy));
    }
    const view = sw.storyView(me, target, story);
    sw.publishStoryUpdate(target, story, me);
    return server.updates(me, [{_: 'updateStory', peer: target, story: view}]);
  },

  'stories.deleteStories'({peer, id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    return id.filter((storyId) => sw.deleteStory(target, storyId, me));
  },

  'stories.togglePinned'({peer, id, pinned}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const updated = [];
    for(const storyId of id) {
      const story = record.stories.find((s) => s.id === storyId);
      if(!story) continue;
      if(pinned) {
        story.pFlags.pinned = true;
      } else {
        delete story.pFlags.pinned;
        record.pinnedToTopIds = record.pinnedToTopIds.filter((pid) => pid !== storyId);
      }
      updated.push(storyId);
    }
    return updated;
  },

  'stories.togglePinnedToTop'({peer, id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const limit = world.appConfig?.stories_pinned_to_top_count_max ?? 3;
    if(id.length > limit) {
      throw error('STORIES_TOO_MUCH');
    }
    record.pinnedToTopIds = id.slice();
    return true;
  },

  'stories.getAlbums'({peer, hash}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    if(hash && String(hash) === String(record.storyAlbumsHash)) {
      return {_: 'stories.albumsNotModified'};
    }
    return {
      _: 'stories.albums',
      hash: record.storyAlbumsHash,
      albums: record.storyAlbums.map((a) => sw.albumView(a))
    };
  },

  'stories.getAlbumStories'({peer, album_id, offset, limit}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const album = record.storyAlbums.find((a) => a.album_id === album_id);
    const matching = album ?
      album.storyIds.map((id) => record.stories.find((s) => s.id === id)).filter(Boolean) :
      [];
    const slice = matching.slice(offset, offset + limit);
    const stories = slice.map((s) => sw.storyView(me, target, s));
    return {
      _: 'stories.stories',
      pFlags: {},
      count: matching.length,
      stories,
      ...world.peersIn(me, target, stories)
    };
  },

  'stories.createAlbum'({peer, title, stories}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    return sw.addAlbum(target, {title, storyIds: stories});
  },

  'stories.updateAlbum'({peer, album_id, title, delete_stories = [], add_stories = [], order}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const album = record.storyAlbums.find((a) => a.album_id === album_id);
    if(title !== undefined) album.title = title;
    const del = new Set(delete_stories);
    album.storyIds = album.storyIds.filter((id) => !del.has(id));
    for(const sid of add_stories) {
      if(!album.storyIds.includes(sid)) album.storyIds.push(sid);
    }
    if(order?.length) album.storyIds = order.slice();
    record.storyAlbumsHash += 1;
    return sw.albumView(album);
  },

  'stories.reorderAlbums'({peer, order}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    const byId = new Map(record.storyAlbums.map((a) => [a.album_id, a]));
    record.storyAlbums = order.map((id) => byId.get(id)).filter(Boolean);
    record.storyAlbumsHash += 1;
    return true;
  },

  'stories.deleteAlbum'({peer, album_id}, {world, me, error}) {
    const sw = world.stories;
    const target = world.peerFromInput(me, peer, error);
    const {record} = sw.store(target);
    record.storyAlbums = record.storyAlbums.filter((a) => a.album_id !== album_id);
    record.storyAlbumsHash += 1;
    return true;
  }
};
