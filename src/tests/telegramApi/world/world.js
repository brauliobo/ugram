import {repliesView} from './discussions';
import {Entities, peerChannel, peerChat, peerId, peerKey, peerUser} from './entities';
import {StoriesWorld} from './stories';
import {Files} from './files';
import {stickersOf} from './stickers';
import {replyHeaderView} from './topics';
import {groupView} from './groups';
import {reactionsView, unreadReactionsCount} from './reactions';
import {pollMediaView} from './polls';

/**
 * The account state of the whole network: entities, per-account message boxes for private
 * chats and basic groups, shared boxes for channels, and the pts of each. Commands change
 * it and publish the updates the affected accounts would receive.
 */
export class World extends Entities {
  translations = new Map();
  transcripts = new Map();
  now = Math.floor(Date.now() / 1000) - 3600;
  effects = {_: 'messages.availableEffects', hash: 1, effects: [], documents: []};
  accounts = new Map();
  asyncGraphs = new Map();
  nextUid = 1;
  publish = () => {};
  files = new Files(this);
  stories = new StoriesWorld(this);
  /** What Telegram offers to greet someone with in a new chat. */
  greetingStickers = [this.files.sticker('👋')];

  get stickers() {
    return stickersOf(this);
  }

  account(userId) {
    let account = this.accounts.get(userId);
    if(!account) {
      account = {pts: 1, nextMessageId: 1, nextScheduledId: 1, messages: [], scheduled: [], reports: [], log: [], dialogs: new Map(), pinnedOrders: new Map()};
      this.accounts.set(userId, account);
    }
    return account;
  }

  chatView(viewerId, id) {
    return groupView(this, viewerId, this.chats.get(id), super.chatView(viewerId, id));
  }

  addUser(options) {
    const user = super.addUser(options);
    this.account(user.id);
    return user;
  }

  addGroup(options) {
    const chat = this.addChat('group', options);
    this.send(options.creator.id, chat.peer, {action: {_: 'messageActionChatCreate', title: chat.title, users: [...chat.members]}});
    return chat;
  }

  addChannel(options) {
    return this.createChannel('channel', options);
  }

  addSupergroup(options) {
    return this.createChannel('supergroup', options);
  }

  addCommunity(options) {
    const community = this.addChat('community', options);
    community.collapsedInDialogs = options.collapsedInDialogs !== false;
    community.linkedPeers = (options.linkedPeers || []).map((item) => {
      if(item._ === 'communityPeer') {
        return item;
      }
      return {
        _: 'communityPeer',
        pFlags: {...(item.canViewHistory && {can_view_history: true})},
        ...(item.visible !== undefined && {visible: item.visible}),
        peer: item.peer
      };
    });
    for(const item of community.linkedPeers) {
      if(item.peer?._ === 'peerChannel') {
        const linked = this.chats.get(item.peer.channel_id);
        if(linked) linked.linkedCommunityId = community.id;
      } else if(item.peer?._ === 'peerUser') {
        const linkedUser = this.users.get(item.peer.user_id);
        if(linkedUser) linkedUser.linkedCommunityId = community.id;
      }
    }
    return community;
  }

  createChannel(kind, options) {
    const chat = this.addChat(kind, options);
    this.send(options.creator.id, chat.peer, {action: {_: 'messageActionChannelCreate', title: chat.title}});
    return chat;
  }

  isChannel(peer) {
    return peer._ === 'peerChannel';
  }

  dialogState(userId, peer) {
    const {dialogs} = this.account(userId);
    let state = dialogs.get(peerKey(peer));
    if(!state) {
      state = {peer, readInbox: 0, readOutbox: 0, pinned: false, unreadMark: false, folderId: 0};
      dialogs.set(peerKey(peer), state);
    }
    return state;
  }

  /** Newest first, as `userId` sees the peer. */
  history(userId, peer) {
    const messages = this.isChannel(peer) ?
      this.chats.get(peer.channel_id).messages :
      this.account(userId).messages.filter((message) => peerKey(message.peer) === peerKey(peer));
    return messages.slice().sort((a, b) => b.id - a.id);
  }

  message(userId, peer, id) {
    return this.history(userId, peer).find((message) => message.id === id);
  }

  unread(userId, peer) {
    const {readInbox} = this.dialogState(userId, peer);
    return this.history(userId, peer).filter((message) => message.id > readInbox && message.fromId !== userId && !message.action);
  }

