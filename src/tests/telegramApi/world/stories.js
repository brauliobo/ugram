import {peerId, peerKey, peerUser} from './entities.js';

function ensureStore(record) {
  record.stories ??= [];
  record.nextStoryId ??= record.stories.reduce((max, s) => Math.max(max, s.id || 0), 0);
  record.pinnedToTopIds ??= [];
  record.storyAlbums ??= [];
  record.nextAlbumId ??= 0;
  record.storyAlbumsHash ??= 1;
  record.storyViews ??= new Map();
  record.storyReactions ??= new Map();
  return record;
}

function privacyFlagsFromRules(rules = []) {
  const flags = {};
  for(const rule of rules) {
    switch(rule?._) {
      case 'privacyValueAllowAll':
        flags.public = true;
        break;
      case 'privacyValueAllowContacts':
        flags.contacts = true;
        break;
      case 'privacyValueAllowCloseFriends':
        flags.close_friends = true;
        break;
      case 'privacyValueAllowUsers':
        flags.selected_contacts = true;
        break;
    }
  }
  return flags;
}

function toOutputPrivacyRules(rules = []) {
  return rules.map((rule) => {
    switch(rule?._) {
      case 'inputPrivacyValueAllowAll':
        return {_: 'privacyValueAllowAll'};
      case 'inputPrivacyValueAllowContacts':
        return {_: 'privacyValueAllowContacts'};
      case 'inputPrivacyValueAllowCloseFriends':
        return {_: 'privacyValueAllowCloseFriends'};
      case 'inputPrivacyValueDisallowAll':
        return {_: 'privacyValueDisallowAll'};
      default:
        return rule;
    }
  });
}

function cloneReactionCount(entry) {
  return {
    _: 'reactionCount',
    reaction: entry.reaction,
    count: entry.count
  };
}

export class StoriesWorld {
  constructor(world) {
    this.world = world;
  }

  viewerState(viewerId) {
    const account = this.world.account(viewerId);
    account.storyReadMax ??= new Map();
    account.hiddenStoryPeers ??= new Set();
    account.stealthMode ??= {_: 'storiesStealthMode', pFlags: {}};
    return account;
  }

  store(peer) {
    const id = peerId(peer);
    const record = peer._ === 'peerUser' ? this.world.account(id) : this.world.chats.get(id);
    return {peer, record: ensureStore(record)};
  }

  maxReadId(viewerId, peer) {
    return this.viewerState(viewerId).storyReadMax.get(peerKey(peer)) || 0;
  }

  setReadMax(viewerId, peer, maxId, {notify = true} = {}) {
    const state = this.viewerState(viewerId);
    const key = peerKey(peer);
    const next = Math.max(state.storyReadMax.get(key) || 0, maxId);
    state.storyReadMax.set(key, next);
    if(notify) {
      this.world.publish(viewerId, {_: 'updateReadStories', peer, max_id: next});
    }
    return next;
  }

  isHidden(viewerId, peer) {
    const state = this.viewerState(viewerId);
    return state.hiddenStoryPeers.has(peerKey(peer));
  }

  setHidden(viewerId, peer, hidden) {
    const state = this.viewerState(viewerId);
    const key = peerKey(peer);
    if(hidden) state.hiddenStoryPeers.add(key);
    else state.hiddenStoryPeers.delete(key);
  }

