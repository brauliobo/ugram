export const peerUser = (id) => ({_: 'peerUser', user_id: id});
export const peerChat = (id) => ({_: 'peerChat', chat_id: id});
export const peerChannel = (id) => ({_: 'peerChannel', channel_id: id});
export const peerId = (peer) => peer.user_id ?? peer.chat_id ?? peer.channel_id;
export const peerKey = (peer) => `${peer._}:${peerId(peer)}`;

export class Entities {
  users = new Map();
  chats = new Map();
  nextUserId = 100001;
  nextChatId = 300001;
  nextChannelId = 500001;

  addUser({firstName, lastName, username, phone, bot, botMenuButton, premium, photo, status} = {}) {
    const id = this.nextUserId++;
    const user = {
      id,
      firstName: firstName ?? `User ${id}`,
      lastName,
      username,
      phone: phone ?? `9996620${id % 10000}`,
      bot,
      botMenuButton,
      premium,
      photo,
      status,
      contacts: new Set()
    };
    this.users.set(id, user);
    return user;
  }

  addContact(owner, user) {
    this.users.get(owner.id).contacts.add(user.id);
  }

  addChat(kind, {title, creator, members = [], forum, username, linkedPeers, peerLinkRequests, peerLinkRequestPageSize}) {
    const id = kind === 'group' ? this.nextChatId++ : this.nextChannelId++;
    const chat = {
      id,
      kind,
      title: title ?? `Chat ${id}`,
      username,
      forum,
      creatorId: creator.id,
      members: new Set([creator, ...members].map((user) => user.id)),
      date: this.now,
      topics: new Map(),
      messages: [],
      nextMessageId: 1,
      pts: 1,
      log: [],
      peer: kind === 'group' ? peerChat(id) : peerChannel(id),
      ...(linkedPeers && {linkedPeers}),
      ...(peerLinkRequests && {peerLinkRequests}),
      ...(peerLinkRequestPageSize && {peerLinkRequestPageSize})
    };
    this.chats.set(id, chat);
    return chat;
  }

  /** As on Telegram, an access hash is only valid for the account it was given to. */
  accessHash(viewerId, id) {
    return (BigInt(viewerId) * 1000003n + BigInt(id) * 7919n).toString();
  }

  userView(viewerId, id) {
    const user = this.users.get(id);
    const viewer = this.users.get(viewerId);
    const self = id === viewerId;
    const contact = viewer?.contacts.has(id);
    return {
      _: 'user',
      pFlags: {
        ...(self && {self: true}),
        ...(contact && {contact: true}),
        ...(contact && user.contacts.has(viewerId) && {mutual_contact: true}),
        ...(user.bot && {bot: true}),
        ...(user.premium && {premium: true})
      },
      id,
      access_hash: this.accessHash(viewerId, id),
      first_name: user.firstName,
      ...(user.lastName && {last_name: user.lastName}),
      ...(user.username && {username: user.username}),
      ...(user.starsPerMessage && {send_paid_messages_stars: user.starsPerMessage}),
      ...((self || contact) && {phone: user.phone}),
      ...(user.photo && {
        photo: {
          _: 'userProfilePhoto',
          pFlags: {...(user.photo.video_sizes?.length && {has_video: true})},
          photo_id: user.photo.id,
          ...(user.photo.sizes?.find((s) => s._ === 'photoStrippedSize') && {
            stripped_thumb: user.photo.sizes.find((s) => s._ === 'photoStrippedSize').bytes
          }),
          dc_id: user.photo.dc_id
        }
      }),
      ...(user.sendPaidMessagesStars && {send_paid_messages_stars: user.sendPaidMessagesStars}),
      ...(user.bot ? {bot_info_version: 1} : {status: user.status ?? {_: 'userStatusRecently', pFlags: {}}}),
      ...(user.linkedCommunityId && {linked_community_id: user.linkedCommunityId})
    };
  }