  /** The account that receives a copy of a private or basic group message, with its peer for it. */
  recipients(fromId, peer) {
    if(peer._ === 'peerChat') {
      return [...this.chats.get(peer.chat_id).members].map((userId) => [userId, peer]);
    }

    const to = peer.user_id;
    return to === fromId ? [[fromId, peer]] : [[fromId, peer], [to, peerUser(fromId)]];
  }

  replyHeader(userId, peer, replyToId) {
    const replied = this.message(userId, peer, replyToId);
    return replied && {uid: replied.uid, id: replied.id};
  }

  /** Returns the sender's copy and the pts its box or channel reached. */
  send(fromId, peer, {text = '', entities, media, richMessage, replyTo, quoteText, quoteEntities, quoteOffset, topicId, groupedId, action, fwdFrom, replyMarkup, viaBotId, savedPeerId, suggestedPost, mentioned = false, date, factcheck, silent, fromScheduled, effect} = {}) {
    const content = {
      uid: this.nextUid++,
      fromId,
      date: date ?? ++this.now,
      message: text,
      ...(entities?.length && {entities}),
      ...(media && {media}),
      ...(quoteText !== undefined && {quoteText}),
      ...(quoteEntities?.length && {quoteEntities}),
      ...(quoteOffset !== undefined && {quoteOffset}),
      ...(richMessage && {richMessage}),
      ...(topicId && {topicId}),
      ...(groupedId && {groupedId}),
      ...(action && {action}),
      ...(fwdFrom && {fwdFrom}),
      ...(replyMarkup && {replyMarkup}),
      ...(viaBotId && {viaBotId}),
      ...(savedPeerId && {savedPeerId}),
      ...(suggestedPost && {suggestedPost}),
      ...(mentioned && {mentioned: true}),
      ...(factcheck && {factcheck, deferFactCheck: true}),
      ...(silent && {silent}),
      ...(fromScheduled && {fromScheduled}),
      ...(effect && {effect})
    };
    const reply = replyTo && this.replyHeader(fromId, peer, replyTo);

    if(this.isChannel(peer)) {
      const chat = this.chats.get(peer.channel_id);
      const message = {...content, id: chat.nextMessageId++, peer, post: chat.kind === 'channel', replyTo: reply?.id};
      chat.messages.push(message);
      this.dialogState(fromId, peer).readInbox = message.id;
      this.publishToChannel(chat, {_: 'updateNewChannelMessage', message, pts: ++chat.pts, pts_count: 1});
      return {message, pts: chat.pts};
    }

    let sent;
    for(const [userId, boxPeer] of this.recipients(fromId, peer)) {
      const account = this.account(userId);
      const dialog = this.dialogState(userId, boxPeer);
      const ttlPeriod = !action && dialog.ttlPeriod ? dialog.ttlPeriod : undefined;
      const replied = reply && account.messages.find((message) => message.uid === reply.uid);
      const message = {
        ...content,
        id: account.nextMessageId++,
        peer: boxPeer,
        replyTo: replied?.id,
        ...(ttlPeriod && {ttlPeriod})
      };
      account.messages.push(message);
      dialog.hidden = false;
      const update = this.log(userId, {_: 'updateNewMessage', message, pts: ++account.pts, pts_count: 1});
      if(userId === fromId) {
        sent = {message, pts: account.pts};
        this.dialogState(userId, boxPeer).readInbox = message.id;
      }

      this.publish(userId, update);
    }

    return sent;
  }

  log(userId, update) {
    this.account(userId).log.push(update);
    return update;
  }

  publishToChannel(chat, update) {
    chat.log.push(update);
    chat.members.forEach((userId) => this.publish(userId, update));
  }

  edit(userId, peer, id, {text, entities, media}) {
    const original = this.message(userId, peer, id);
    const changes = {
      message: text,
      entities: entities?.length ? entities : undefined,
      ...(media !== undefined && {media}),
      editDate: ++this.now
    };

    return this.updateMessage(userId, peer, original, changes);
  }

