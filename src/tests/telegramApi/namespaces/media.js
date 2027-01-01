import {destination} from '../world/topics';
import {sendPollOrTodoMedia} from '../world/polls';
import {mediaOf} from '../world/media';
import {readMessageReactions} from '../world/reactions';
import {sniffImageDimensions} from '../world/mediaBytes';

const MAX_CAPTION = 1024;

function peerOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error);
}

function captionOf({error}, text = '') {
  if(text.length > MAX_CAPTION) {
    throw error('MEDIA_CAPTION_TOO_LONG');
  }
  return text;
}

export default {
  'messages.getEmojiGameInfo'(_, {world, me}) {
    return world.users.get(me).diceGame || {_: 'messages.emojiGameUnavailable'};
  },

  'messages.uploadMedia'(params, context) {
    peerOf(context, params.peer);
    return mediaOf(context.world).materializeInputMedia(context.me, params.media, context.error);
  },

  'messages.sendMedia'(params, context) {
    const pollOrTodo = sendPollOrTodoMedia(params, context);
    if(pollOrTodo) return pollOrTodo;
    const {world, me, server, error} = context;
    const peer = peerOf(context, params.peer);
    const store = mediaOf(world);
    const media = store.materializeInputMedia(me, params.media, error);
    const text = captionOf(context, params.message);
    const sent = world.send(me, peer, {
      text,
      entities: params.entities,
      media,
      ...(params.effect !== undefined && {effect: String(params.effect)}),
      ...destination(world, me, peer, params.reply_to)
    });
    params.pFlags?.clear_draft && world.saveDraft(me, peer, {});
    const updateType = world.isChannel(peer) ? 'updateNewChannelMessage' : 'updateNewMessage';
    return server.updates(me, [
      {_: 'updateMessageID', id: sent.message.id, random_id: params.random_id},
      {_: updateType, message: sent.message, pts: sent.pts, pts_count: 1}
    ]);
  },

  'messages.sendMultiMedia'(params, context) {
    const {world, me, server, error} = context;
    const peer = peerOf(context, params.peer);
    const items = params.multi_media || [];
    if(!items.length || items.length > 10) {
      throw error('GROUPED_MEDIA_INVALID');
    }
    const store = mediaOf(world);
    const groupedId = String(world.nextUid++);
    const dest = destination(world, me, peer, params.reply_to);
    const updateType = world.isChannel(peer) ? 'updateNewChannelMessage' : 'updateNewMessage';
    const updates = [];
    for(const item of items) {
      const media = store.materializeInputMedia(me, item.media, error);
      const text = captionOf(context, item.message);
      const sent = world.send(me, peer, {
        text,
        entities: item.entities,
        media,
        groupedId,
        ...dest
      });
      updates.push(
        {_: 'updateMessageID', id: sent.message.id, random_id: item.random_id},
        {_: updateType, message: sent.message, pts: sent.pts, pts_count: 1}
      );
    }
    params.pFlags?.clear_draft && world.saveDraft(me, peer, {});
    return server.updates(me, updates);
  },

  'messages.readMessageContents'({id}, {world, me}) {
    const account = world.account(me);
    const readIds = [];
    for(const message of account.messages) {
      if(!id.includes(message.id)) continue;
      const reactionsRead = readMessageReactions(world, me, message);
      if(message.mediaUnread || reactionsRead) {
        message.mediaUnread = false;
        readIds.push(message.id);
      }
    }
    if(readIds.length) {
      account.pts += 1;
    }
    return {_: 'messages.affectedMessages', pts: account.pts, pts_count: readIds.length ? 1 : 0};
  },

  'channels.readMessageContents'({channel, id}, {world, me, error}) {
    const target = world.peerFromInput(me, channel, error);
    const chat = world.chats.get(target.channel_id);
    if(!chat) {
      throw error('CHANNEL_INVALID');
    }
    for(const message of chat.messages) {
      if(!id.includes(message.id)) continue;
      readMessageReactions(world, me, message);
      message.mediaUnread = false;
    }
    return true;
  },

  'messages.reportMusicListen'({id}, {world, error}) {
    const store = mediaOf(world);
    const record = store.documents.get(String(id?.id));
    if(!record || String(record.access_hash) !== String(id?.access_hash)) {
      throw error('DOCUMENT_INVALID');
    }
    return true;
  },

  'messages.getExtendedMedia'({peer, id}, context) {
    const {world, me, server} = context;
    const target = peerOf(context, peer);
    const updates = id
    .map((msgId) => world.message(me, target, msgId))
    .filter((m) => m?.media?._ === 'messageMediaPaidMedia')
    .map((m) => ({_: 'updateMessageExtendedMedia', peer: target, msg_id: m.id, extended_media: m.media.extended_media}));
    return server.updates(me, updates);
  },

  'photos.getUserPhotos'({user_id, offset = 0, max_id = '0', limit = 20}, {world, me, error}) {
    const targetId = world.peerFromInput(me, user_id, error).user_id;
    const user = world.users.get(targetId);
    const all = user?.photos || [];
    let start = offset;
    if(String(max_id) !== '0') {
      const idx = all.findIndex((p) => String(p.id) === String(max_id));
      start = idx >= 0 ? idx + 1 : all.length;
    }
    const photos = all.slice(start, start + limit);
    return {
      _: photos.length === all.length && start === 0 ? 'photos.photos' : 'photos.photosSlice',
      ...(photos.length !== all.length || start > 0 ? {count: all.length} : {}),
      photos,
      users: [world.userView(me, targetId)]
    };
  },

  'photos.updateProfilePhoto'({id, pFlags}, {world, me, error}) {
    const user = world.users.get(me);
    const store = mediaOf(world);
    if(id?._ === 'inputPhotoEmpty') {
      if(pFlags?.fallback) {
        delete user.fallbackPhoto;
      } else {
        user.photo = undefined;
      }
      world.publish(me, {_: 'updateUser', user_id: me});
      return {_: 'photos.photo', photo: {_: 'photoEmpty', id: 0}, users: [world.userView(me, me)]};
    }
    const record = store.photos.get(String(id?.id));
    if(!record || String(record.access_hash) !== String(id?.access_hash)) {
      throw error('PHOTO_ID_INVALID');
    }
    store.checkReference(record, id.file_reference, error);
    if(pFlags?.fallback) {
      user.fallbackPhoto = record.meta;
      world.publish(me, {_: 'updateUser', user_id: me});
      return {_: 'photos.photo', photo: record.meta, users: [world.userView(me, me)]};
    }
    user.photos ??= [];
    const idx = user.photos.findIndex((p) => String(p.id) === record.id);
    if(idx > 0) {
      user.photos.splice(idx, 1);
      user.photos.unshift(record.meta);
    } else if(idx === -1) {
      user.photos.unshift(record.meta);
    }
    user.photo = record.meta;
    world.publish(me, {_: 'updateUser', user_id: me});
    return {_: 'photos.photo', photo: record.meta, users: [world.userView(me, me)]};
  },

  'photos.deletePhotos'({id}, {world, me, error}) {
    const user = world.users.get(me);
    const store = mediaOf(world);
    const deleted = [];
    for(const input of id) {
      const record = store.photos.get(String(input?.id));
      if(!record || String(record.access_hash) !== String(input?.access_hash)) {
        throw error('PHOTO_ID_INVALID');
      }
      deleted.push(record.id);
      if(user.photos) {
        user.photos = user.photos.filter((p) => String(p.id) !== record.id);
      }
    }
    user.photo = user.photos?.[0];
    return deleted;
  },

  'photos.uploadProfilePhoto'({file, video, video_start_ts, bot, pFlags}, {world, me, error}) {
    const targetId = bot ? world.peerFromInput(me, bot, error).user_id : me;
    const user = world.users.get(targetId);
    const store = mediaOf(world);
    const bytes = file ? store.assembleUpload(me, file, error) : undefined;
    const videoBytes = video ? store.assembleUpload(me, video, error) : undefined;
    const dims = sniffImageDimensions(bytes) ?? {w: 160, h: 160};
    const photo = store.avatar({
      width: dims.w,
      height: dims.h,
      bytes,
      animated: videoBytes || false,
      videoStartTs: video_start_ts ?? 0
    });
    if(pFlags?.fallback) {
      user.fallbackPhoto = photo;
    } else {
      store.setUserPhoto(user, photo);
    }
    world.publish(me, {_: 'updateUser', user_id: targetId});
    return {_: 'photos.photo', photo, users: [world.userView(me, targetId)]};
  }
};
