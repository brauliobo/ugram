import {dialogsPage, messagesResult, orderedDialogPeers, samePeer, window} from './pages';
import {peerId, peerKey, peerUser} from '../world/entities';
import {destination, topicOf} from '../world/topics';
import {getPeerSettings} from '../world/contacts';
import {chargeStars} from '../world/reactions';
import {applyTodoMediaEdit} from '../world/polls';
import {paymentsWorld} from '../world/payments';
import {connectedBotPeerSettings} from '../world/settings';
import {adminRights, canAdminister, memberMay} from '../world/groups';

const SHORTCUT_RE = /^[a-zA-Z0-9_]{1,32}$/;

const MAX_LENGTH = 4096;

const docHas = (message, predicate) => message.media?._ === 'messageMediaDocument' &&
  message.media.document?.attributes?.some(predicate);
const isVideoDoc = (message) => docHas(message, (a) => a._ === 'documentAttributeVideo' && !a.pFlags?.round_message) &&
  !docHas(message, (a) => a._ === 'documentAttributeAnimated');
const isGifDoc = (message) => message.media?._ === 'messageMediaDocument' &&
  (docHas(message, (a) => a._ === 'documentAttributeAnimated') || message.media.document?.mime_type === 'image/gif');
const isRoundDoc = (message) => docHas(message, (a) => a._ === 'documentAttributeVideo' && a.pFlags?.round_message);
const isVoiceDoc = (message) => docHas(message, (a) => a._ === 'documentAttributeAudio' && a.pFlags?.voice);
const isMusicDoc = (message) => docHas(message, (a) => a._ === 'documentAttributeAudio' && !a.pFlags?.voice);
const isStickerDoc = (message) => docHas(message, (a) => a._ === 'documentAttributeSticker');

function quickReplyView(entry) {
  return {
    _: 'quickReply',
    shortcut_id: entry.shortcutId,
    shortcut: entry.shortcut,
    top_message: entry.messages[entry.messages.length - 1]?.id ?? 0,
    count: entry.messages.length
  };
}

const SEARCH_FILTERS = {
  inputMessagesFilterEmpty: () => true,
  inputMessagesFilterPinned: (message) => !!message.pinned,
  inputMessagesFilterPhotos: (message) => message.media?._ === 'messageMediaPhoto',
  inputMessagesFilterVideo: isVideoDoc,
  inputMessagesFilterPhotoVideo: (message) => message.media?._ === 'messageMediaPhoto' || isVideoDoc(message),
  inputMessagesFilterGif: isGifDoc,
  inputMessagesFilterVoice: isVoiceDoc,
  inputMessagesFilterMusic: isMusicDoc,
  inputMessagesFilterRoundVideo: isRoundDoc,
  inputMessagesFilterRoundVoice: (message) => isRoundDoc(message) || isVoiceDoc(message),
  inputMessagesFilterDocument: (message) => message.media?._ === 'messageMediaDocument' &&
    !isVideoDoc(message) && !isGifDoc(message) && !isRoundDoc(message) && !isVoiceDoc(message) && !isMusicDoc(message) && !isStickerDoc(message),
  inputMessagesFilterChatPhotos: (message) => message.action?._ === 'messageActionChatEditPhoto',
  inputMessagesFilterUrl: (message) => /https?:\/\//.test(message.message),
  inputMessagesFilterPhoneCalls: (message) => message.action?._ === 'messageActionPhoneCall'
};

/** Messages of the history a `MessagesFilter` selects; this server stores none of the other kinds. */
export function filtered(history, {_: type}) {
  const service = type === 'inputMessagesFilterPhoneCalls' || type === 'inputMessagesFilterChatPhotos';
  return history.filter((message) => (service || !message.action) && SEARCH_FILTERS[type]?.(message));
}

function peerOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error);
}

function textOf({error}, message) {
  if(!message.trim()) {
    throw error('MESSAGE_EMPTY');
  }
  if(message.length > MAX_LENGTH) {
    throw error('MESSAGE_TOO_LONG');
  }

  return message;
}

function affected({pts, ptsCount}) {
  return {_: 'messages.affectedMessages', pts, pts_count: ptsCount};
}