  updateMessage(userId, peer, original, changes) {
    if(this.isChannel(peer)) {
      const chat = this.chats.get(peer.channel_id);
      Object.assign(original, changes);
      this.publishToChannel(chat, {_: 'updateEditChannelMessage', message: original, pts: ++chat.pts, pts_count: 1});
      return {message: original, pts: chat.pts};
    }

    let edited;
    for(const [accountId, account] of this.accounts) {
      for(const message of account.messages.filter((message) => message.uid === original.uid)) {
        Object.assign(message, changes);
        const update = this.log(accountId, {_: 'updateEditMessage', message, pts: ++account.pts, pts_count: 1});
        if(accountId === userId) edited = {message, pts: account.pts};
        this.publish(accountId, update);
      }
    }

    return edited;
  }

  scheduledHistory(userId, peer) {
    return this.account(userId).scheduled
    .filter((message) => peerKey(message.peer) === peerKey(peer))
    .sort((a, b) => b.date - a.date || b.id - a.id);
  }

  scheduledMessage(userId, peer, id) {
    return this.scheduledHistory(userId, peer).find((message) => message.id === id);
  }

  schedule(fromId, peer, {text = '', entities, replyTo, scheduleDate, repeatPeriod, effect, silent} = {}) {
    const account = this.account(fromId);
    const replied = replyTo && this.replyHeader(fromId, peer, replyTo);
    const message = {
      uid: this.nextUid++,
      id: account.nextScheduledId++,
      peer,
      fromId,
      date: scheduleDate,
      message: text,
      ...(entities?.length && {entities}),
      ...(replied && {replyTo: replied.id}),
      ...(repeatPeriod && {scheduleRepeatPeriod: repeatPeriod}),
      ...(effect && {effect}),
      ...(silent && {silent})
    };
    account.scheduled.push(message);
    this.publish(fromId, {_: 'updateNewScheduledMessage', message});
    return message;
  }

  editScheduled(userId, message, {text, entities, scheduleDate, scheduleRepeatPeriod}) {
    Object.assign(message, {
      message: text,
      entities: entities?.length ? entities : undefined,
      ...(scheduleDate !== undefined && {date: scheduleDate}),
      scheduleRepeatPeriod: scheduleRepeatPeriod || undefined
    });
    this.publish(userId, {_: 'updateNewScheduledMessage', message});
    return message;
  }

  removeScheduled(userId, peer, ids, error, sendNow) {
    const account = this.account(userId);
    const selected = ids.map((id) => this.scheduledMessage(userId, peer, id));
    if(selected.includes(undefined)) throw error('MESSAGE_ID_INVALID');
    account.scheduled = account.scheduled.filter((message) => !selected.includes(message));
    const updates = [];
    const sentIds = [];
    const updateType = this.isChannel(peer) ? 'updateNewChannelMessage' : 'updateNewMessage';
    for(const item of sendNow ? selected : []) {
      const sent = this.send(userId, peer, {
        text: item.message,
        entities: item.entities,
        silent: item.silent,
        fromScheduled: true,
        effect: item.effect
      });
      sentIds.push(sent.message.id);
      updates.push({_: updateType, message: sent.message, pts: sent.pts, pts_count: 1});
    }
    const deleted = {
      _: 'updateDeleteScheduledMessages',
      pFlags: {},
      peer,
      messages: ids,
      ...(sendNow && {sent_messages: sentIds})
    };
    this.publish(userId, deleted);
    return [deleted, ...updates];
  }

  /** Private and basic group messages; `revoke` also removes the other accounts' copies. */
  delete(userId, ids, revoke) {
    const uids = new Set(this.account(userId).messages.filter((message) => ids.includes(message.id)).map((message) => message.uid));
    const result = {pts: this.account(userId).pts, ptsCount: 0};
    for(const [accountId, account] of this.accounts) {
      if(accountId !== userId && !revoke) {
        continue;
      }

      const removed = account.messages.filter((message) => uids.has(message.uid)).map((message) => message.id);
      if(!removed.length) {
        continue;
      }

      account.messages = account.messages.filter((message) => !uids.has(message.uid));
      account.pts += removed.length;
      const update = this.log(accountId, {_: 'updateDeleteMessages', messages: removed, pts: account.pts, pts_count: removed.length});
      if(accountId === userId) Object.assign(result, {pts: account.pts, ptsCount: removed.length});
      this.publish(accountId, update);
    }

    return result;
  }

  deleteFromChannel(channelId, ids) {
    const chat = this.chats.get(channelId);
    const removed = chat.messages.filter((message) => ids.includes(message.id)).map((message) => message.id);
    if(removed.length) {
      chat.messages = chat.messages.filter((message) => !ids.includes(message.id));
      chat.pts += removed.length;
      this.publishToChannel(chat, {_: 'updateDeleteChannelMessages', channel_id: channelId, messages: removed, pts: chat.pts, pts_count: removed.length});
    }

    return {pts: chat.pts, ptsCount: removed.length};
  }