  chatView(viewerId, id) {
    const chat = this.chats.get(id);
    const creator = chat.creatorId === viewerId;
    const left = !chat.members.has(viewerId);
    const photo = {_: 'chatPhotoEmpty'};
    if(chat.kind === 'group') {
      return {
        _: 'chat',
        pFlags: {...(creator && {creator: true}), ...(left && {left: true})},
        id,
        title: chat.title,
        photo,
        participants_count: chat.members.size,
        date: chat.date,
        version: 1
      };
    }

    if(chat.kind === 'community') {
      return {
        _: 'community',
        pFlags: {...(creator && {creator: true}), ...(left && {left: true}), ...(chat.collapsedInDialogs !== false && {collapsed_in_dialogs: true})},
        id,
        access_hash: this.accessHash(viewerId, id),
        title: chat.title,
        photo,
        date: chat.date
      };
    }

    const isMonoforum = chat.kind === 'monoforum';
    return {
      _: 'channel',
      pFlags: {
        ...(creator && {creator: true}),
        ...(left && {left: true}),
        ...(!isMonoforum && (chat.kind === 'channel' ? {broadcast: true} : {megagroup: true})),
        ...(isMonoforum && {monoforum: true}),
        ...(chat.broadcastMessagesAllowed && {broadcast_messages_allowed: true}),
        ...(chat.forum && {forum: true})
      },
      id,
      access_hash: this.accessHash(viewerId, id),
      title: chat.title,
      ...(chat.username && {username: chat.username}),
      ...(chat.linkedCommunityId && {linked_community_id: chat.linkedCommunityId}),
      ...(chat.linkedMonoforumId && {linked_monoforum_id: chat.linkedMonoforumId}),
      photo,
      date: chat.date,
      participants_count: chat.members.size
    };
  }

  /** `users` and `chats` vectors for every peer the given TL values mention. */
  peersIn(viewerId, ...values) {
    const users = new Set();
    const chats = new Set();
    const visit = (value) => {
      if(!value || typeof(value) !== 'object' || ArrayBuffer.isView(value)) {
        return;
      }
      if(value._ === 'peerUser') users.add(value.user_id);
      else if(value._ === 'updateUser' || value._ === 'updateUserName') users.add(value.user_id);
      else if(value._ === 'peerChat') chats.add(value.chat_id);
      else if(value._ === 'peerChannel') {
        chats.add(value.channel_id);
        const linkedId = this.chats.get(value.channel_id)?.linkedMonoforumId;
        if(linkedId) chats.add(linkedId);
      }
      else if(value._ === 'messageActionChangeCommunity' && value.community_id) chats.add(Number(value.community_id));
      else Object.values(value).forEach(visit);
    };
    values.forEach(visit);
    return {
      users: [...users].map((id) => this.userView(viewerId, id)),
      chats: [...chats].map((id) => this.chatView(viewerId, id))
    };
  }

  peerFromInput(viewerId, input, error) {
    const hashed = (id, known, type) => {
      if(!known || String(input.access_hash) !== this.accessHash(viewerId, id)) {
        throw error(type);
      }
    };
    switch(input?._) {
      case 'inputPeerSelf':
      case 'inputUserSelf':
        return peerUser(viewerId);
      case 'inputPeerUser':
      case 'inputUser':
        hashed(input.user_id, this.users.has(input.user_id), 'PEER_ID_INVALID');
        return peerUser(input.user_id);
      case 'inputPeerChat': {
        const chat = this.chats.get(input.chat_id);
        if(!chat || chat.kind !== 'group' || (!chat.members.has(viewerId) && !chat.formerMembers?.has(viewerId))) {
          throw error('PEER_ID_INVALID');
        }
        return peerChat(input.chat_id);
      }
      case 'inputPeerChannel':
      case 'inputChannel':
        hashed(input.channel_id, this.chats.has(input.channel_id), 'CHANNEL_INVALID');
        return peerChannel(input.channel_id);
      default:
        throw error('PEER_ID_INVALID');
    }
  }
}