export default {
  'messages.getAllDrafts'(params, {world, me}) {
    const drafts = [...world.account(me).dialogs.values()].filter((dialog) => dialog.draft);
    const updates = drafts.map(({peer, draft}) => ({_: 'updateDraftMessage', peer, draft}));
    return {_: 'updates', updates, ...world.peersIn(me, updates), date: world.now, seq: 0};
  },

  'messages.saveDraft'(params, context) {
    context.world.saveDraft(context.me, peerOf(context, params.peer), params);
    return true;
  },

  'messages.receivedMessages'() {
    return [];
  },

  'messages.getDialogs'(params, context) {
    const {world, me, error} = context;
    const {folder_id = 0, offset_date, offset_peer, limit, pFlags} = params;
    let peers = orderedDialogPeers(world, me, folder_id)
    .filter((peer) => !pFlags?.exclude_pinned || !world.dialogState(me, peer).pinned);
    const count = peers.length;
    if(offset_peer._ !== 'inputPeerEmpty') {
      const offset = world.peerFromInput(me, offset_peer, error);
      peers = peers.slice(peers.findIndex((peer) => samePeer(peer, offset)) + 1);
    } else if(offset_date) {
      peers = peers.filter((peer) => !world.dialogState(me, peer).pinned && Math.max(world.history(me, peer)[0]?.date ?? 0, world.dialogState(me, peer).draft?.date ?? 0) < offset_date);
    }

    const page = dialogsPage(context, peers.slice(0, limit));
    return peers.length === count && count <= limit ?
      {_: 'messages.dialogs', ...page} :
      {_: 'messages.dialogsSlice', count, ...page};
  },

  'messages.getPinnedDialogs'({folder_id}, context) {
    const {world, me} = context;
    const peers = orderedDialogPeers(world, me, folder_id).filter((peer) => world.dialogState(me, peer).pinned);
    return {_: 'messages.peerDialogs', ...dialogsPage(context, peers), state: context.server.handlers['updates.getState']({}, context)};
  },

  'messages.getPeerDialogs'({peers}, context) {
    const requested = peers.map((input) => peerOf(context, input.peer));
    return {_: 'messages.peerDialogs', ...dialogsPage(context, requested), state: context.server.handlers['updates.getState']({}, context)};
  },

  'messages.getScheduledHistory'({peer}, context) {
    const target = peerOf(context, peer);
    const list = context.world.scheduledHistory(context.me, target);
    return messagesResult(context, target, list, list.length);
  },

  'messages.getScheduledMessages'({peer, id}, context) {
    const {world, me} = context;
    const target = peerOf(context, peer);
    const messages = world.scheduledHistory(me, target)
    .filter((message) => id.includes(message.id))
    .map((message) => world.messageView(me, message));
    return {_: 'messages.messages', messages, topics: [], ...world.peersIn(me, target, messages)};
  },

  'messages.sendScheduledMessages'({peer, id}, context) {
    const target = peerOf(context, peer);
    const updates = context.world.removeScheduled(context.me, target, id, context.error, true);
    return context.server.updates(context.me, updates);
  },

  'messages.deleteScheduledMessages'({peer, id}, context) {
    const target = peerOf(context, peer);
    const updates = context.world.removeScheduled(context.me, target, id, context.error, false);
    return context.server.updates(context.me, updates);
  },

  'messages.getPeerSettings'({peer}, context) {
    const target = peerOf(context, peer);
    const base = getPeerSettings(context.world, context.me, peerKey(target));
    const bot = connectedBotPeerSettings(context.world, context.me, target);
    const settings = {...base, ...bot, pFlags: {...base.pFlags, ...bot.pFlags}};
    return {_: 'messages.peerSettings', settings, ...context.world.peersIn(context.me, target)};
  },

  'messages.setTyping'(params, context) {
    peerOf(context, params.peer);
    return true;
  },

  'messages.getHistory'(params, context) {
    const peer = peerOf(context, params.peer);
    const history = context.world.history(context.me, peer);
    return messagesResult(context, peer, window(history, params), history.length);
  },

  'messages.search'(params, context) {
    const {world, me} = context;
    // The call history searches every private and basic group chat.
    const peer = params.peer._ === 'inputPeerEmpty' ? undefined : peerOf(context, params.peer);
    const fromPeer = params.from_id ? peerOf(context, params.from_id) : undefined;
    const fromId = fromPeer?.user_id ?? fromPeer?.chat_id ?? fromPeer?.channel_id;
    let history = peer ? world.history(me, peer) : world.account(me).messages.toSorted((a, b) => b.id - a.id);
    if(params.top_msg_id) {
      history = history.filter((message) => topicOf(message) === params.top_msg_id);
    }
    const found = filtered(history, params.filter)
    .filter((message) => (!fromId || message.fromId === fromId))
    .filter((message) => (!params.min_date || message.date >= params.min_date) && (!params.max_date || message.date <= params.max_date))
    .filter((message) => message.message.toLowerCase().includes(params.q.toLowerCase()));
    return messagesResult(context, peer, window(found, params), found.length);
  },

  'messages.getRecentLocations'({peer, limit}, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, peer, error);
    const active = world.history(me, target).filter(({media, date}) =>
      media?._ === 'messageMediaGeoLive' && date + media.period > world.now);
    return messagesResult(context, target, active.slice(0, limit), active.length);
  },

  'messages.searchSentMedia'({q, filter, limit}, context) {
    const {world, me} = context;
    const sent = world.dialogPeers(me).flatMap((peer) => world.history(me, peer))
    .filter((message) => message.fromId === me && message.message.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.date - a.date);
    const found = filtered(sent, filter);
    return messagesResult(context, undefined, found.slice(0, limit), found.length);
  },

  'messages.searchGlobal'(params, context) {
    const {world, me} = context;
    const pFlags = params.pFlags || {};
    const q = (params.q || '').toLowerCase();
    let all = [];
    for(const peer of world.dialogPeers(me)) {
      if(params.folder_id !== undefined && world.dialogState(me, peer).folderId !== params.folder_id) {
        continue;
      }
      if(pFlags.users_only || pFlags.groups_only || pFlags.broadcasts_only) {
        const isUser = peer._ === 'peerUser';
        const chat = isUser ? undefined : world.chats.get(peer.channel_id ?? peer.chat_id);
        const isBroadcast = chat?.kind === 'channel';
        const isGroup = !isUser && !isBroadcast;
        if(!(isUser && pFlags.users_only) && !(isGroup && pFlags.groups_only) && !(isBroadcast && pFlags.broadcasts_only)) {
          continue;
        }
      }
      all.push(...world.history(me, peer));
    }
    all.sort((a, b) => (b.date - a.date) || (b.uid - a.uid));
    if(params.min_date) {
      all = all.filter((message) => message.date >= params.min_date);
    }
    if(params.max_date) {
      all = all.filter((message) => message.date <= params.max_date);
    }
    let found = filtered(all, params.filter);
    if(q) {
      found = found.filter((message) => message.message.toLowerCase().includes(q));
    }
    const offsetRate = params.offset_rate || 0;
    const offsetId = params.offset_id || 0;
    const offsetPeer = params.offset_peer;
    let start = 0;
    if(offsetRate || offsetId) {
      start = found.findIndex((message) => {
        if(offsetRate && message.date < offsetRate) return true;
        if(offsetId && (!offsetRate || message.date === offsetRate)) {
          const sameOffsetPeer = !offsetPeer || offsetPeer._ === 'inputPeerEmpty' ||
            samePeer(message.peer, peerOf(context, offsetPeer));
          return sameOffsetPeer && message.id < offsetId;
        }
        return false;
      });
      start = start === -1 ? found.length : start;
    }
    const page = found.slice(start, start + (params.limit || 20));
    const result = messagesResult(context, undefined, page, found.length);
    if(result._ === 'messages.messagesSlice' && page.length) {
      result.next_rate = page[page.length - 1].date;
    }
    return result;
  },

  'messages.getSearchCounters'({peer, filters}, context) {
    const history = context.world.history(context.me, peerOf(context, peer));
    return filters.map((filter) => ({_: 'messages.searchCounter', pFlags: {}, filter, count: filtered(history, filter).length}));
  },

  'messages.getMessages'({id}, {world, me}) {
    const messages = world.account(me).messages
    .filter((message) => id.some((input) => input.id === message.id))
    .map((message) => world.messageView(me, message));
    return {_: 'messages.messages', messages, topics: [], ...world.peersIn(me, messages)};
  },

  'messages.sendMessage'(params, context) {
    const {world, me, server, error} = context;
    if(params.quick_reply_shortcut) {
      const account = world.account(me);
      account.quickReplies ??= [];
      const qrs = account.quickReplies;
      let isNew = false;
      let entry;
      if(params.quick_reply_shortcut._ === 'inputQuickReplyShortcutId') {
        entry = qrs.find((item) => item.shortcutId === params.quick_reply_shortcut.shortcut_id);
        if(!entry) {
          throw error('SHORTCUT_INVALID');
        }
      } else {
        const name = String(params.quick_reply_shortcut.shortcut || '');
        if(!SHORTCUT_RE.test(name)) {
          throw error('SHORTCUT_INVALID');
        }
        entry = qrs.find((item) => item.shortcut.toLowerCase() === name.toLowerCase());
        if(!entry) {
          isNew = true;
          const nextId = qrs.reduce((max, item) => Math.max(max, item.shortcutId), 0) + 1;
          entry = {
            shortcutId: nextId,
            shortcut: name,
            messages: []
          };
          qrs.push(entry);
        }
      }
      const msgId = ++account.nextMessageId;
      const msg = {
        _: 'message',
        pFlags: {out: true},
        id: msgId,
        peer_id: {_: 'peerUser', user_id: me},
        date: world.now,
        message: textOf(context, params.message),
        ...(params.entities?.length && {entities: params.entities}),
        quick_reply_shortcut_id: entry.shortcutId
      };
      entry.messages.push(msg);
      const updates = [
        ...(params.random_id !== undefined ? [{_: 'updateMessageID', id: msgId, random_id: params.random_id}] : []),
        ...(isNew ? [{_: 'updateNewQuickReply', quick_reply: quickReplyView(entry)}] : []),
        {_: 'updateQuickReplyMessage', message: msg}
      ];
      updates.forEach((update) => world.publish(me, update));
      return server.updates(me, updates);
    }
    const peer = peerOf(context, params.peer);
    if(peer._ === 'peerUser' && peer.user_id !== me) {
      const requiredStars = world.users.get(peer.user_id)?.sendPaidMessagesStars ?? 0;
      if(requiredStars > 0) {
        if((params.allow_paid_stars ?? 0) < requiredStars) {
          throw error(`ALLOW_PAYMENT_REQUIRED_${requiredStars}`);
        }
        chargeStars(world, me, requiredStars, error);
      }
    }
    if(params.suggested_post?.price?._ === 'starsAmount' && BigInt(params.suggested_post.price.amount || 0) > 0n) {
      const ledger = paymentsWorld(world).ledger(me);
      if(ledger.starsBalance < BigInt(params.suggested_post.price.amount)) {
        throw error('BALANCE_TOO_LOW');
      }
    }
    const chat = world.isChannel(peer) ? world.chats.get(peer.channel_id) : undefined;
    const dest = destination(world, me, peer, params.reply_to);
    const savedPeerId = dest.savedPeerId || (chat?.kind === 'monoforum' ? world.peerFromInput(me, {_: 'inputPeerSelf'}, error) : undefined);
    const suggestedPost = params.suggested_post ? {
      _: 'suggestedPost',
      pFlags: {},
      ...(params.suggested_post.price && {price: params.suggested_post.price}),
      ...(params.suggested_post.schedule_date && {schedule_date: params.suggested_post.schedule_date})
    } : undefined;
    const content = {
      text: textOf(context, params.message),
      entities: params.entities,
      ...dest,
      savedPeerId,
      suggestedPost,
      effect: params.effect,
      silent: !!params.pFlags?.silent
    };
    if(params.pFlags?.clear_draft) world.saveDraft(me, peer, {});
    if(params.schedule_date) {
      const scheduled = world.schedule(me, peer, {
        ...content,
        scheduleDate: params.schedule_date,
        repeatPeriod: params.schedule_repeat_period
      });
      return server.updates(me, [
        {_: 'updateMessageID', id: scheduled.id, random_id: params.random_id},
        {_: 'updateNewScheduledMessage', message: scheduled}
      ]);
    }
    const sent = world.send(me, peer, content);
    const message = world.messageView(me, sent.message);
    if(world.isChannel(peer) || params.effect !== undefined) {
      const update = {
        _: world.isChannel(peer) ? 'updateNewChannelMessage' : 'updateNewMessage',
        message: sent.message,
        pts: sent.pts,
        pts_count: 1
      };
      return server.updates(me, [{_: 'updateMessageID', id: message.id, random_id: params.random_id}, update]);
    }

    return {
      _: 'updateShortSentMessage',
      pFlags: {out: true},
      id: message.id,
      pts: sent.pts,
      pts_count: 1,
      date: message.date,
      ...(message.entities && {entities: message.entities}),
      ...(message.ttl_period && {ttl_period: message.ttl_period})
    };
  },

  'messages.reportMessagesDelivery'({peer, id}, context) {
    const target = peerOf(context, peer);
    for(const mid of id) {
      const message = context.world.message(context.me, target, mid);
      message.delivered = true;
      delete message.reportDeliveryUntil;
    }
    return true;
  },

  'messages.editMessage'(params, context) {
    const {world, me, server, error} = context;
    const peer = peerOf(context, params.peer);
    if(params.schedule_date) {
      const scheduledMsg = world.scheduledMessage(me, peer, params.id);
      if(!scheduledMsg) throw error('MESSAGE_ID_INVALID');
      const text = textOf(context, params.message ?? scheduledMsg.message);
      const edited = world.editScheduled(me, scheduledMsg, {
        text,
        entities: params.entities,
        scheduleDate: params.schedule_date,
        scheduleRepeatPeriod: params.schedule_repeat_period
      });
      return server.updates(me, [{_: 'updateNewScheduledMessage', message: edited}]);
    }
    const message = world.message(me, peer, params.id);
    if(!message) {
      throw error('MESSAGE_ID_INVALID');
    }
    if(message.fromId !== me) {
      throw error('MESSAGE_AUTHOR_REQUIRED');
    }

    const text = params.media ? (params.message ?? message.message) : textOf(context, params.message ?? message.message);
    let editedMedia;
    if(params.rich_message) {
      const richMessage = {_: 'richMessage', pFlags: {}, blocks: params.rich_message.blocks, photos: [], documents: []};
      const edited = world.updateMessage(me, peer, message, {message: text, richMessage, editDate: ++world.now});
      return server.updates(me, [{_: 'updateEditMessage', message: edited.message, pts: edited.pts, pts_count: 1}]);
    }
    if(params.media) {
      editedMedia = applyTodoMediaEdit(world, me, message, params.media);
    } else if(text === message.message && JSON.stringify(params.entities) === JSON.stringify(message.entities)) {
      throw error('MESSAGE_NOT_MODIFIED');
    }

    const edited = world.edit(me, peer, params.id, {text, entities: params.entities, ...(editedMedia && {media: editedMedia})});
    const type = world.isChannel(peer) ? 'updateEditChannelMessage' : 'updateEditMessage';
    return server.updates(me, [{_: type, message: edited.message, pts: edited.pts, pts_count: 1}]);
  },

  'messages.deleteMessages'({id, pFlags}, {world, me}) {
    return affected(world.delete(me, id, !!pFlags?.revoke));
  },

  'messages.forwardMessages'(params, context) {
    const {world, me, server, error} = context;
    const {from_peer, to_peer, id, random_id, top_msg_id, reply_to, pFlags} = params;
    const fromPeer = peerOf(context, from_peer);
    const toPeer = peerOf(context, to_peer);

    const fromChat = fromPeer._ !== 'peerUser' ? world.chats.get(peerId(fromPeer)) : undefined;
    if(fromChat?.noforwards) {
      throw error('CHAT_FORWARDS_RESTRICTED');
    }

    const toChat = toPeer._ !== 'peerUser' ? world.chats.get(peerId(toPeer)) : undefined;
    if(toChat) {
      const canWrite = toChat.kind === 'channel' ?
        canAdminister(toChat, me, 'post_messages') :
        (toChat.creatorId === me || !!adminRights(toChat, me) || memberMay(toChat, me, 'send_messages'));
      if(!canWrite) {
        throw error('CHAT_WRITE_FORBIDDEN');
      }
    }

    const dest = top_msg_id ? {topicId: top_msg_id} : destination(world, me, toPeer, reply_to);
    const dropAuthor = !!pFlags?.drop_author;
    const dropCaptions = !!pFlags?.drop_media_captions;
    const updates = [];
    const sources = id.map((msgId) => {
      const source = world.message(me, fromPeer, msgId);
      if(!source) {
        throw error('MESSAGE_ID_INVALID');
      }
      if(source.noforwards) {
        throw error('CHAT_FORWARDS_RESTRICTED');
      }
      return source;
    });
    sources.forEach((source, idx) => {
      let fwdFrom;
      if(!dropAuthor) {
        fwdFrom = source.post ?
          {_: 'messageFwdHeader', pFlags: {}, from_id: fromPeer, channel_post: source.id, date: source.date} :
          {_: 'messageFwdHeader', pFlags: {}, from_id: peerUser(source.fromId), date: source.date};
      }
      const text = dropCaptions && source.media ? '' : source.message;
      const entities = dropCaptions && source.media ? undefined : source.entities;
      const sent = world.send(me, toPeer, {
        text,
        entities,
        media: source.media,
        fwdFrom,
        ...dest
      });
      const updateType = world.isChannel(toPeer) ? 'updateNewChannelMessage' : 'updateNewMessage';
      updates.push(
        {_: 'updateMessageID', id: sent.message.id, random_id: random_id[idx]},
        {_: updateType, message: sent.message, pts: sent.pts, pts_count: 1}
      );
    });
    return server.updates(me, updates);
  },

  'messages.deleteHistory'({peer, pFlags}, context) {
    const result = context.world.deleteHistory(context.me, peerOf(context, peer), {
      revoke: !!pFlags?.revoke,
      justClear: !!pFlags?.just_clear
    });
    return {_: 'messages.affectedHistory', pts: result.pts, pts_count: result.ptsCount, offset: 0};
  },

  'messages.readHistory'({peer, max_id}, context) {
    return affected(context.world.read(context.me, peerOf(context, peer), max_id));
  },

  'messages.getMessagesViews'({peer, id, increment}, context) {
    const target = peerOf(context, peer);
    const views = id.map((msgId) => {
      const msg = context.world.message(context.me, target, msgId);
      if(!msg?.post) return {_: 'messageViews', pFlags: {}};
      const count = msg.views = (msg.views ?? 1) + (increment ? 1 : 0);
      return {_: 'messageViews', pFlags: {}, views: count, forwards: msg.forwards ?? 0};
    });
    return {_: 'messages.messageViews', views, chats: [], users: []};
  },

  'messages.getInlineBotResults'({bot, peer, query, offset}, {world, me, error}) {
    const botPeer = world.peerFromInput(me, bot, error);
    if(peer && peer._ !== 'inputPeerEmpty') {
      world.peerFromInput(me, peer, error);
    }
    const page = world.inlineBotResults({
      botId: botPeer.user_id,
      query,
      offset,
      me
    });
    const {results} = page;
    const queryId = (world._nextInlineQueryId = (world._nextInlineQueryId ?? 0) + 1);
    (world._inlineQueries ??= new Map()).set(String(queryId), {me, botId: botPeer.user_id, results});
    return {
      _: 'messages.botResults',
      pFlags: {gallery: !!page.gallery},
      query_id: queryId,
      ...(page.nextOffset ? {next_offset: page.nextOffset} : {}),
      results,
      cache_time: 60,
      users: [world.userView(me, botPeer.user_id)]
    };
  },

  'messages.getSponsoredMessages'({peer}, context) {
    const target = peerOf(context, peer);
    const sponsored = target._ === 'peerChannel' && context.world.chats.get(target.channel_id)?.sponsoredMessages;
    if(sponsored?.length) {
      return {
        _: 'messages.sponsoredMessages',
        pFlags: {},
        messages: sponsored,
        chats: [],
        users: []
      };
    }
    return {_: 'messages.sponsoredMessagesEmpty', pFlags: {}};
  },

  'messages.viewSponsoredMessage'() {
    return true;
  },

  'messages.clickSponsoredMessage'() {
    return true;
  },

  'messages.getCommonChats'({user_id, max_id = 0, limit = 100}, {world, me, error}) {
    const targetUserId = world.peerFromInput(me, user_id, error).user_id;
    const common = world.commonChats(me, targetUserId);
    const chats = common
      .filter((chat) => !max_id || chat.id < max_id)
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map((chat) => world.chatView(me, chat.id));
    return common.length > chats.length ?
      {_: 'messages.chatsSlice', count: common.length, chats} :
      {_: 'messages.chats', chats};
  },

  'messages.getQuickReplies'(params, {world, me}) {
    const account = world.account(me);
    const list = account.quickReplies || [];
    return {
      _: 'messages.quickReplies',
      quick_replies: list.map(quickReplyView),
      messages: list.flatMap((entry) => entry.messages),
      chats: [],
      users: []
    };
  },

  'messages.checkQuickReplyShortcut'({shortcut}, {world, me, error}) {
    const name = String(shortcut || '');
    if(!SHORTCUT_RE.test(name)) {
      throw error('SHORTCUT_INVALID');
    }
    const list = world.account(me).quickReplies || [];
    return !list.some((entry) => entry.shortcut.toLowerCase() === name.toLowerCase());
  },

  'messages.editQuickReplyShortcut'({shortcut_id, shortcut}, {world, me, error}) {
    const name = String(shortcut || '');
    if(!SHORTCUT_RE.test(name)) {
      throw error('SHORTCUT_INVALID');
    }
    const list = world.account(me).quickReplies || [];
    const entry = list.find((item) => item.shortcutId === shortcut_id);
    if(!entry) {
      throw error('SHORTCUT_ID_INVALID');
    }
    entry.shortcut = name;
    world.publish(me, {_: 'updateNewQuickReply', quick_reply: quickReplyView(entry)});
    return true;
  },

  'messages.deleteQuickReplyShortcut'({shortcut_id}, {world, me, error}) {
    const account = world.account(me);
    const list = account.quickReplies || [];
    const idx = list.findIndex((item) => item.shortcutId === shortcut_id);
    if(idx === -1) {
      throw error('SHORTCUT_ID_INVALID');
    }
    list.splice(idx, 1);
    world.publish(me, {_: 'updateDeleteQuickReply', shortcut_id});
    return true;
  },

  'messages.deleteQuickReplyMessages'({shortcut_id, id}, {world, me, server, error}) {
    const account = world.account(me);
    const entry = (account.quickReplies || []).find((item) => item.shortcutId === shortcut_id);
    if(!entry) {
      throw error('SHORTCUT_INVALID');
    }
    const deletedSet = new Set(id || []);
    entry.messages = entry.messages.filter((msg) => !deletedSet.has(msg.id));
    const upd = {_: 'updateDeleteQuickReplyMessages', shortcut_id, messages: id || []};
    world.publish(me, upd);
    return server.updates(me, [upd]);
  },

  'messages.reorderQuickReplies'({order}, {world, me, error}) {
    const account = world.account(me);
    const list = account.quickReplies || [];
    const byId = new Map(list.map((item) => [item.shortcutId, item]));
    if(order.length !== byId.size || order.some((id) => !byId.has(id))) {
      throw error('SHORTCUT_ID_INVALID');
    }
    account.quickReplies = order.map((id) => byId.get(id));
    world.publish(me, {_: 'updateQuickReplies', quick_replies: account.quickReplies.map(quickReplyView)});
    return true;
  },

  'messages.getQuickReplyMessages'({shortcut_id, id}, {world, me, error}) {
    const entry = (world.account(me).quickReplies || []).find((item) => item.shortcutId === shortcut_id);
    if(!entry) {
      throw error('SHORTCUT_ID_INVALID');
    }
    const idFilter = id?.length ? new Set(id) : null;
    const messages = idFilter ? entry.messages.filter((msg) => idFilter.has(msg.id)) : entry.messages;
    return {
      _: 'messages.messages',
      messages,
      topics: [],
      chats: [],
      users: []
    };
  },

  'messages.sendQuickReplyMessages'({peer, shortcut_id, id, random_id}, context) {
    const {world, me, server, error} = context;
    const target = peerOf(context, peer);
    const entry = (world.account(me).quickReplies || []).find((item) => item.shortcutId === shortcut_id);
    if(!entry) {
      throw error('SHORTCUT_ID_INVALID');
    }
    const idFilter = id?.length ? new Set(id) : null;
    const toSend = idFilter ? entry.messages.filter((msg) => idFilter.has(msg.id)) : entry.messages;
    const updates = [];
    toSend.forEach((msg, idx) => {
      const sent = world.send(me, target, {text: msg.message, entities: msg.entities});
      if(random_id?.[idx] !== undefined) {
        updates.push({_: 'updateMessageID', id: sent.message.id, random_id: random_id[idx]});
      }
      updates.push({_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1});
    });
    return server.updates(me, updates);
  },

  'messages.requestChatJoinWebView'({query_id}, {world, me, error}) {
    const entry = world.joinQueries?.get(String(query_id));
    if(!entry || entry.userId !== me) {
      throw error('QUERY_ID_INVALID');
    }
    return {
      _: 'webViewResultUrl',
      pFlags: {},
      query_id: String(query_id),
      url: 'https://guard.example/join'
    };
  },

  'messages.getOutboxReadDate'({peer, msg_id}, context) {
    const {world, me, error} = context;
    const target = peerOf(context, peer);
    const message = world.message(me, target, msg_id);
    if(!message) {
      throw error('MESSAGE_ID_INVALID');
    }
    if(world.now - message.date > 604800) {
      throw error('MESSAGE_TOO_OLD');
    }
    if(target._ !== 'peerUser') throw error('PEER_ID_INVALID');
    const copy = world.account(target.user_id).messages.find((item) => item.uid === message.uid);
    if(!copy?.readDate) throw error('USER_PRIVACY_RESTRICTED');
    return {_: 'outboxReadDate', date: copy.readDate};
  },

  'messages.report'({peer, id, option, message}, context) {
    const target = peerOf(context, peer);
    const {world, me, error} = context;
    if(id.some((mid) => !world.message(me, target, mid))) throw error('MESSAGE_ID_INVALID');
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const chosen = decoder.decode(option);
    if(!chosen) {
      return {
        _: 'reportResultChooseOption',
        title: 'Report',
        options: [
          {_: 'messageReportOption', text: 'Spam', option: encoder.encode('spam')},
          {_: 'messageReportOption', text: 'Violence', option: encoder.encode('violence')}
        ]
      };
    }
    if(!['spam', 'violence', 'spam-comment'].includes(chosen)) throw error('OPTION_INVALID');
    if(chosen === 'spam') {
      return {
        _: 'reportResultAddComment',
        pFlags: {optional: true},
        option: encoder.encode('spam-comment')
      };
    }
    world.account(me).reports.push({peer: target, id, reason: chosen === 'spam-comment' ? 'spam' : chosen, message});
    return {_: 'reportResultReported'};
  },

  'messages.reportSpam'({peer}, context) {
    const target = peerOf(context, peer);
    context.world.account(context.me).reports.push({peer: target, reason: 'spam'});
    return true;
  },

  'messages.getFactCheck'({peer, msg_id}, context) {
    const {world, me, error} = context;
    const target = peerOf(context, peer);
    return msg_id.map((id) => {
      const msg = world.message(me, target, id);
      if(!msg) throw error('MESSAGE_ID_INVALID');
      return msg.factcheck ?? {_: 'factCheck', pFlags: {}, hash: 0};
    });
  },

  'messages.editFactCheck': updateFactCheck,
  'messages.deleteFactCheck': updateFactCheck
};

function updateFactCheck({peer, msg_id, text}, context) {
  const {world, me, server, error} = context;
  const target = peerOf(context, peer);
  const msg = world.message(me, target, msg_id);
  if(!msg) throw error('MESSAGE_ID_INVALID');
  const factcheck = text && {_: 'factCheck', pFlags: {}, country: 'US', text, hash: ++world.now};
  const {message, pts} = world.updateMessage(me, target, msg, {factcheck, deferFactCheck: false});
  const type = world.isChannel(target) ? 'updateEditChannelMessage' : 'updateEditMessage';
  return server.updates(me, [{_: type, message, pts, pts_count: 1}]);
}