  read(userId, peer, maxId) {
    const state = this.dialogState(userId, peer);
    const top = this.history(userId, peer)[0]?.id ?? 0;
    const upTo = Math.min(maxId || top, top);
    const read = this.unread(userId, peer).filter((message) => message.id <= upTo);
    state.readInbox = Math.max(state.readInbox, upTo);
    state.unreadMark = false;
    const stillUnread = this.unread(userId, peer).length;

    if(this.isChannel(peer)) {
      const chat = this.chats.get(peer.channel_id);
      read.length && this.publish(userId, {
        _: 'updateReadChannelInbox',
        channel_id: peer.channel_id,
        max_id: state.readInbox,
        still_unread_count: stillUnread,
        pts: chat.pts
      });
      if(read.length && chat.kind === 'supergroup') {
        for(const authorId of new Set(read.map((message) => message.fromId))) {
          const maxOutbox = Math.max(0, ...read.filter((message) => message.fromId === authorId).map((message) => message.id));
          if(maxOutbox) {
            const authorState = this.dialogState(authorId, peer);
            authorState.readOutbox = Math.max(authorState.readOutbox, maxOutbox);
            this.publish(authorId, {_: 'updateReadChannelOutbox', channel_id: peer.channel_id, max_id: authorState.readOutbox});
          }
        }
      }
      return;
    }

    const account = this.account(userId);
    if(!read.length) {
      return {pts: account.pts, ptsCount: 0};
    }

    for(const message of read) message.readDate = this.now;
    const inbox = this.log(userId, {
      _: 'updateReadHistoryInbox',
      peer,
      max_id: state.readInbox,
      still_unread_count: stillUnread,
      pts: ++account.pts,
      pts_count: 1
    });
    const result = {pts: account.pts, ptsCount: 1};
    this.publish(userId, inbox);
    this.markOutboxRead(userId, peer, read);
    return result;
  }

  markOutboxRead(readerId, peer, read) {
    const uids = new Set(read.map((message) => message.uid));
    for(const authorId of new Set(read.map((message) => message.fromId))) {
      const account = this.account(authorId);
      const authorPeer = peer._ === 'peerUser' ? peerUser(readerId) : peer;
      const maxId = Math.max(0, ...account.messages.filter((message) => uids.has(message.uid)).map((message) => message.id));
      if(!maxId) {
        continue;
      }

      this.dialogState(authorId, authorPeer).readOutbox = maxId;
      this.publish(authorId, this.log(authorId, {_: 'updateReadHistoryOutbox', peer: authorPeer, max_id: maxId, pts: ++account.pts, pts_count: 1}));
    }
  }

  deleteHistory(userId, peer, {revoke, justClear}) {
    const result = this.delete(userId, this.history(userId, peer).map((message) => message.id), revoke);
    const state = this.dialogState(userId, peer);
    if(justClear) {
      const account = this.account(userId);
      const message = {
        uid: this.nextUid++,
        id: account.nextMessageId++,
        peer,
        fromId: userId,
        date: ++this.now,
        message: '',
        action: {_: 'messageActionHistoryClear'}
      };
      account.messages.push(message);
      state.readInbox = message.id;
    } else {
      state.hidden = true;
    }

    return result;
  }

  saveDraft(userId, peer, {message, entities}) {
    const state = this.dialogState(userId, peer);
    const draft = message ? {_: 'draftMessage', pFlags: {}, message, date: ++this.now, ...(entities && {entities})} : undefined;
    if(!draft && !state.draft) {
      return;
    }

    state.draft = draft;
    this.publish(userId, {_: 'updateDraftMessage', peer, draft: draft ?? {_: 'draftMessageEmpty'}});
  }

  dialogPeers(userId) {
    const peers = new Map();
    this.account(userId).messages.forEach(({peer}) => peers.set(peerKey(peer), peer));
    this.chats.forEach((chat) => {
      chat.kind !== 'group' && chat.members.has(userId) && peers.set(peerKey(chat.peer), chat.peer);
    });
    return [...peers.values()].filter((peer) => {
      if(this.dialogState(userId, peer).hidden) {
        return false;
      }
      if(this.isChannel(peer) && this.chats.get(peer.channel_id)?.kind === 'community') {
        return !this.chats.get(peer.channel_id).banned?.get(userId)?.rights.pFlags.view_messages;
      }
      return this.history(userId, peer).length;
    });
  }