  storyView(viewerId, ownerPeer, story, {allowSkipped = false} = {}) {
    if(!story) return undefined;
    if(allowSkipped && story._skippedFor?.has(viewerId)) {
      return {
        _: 'storyItemSkipped',
        pFlags: {
          ...(story.pFlags?.close_friends && {close_friends: true}),
          ...(story.pFlags?.live && {live: true})
        },
        id: story.id,
        date: story.date,
        expire_date: story.expire_date
      };
    }

    const isOut = ownerPeer._ === 'peerUser' && ownerPeer.user_id === viewerId;
    const {record} = this.store(ownerPeer);
    const viewEntry = record.storyViews.get(story.id);
    const myReaction = record.storyReactions.get(story.id)?.find((item) => item.userId === viewerId)?.reaction;
    const reactionMap = new Map();
    for(const item of record.storyReactions.get(story.id) || []) {
      const rKey = JSON.stringify(item.reaction);
      const prev = reactionMap.get(rKey);
      if(prev) ++prev.count;
      else reactionMap.set(rKey, {reaction: item.reaction, count: 1});
    }

    const viewsCount = viewEntry?.views.length ?? 0;
    const reactionsCount = (record.storyReactions.get(story.id) || []).length;
    const views = isOut || viewsCount || reactionsCount ? {
      _: 'storyViews',
      pFlags: {...(isOut && {has_viewers: true})},
      views_count: viewsCount,
      forwards_count: viewEntry?.forwardsCount ?? 0,
      ...(reactionsCount && {
        reactions: [...reactionMap.values()].map(cloneReactionCount),
        reactions_count: reactionsCount
      }),
      ...(isOut && viewEntry?.views.length && {
        recent_viewers: viewEntry.views.slice(0, 3).map((v) => v.userId)
      })
    } : undefined;

    const albums = record.storyAlbums.filter(album => album.storyIds.includes(story.id)).map(album => album.album_id);
    return {
      _: 'storyItem',
      pFlags: {...story.pFlags, out: isOut},
      id: story.id,
      date: story.date,
      expire_date: story.expire_date,
      ...(story.caption !== undefined && {caption: story.caption}),
      ...(story.entities?.length && {entities: story.entities}),
      media: story.media._ === 'messageMediaVideoStream' ? {
        ...story.media,
        call: {...story.media.call, access_hash: this.world.accessHash(viewerId, story.media.call.id)}
      } : story.media,
      media_areas: story.areas,
      ...(story.privacy?.length && {privacy: story.privacy}),
      ...(views && {views}),
      ...(myReaction && {sent_reaction: myReaction}),
      ...(albums.length && {albums})
    };
  }

  addStory(owner, {
    id,
    media,
    areas,
    video = false,
    caption,
    entities,
    pinned = true,
    noForwards = false,
    privacyRules,
    albums,
    period = 86400,
    date,
    expireDate,
    skippedFor = [],
    notify = true
  } = {}) {
    const {peer, record} = this.store(owner);
    const storyId = id ?? ++record.nextStoryId;
    if(storyId > record.nextStoryId) {
      record.nextStoryId = storyId;
    }
    const mediaStore = this.world.files.media;
    const resolvedMedia = media || (video ?
      {_: 'messageMediaDocument', pFlags: {video: true}, document: mediaStore.video(video)} :
      {_: 'messageMediaPhoto', pFlags: {}, photo: mediaStore.photo({width: 240, height: 420})});
    const outputPrivacy = privacyRules ? toOutputPrivacyRules(privacyRules) : [{_: 'privacyValueAllowAll'}];
    const privacyFlags = privacyFlagsFromRules(outputPrivacy);
    const createdAt = date ?? ++this.world.now;
    const story = {
      _: 'storyItem',
      pFlags: {
        ...(pinned && {pinned: true}),
        ...(noForwards && {noforwards: true}),
        ...privacyFlags
      },
      id: storyId,
      date: createdAt,
      expire_date: expireDate ?? (createdAt + period),
      ...(caption !== undefined && {caption}),
      ...(entities?.length && {entities}),
      areas,
      media: resolvedMedia,
      privacy: outputPrivacy,
      _skippedFor: new Set(skippedFor)
    };
    record.stories.push(story);
    for(const albumId of albums || []) {
      const album = record.storyAlbums.find((a) => a.album_id === albumId);
      if(album && !album.storyIds.includes(storyId)) {
        album.storyIds.push(storyId);
      }
    }
    if(notify) {
      this.publishStoryUpdate(peer, story);
    }
    return story;
  }

  editStory(owner, storyId, {caption, entities, notify = true} = {}) {
    const {peer, record} = this.store(owner);
    const story = record.stories.find((s) => s.id === storyId);
    if(!story) {
      throw new Error(`Unknown story ${storyId}`);
    }
    if(caption !== undefined) story.caption = caption;
    if(entities !== undefined) story.entities = entities;
    story.pFlags.edited = true;
    if(notify) {
      this.publishStoryUpdate(peer, story);
    }
    return story;
  }