  dialogView(userId, peer) {
    const state = this.dialogState(userId, peer);
    if(this.isChannel(peer) && this.chats.get(peer.channel_id)?.kind === 'community') {
      return {
        _: 'dialogCommunity',
        pFlags: {...(state.pinned && {pinned: true})},
        community_id: peer.channel_id,
        notify_settings: state.notifySettings ?? {_: 'peerNotifySettings', pFlags: {}}
      };
    }
    return {
      _: 'dialog',
      pFlags: {...(state.pinned && {pinned: true}), ...(state.unreadMark && {unread_mark: true})},
      peer,
      top_message: this.history(userId, peer)[0]?.id ?? 0,
      read_inbox_max_id: state.readInbox,
      read_outbox_max_id: state.readOutbox,
      unread_count: this.unread(userId, peer).length,
      unread_mentions_count: this.unread(userId, peer).filter((message) => message.mentioned).length,
      unread_reactions_count: unreadReactionsCount(this, userId, peer),
      unread_poll_votes_count: 0,
      notify_settings: state.notifySettings ?? {_: 'peerNotifySettings', pFlags: {}},
      ...(this.isChannel(peer) && {pts: this.chats.get(peerId(peer)).pts}),
      ...(state.draft && {draft: state.draft}),
      ...(state.folderId && {folder_id: state.folderId}),
      ...(state.ttlPeriod !== undefined && {ttl_period: state.ttlPeriod})
    };
  }

  messageView(viewerId, message) {
    const {id, peer, fromId, date, post, action, entities, editDate, groupedId, fwdFrom, replyMarkup, viaBotId, richMessage, savedPeerId, suggestedPost, ttlPeriod, factcheck, silent, fromScheduled, effect, scheduleRepeatPeriod} = message;
    const media = pollMediaView(this, viewerId, message);
    const replyTo = replyHeaderView(message);
    const reactions = reactionsView(this, viewerId, message);
    const out = fromId === viewerId && !post;
    const base = {
      pFlags: {...(out && {out: true}), ...(post && {post: true}), ...(message.mediaUnread && {media_unread: true}), ...(message.pinned && {pinned: true}), ...(message.mentioned && {mentioned: true}), ...(silent && {silent: true}), ...(fromScheduled && {from_scheduled: true})},
      id,
      ...(!post && (out || peer._ !== 'peerUser') && {from_id: peerUser(fromId)}),
      peer_id: peer,
      date,
      ...(savedPeerId && {saved_peer_id: savedPeerId}),
      ...(replyTo && {reply_to: replyTo}),
      ...(fwdFrom && {fwd_from: fwdFrom}),
      ...(viaBotId && {via_bot_id: viaBotId}),
      ...(message.reportDeliveryUntil && {report_delivery_until_date: message.reportDeliveryUntil}),
      ...(richMessage && {rich_message: richMessage}),
      ...(reactions && {reactions})
    };
    if(action) {
      const viewerAction = action.call?._ === 'inputGroupCall' ?
        {...action, call: {...action.call, access_hash: this.accessHash(viewerId, action.call.id)}} :
        action;
      return {_: 'messageService', ...base, action: viewerAction};
    }

    return {
      _: 'message',
      ...base,
      message: message.message,
      ...(message.discussion && {replies: repliesView(this, viewerId, message)}),
      ...(entities && {entities}),
      ...(media && {media}),
      ...(editDate && {edit_date: editDate}),
      ...(groupedId && {grouped_id: groupedId}),
      ...(replyMarkup && {reply_markup: replyMarkup}),
      ...(suggestedPost && {suggested_post: suggestedPost}),
      ...(ttlPeriod && {ttl_period: ttlPeriod}),
      ...(factcheck && {factcheck: message.deferFactCheck ?
        {_: 'factCheck', pFlags: {need_check: true}, hash: factcheck.hash} : factcheck}),
      ...(effect && {effect}),
      ...(scheduleRepeatPeriod && {schedule_repeat_period: scheduleRepeatPeriod}),
      ...(post && {views: 1, forwards: 0})
    };
  }
}

export {peerChannel, peerChat, peerKey, peerUser};