  deleteStory(owner, storyId, except) {
    const {peer, record} = this.store(owner);
    const idx = record.stories.findIndex((s) => s.id === storyId);
    if(idx === -1) {
      return false;
    }
    record.stories.splice(idx, 1);
    record.pinnedToTopIds = record.pinnedToTopIds.filter((pid) => pid !== storyId);
    for(const album of record.storyAlbums) {
      album.storyIds = album.storyIds.filter((aid) => aid !== storyId);
    }
    for(const accountId of this.world.accounts.keys()) {
      if(accountId !== except) {
        this.world.publish(accountId, {
          _: 'updateStory',
          peer,
          story: {_: 'storyItemDeleted', id: storyId}
        });
      }
    }
    return true;
  }

  publishStoryUpdate(ownerPeer, story, except) {
    for(const accountId of this.world.accounts.keys()) {
      if(accountId === except) continue;
      this.world.publish(accountId, {
        _: 'updateStory',
        peer: ownerPeer,
        story: this.storyView(accountId, ownerPeer, story, {allowSkipped: true})
      });
    }
  }

  addView(owner, storyId, viewerId, {reaction, date} = {}) {
    const {record} = this.store(owner);
    const viewedAt = date ?? ++this.world.now;
    let entry = record.storyViews.get(storyId);
    if(!entry) {
      entry = {views: [], forwardsCount: 0};
      record.storyViews.set(storyId, entry);
    }
    const existing = entry.views.find((v) => v.userId === viewerId);
    if(existing) {
      existing.date = viewedAt;
      if(reaction !== undefined) existing.reaction = reaction;
    } else {
      entry.views.push({userId: viewerId, date: viewedAt, ...(reaction && {reaction})});
    }
    if(reaction) {
      this.setReaction(owner, storyId, viewerId, reaction, {date: viewedAt, notify: false});
    }
  }

  setReaction(owner, storyId, viewerId, reaction, {date, notify = true} = {}) {
    const {peer, record} = this.store(owner);
    const list = record.storyReactions.get(storyId) || [];
    record.storyReactions.set(storyId, list);
    const view = record.storyViews.get(storyId)?.views.find(item => item.userId === viewerId);
    if(view) view.reaction = reaction._ === 'reactionEmpty' ? undefined : reaction;
    const idx = list.findIndex((item) => item.userId === viewerId);
    if(reaction._ === 'reactionEmpty') {
      if(idx !== -1) list.splice(idx, 1);
    } else if(idx !== -1) {
      list[idx] = {userId: viewerId, date: date ?? ++this.world.now, reaction};
    } else {
      list.push({userId: viewerId, date: date ?? ++this.world.now, reaction});
    }
    if(notify) {
      this.world.publish(viewerId, {
        _: 'updateSentStoryReaction',
        peer,
        story_id: storyId,
        reaction
      });
    }
  }

  addAlbum(owner, {title, storyIds = []} = {}) {
    const {record} = this.store(owner);
    const albumId = ++record.nextAlbumId;
    const firstStory = storyIds.map((id) => record.stories.find((s) => s.id === id)).find(Boolean);
    const iconPhoto = firstStory?.media?._ === 'messageMediaPhoto' ? firstStory.media.photo : undefined;
    const iconVideo = firstStory?.media?._ === 'messageMediaDocument' ? firstStory.media.document : undefined;
    const album = {
      album_id: albumId,
      title,
      storyIds: storyIds.slice(),
      ...(iconPhoto && {iconPhoto}),
      ...(iconVideo && {iconVideo})
    };
    record.storyAlbums.push(album);
    record.storyAlbumsHash += 1;
    return this.albumView(album);
  }

  albumView(album) {
    return {
      _: 'storyAlbum',
      pFlags: {},
      album_id: album.album_id,
      title: album.title,
      ...(album.iconPhoto && {icon_photo: album.iconPhoto}),
      ...(album.iconVideo && {icon_video: album.iconVideo})
    };
  }

  sendStoryMessage(fromUser, toTarget, storyOwner, storyId, {viaMention = false, caption} = {}) {
    const fromId = fromUser.id;
    const toPeer = peerUser(toTarget.id);
    const viewerId = toTarget.id;
    const {peer, record} = this.store(storyOwner);
    const story = record.stories.find((s) => s.id === storyId);
    const media = {
      _: 'messageMediaStory',
      pFlags: {...(viaMention && {via_mention: true})},
      peer,
      id: storyId,
      ...(story && {story: this.storyView(viewerId, peer, story)})
    };
    return this.world.send(fromId, toPeer, {media, text: caption ?? ''});
  }
}

export {privacyFlagsFromRules, toOutputPrivacyRules};
