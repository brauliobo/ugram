import {upload, download} from '@appManagers/secretChats/files';
import {nextRandomUint, randomLong} from '@helpers/random';
import bytesFromHex from '@helpers/bytes/bytesFromHex';
import bytesToHex from '@helpers/bytes/bytesToHex';
import {AppManager} from '@appManagers/manager';
import AppStorage from '@lib/storage';
import {getDatabaseState} from '@config/databases/state';
import {check, decrypt, encrypt, layer} from '@appManagers/secretChats/protocol';
import {derive, identify, install, negotiate, rotate} from '@appManagers/secretChats/keys';

function createChat({id, access_hash}, userId, creator) {
  return {
    id, userId, creator, layer, ttl: 0,
    peer: {_: 'inputEncryptedChat', chat_id: id, access_hash},
    incoming: creator ? 0 : 1,
    outgoing: creator ? 1 : 0,
    messages: [], sent: [], gaps: [], pending: []
  };
}

function read(item) {
  if(item.read) return;
  item.read = true;
  if(item.ttl) item.expires = Date.now() + item.ttl * 1000;
}

function removeMessages(chat, ids) {
  chat.messages = chat.messages.filter((item) => !ids.has(item.id));
  if(chat.sent) chat.sent = chat.sent.filter((item) => !ids.has(item.random_id));
}

function expire(chat) {
  const now = Date.now();
  const expired = chat.messages.filter((item) => item.expires <= now);
  if(!expired.length) return false;
  removeMessages(chat, new Set(expired.map((item) => item.id)));
  return true;
}

function encode(_, value) {
  return value instanceof Uint8Array ? {bytesHex: bytesToHex(value)} : value;
}

function decode(_, value) {
  return value?.bytesHex !== undefined ? bytesFromHex(value.bytesHex) : value;
}

export class AppSecretChatsManager extends AppManager {
  chats = [];
  qts = 0;
  pending = Promise.resolve();

  async after() {
    this.storage = new AppStorage(getDatabaseState(this.accountNumber), 'secretChats');
    const store = await this.storage.getStorage();
    const [saved] = await store.get(['history']);
    if(saved) {
      const {chats, qts} = JSON.parse(saved, decode);
      this.chats = chats;
      this.qts = qts;
      if(chats.filter(expire).length) await this.save();
      else this.scheduleExpiry();
    }
    this.apiUpdatesManager.addMultipleEventsListeners({
      updateEncryption: ({chat}) => this.run(() => this.update(chat)),
      updateNewEncryptedMessage: ({message, qts}) => this.receive([message], qts),
      updateEncryptedMessagesRead: ({chat_id, max_date}) => this.run(async() => {
        const chat = this.find(chat_id);
        if(!chat) return;
        for(const item of chat.messages) {
          if(item.out && item.date <= max_date) read(item);
        }
        await this.save(chat);
      }),
      updateEncryptedChatTyping: ({chat_id}) => {
        const chat = this.find(chat_id);
        if(chat) this.changed(chat, true);
      }
    });
    this.rootScope.addEventListener('logging_out', ({accountNumber}) => {
      if(accountNumber === this.accountNumber) {
        clearTimeout(this.expiry);
        this.closed = true;
        this.chats = [];
      }
    });
  }

  run(task) {
    const result = this.pending.then(() => {
      check(!this.closed);
      return task();
    });
    this.pending = result.catch(() => this.rootScope.dispatchEvent('encrypted_chat_update', {error: true}));
    return result;
  }

  find(id) {
    return this.chats.find((chat) => chat.id === id);
  }

  changed(chat, typing = false) {
    this.rootScope.dispatchEvent('encrypted_chat_update', {userId: chat.userId, typing});
  }

  scheduleExpiry() {
    clearTimeout(this.expiry);
    let next = Infinity;
    for(const chat of this.chats) {
      for(const item of chat.messages) {
        if(item.expires) next = Math.min(next, item.expires);
      }
    }
    if(next === Infinity) return;
    this.expiry = setTimeout(() => this.run(async() => {
      const changed = this.chats.filter(expire);
      await this.save();
      changed.forEach((chat) => this.changed(chat));
    }), Math.min(2147483647, Math.max(0, next - Date.now())));
  }

  async save(chat) {
    check(!this.closed && this.storage.isAvailable());
    const storage = await this.storage.getStorage();
    await storage.save('history', JSON.stringify({chats: this.chats, qts: this.qts}, encode));
    this.scheduleExpiry();
    if(chat) this.changed(chat);
  }

  async getChat(userId) {
    await this.pending;
    const chat = this.chats.find((chat) => chat.userId === userId);
    if(!chat) return;
    const {id, status, picture, ttl, messages} = chat;
    return {id, status, picture, ttl, messages: messages.map(({id, text, date, out, read, media}) =>
      ({id, text, date, out, read, fileName: media?.name}))};
  }

  start(userId) {
    return this.run(async() => {
      check(!this.chats.some((chat) => chat.userId === userId && chat.status !== 'cancelled'));
      const {a, p, g_a} = await this.appCallsManager.generateDh();
      const result = await this.apiManager.invokeApi('messages.requestEncryption', {
        user_id: this.appUsersManager.getUserInput(userId),
        random_id: nextRandomUint(32) | 0,
        g_a
      });
      check(result._ === 'encryptedChatWaiting' && result.participant_id === userId);
      const chat = {...createChat(result, userId, true), a, p, status: 'waiting'};
      this.chats.unshift(chat);
      await this.save(chat);
    });
  }

  accept(id) {
    return this.run(async() => {
      const chat = this.find(id);
      check(chat.status === 'requested');
      const dh = await this.appCallsManager.generateDh();
      const secret = await derive(chat.publicValue, dh);
      const result = await this.apiManager.invokeApi('messages.acceptEncryption', {
        peer: chat.peer, g_b: dh.g_a, key_fingerprint: secret.key_fingerprint
      });
      await this.activate(chat, result, secret);
    });
  }

  async activate(chat, result, secret) {
    check(result._ === 'encryptedChat' && result.id === chat.id);
    check((chat.creator ? result.participant_id : result.admin_id) === chat.userId);
    if(secret.key_fingerprint !== String(result.key_fingerprint)) {
      await this.discard(chat);
      throw new Error('SECRET_KEY_MISMATCH');
    }
    install(chat, secret);
    delete chat.a;
    delete chat.p;
    delete chat.publicValue;
    chat.picture = await identify(chat.key);
    chat.status = 'active';
    await this.service(chat, 'notify', layer);
    for(const message of chat.pending) await this.openMessage(chat, message);
    chat.pending = [];
    await this.save(chat);
  }

  async update(result) {
    const chat = this.find(result.id);
    if(result._ === 'encryptedChatRequested' && !chat) {
      const request = {...createChat(result, result.admin_id, false), publicValue: result.g_a, status: 'requested'};
      this.chats.unshift(request);
      await this.save(request);
      this.rootScope.dispatchEvent('encrypted_chat_invitation', request.userId);
    } else if(result._ === 'encryptedChat' && chat?.status === 'waiting') {
      await this.activate(chat, result, await derive(result.g_a_or_b, chat));
    } else if(result._ === 'encryptedChatDiscarded' && chat) {
      await this.cancel(chat, result.pFlags.history_deleted);
    }
  }

  async cancel(chat, clear) {
    const {id, userId, messages} = chat;
    const cancelled = {id, userId, messages: clear ? [] : messages, status: 'cancelled'};
    this.chats.splice(this.chats.indexOf(chat), 1, cancelled);
    await this.save(cancelled);
  }

  async discard(chat) {
    if(chat.status !== 'cancelled') {
      await this.apiManager.invokeApi('messages.discardEncryption', {chat_id: chat.id, delete_history: true});
    }
    this.chats.splice(this.chats.indexOf(chat), 1);
    await this.save(chat);
  }

  remove(id, report) {
    return this.run(async() => {
      const chat = this.find(id);
      if(report) await this.apiManager.invokeApi('messages.reportEncryptedSpam', {peer: chat.peer});
      await this.discard(chat);
    });
  }

  setTyping(id, typing) {
    return this.apiManager.invokeApi('messages.setEncryptedTyping', {peer: this.find(id).peer, typing});
  }

  markRead(id) {
    return this.run(async() => {
      const chat = this.find(id);
      const unread = chat.messages.filter((item) => !item.out && !item.read);
      if(!unread.length) return;
      await this.apiManager.invokeApi('messages.readEncryptedHistory', {
        peer: chat.peer, max_date: unread.at(-1).date
      });
      for(const item of unread) read(item);
      await this.save(chat);
    });
  }

  setTimer(id, seconds) {
    return this.run(async() => {
      const chat = this.find(id);
      check(chat.status === 'active' && Number.isInteger(seconds) && seconds >= 0 && seconds <= 604800);
      await this.service(chat, 'ttl', seconds);
      chat.ttl = seconds;
      await this.save(chat);
    });
  }

  deleteMessage(id, messageId) {
    return this.run(async() => {
      const chat = this.find(id);
      check(chat.status === 'active' && chat.messages.some((item) => item.id === messageId));
      await this.service(chat, 'delete', [messageId]);
      removeMessages(chat, new Set([messageId]));
      await this.save(chat);
    });
  }

  getFile(id, messageId) {
    const chat = this.find(id);
    return download(this, chat.messages.find((message) => message.id === messageId));
  }

  send({id, text, file}) {
    return this.run(async() => {
      const chat = this.find(id);
      check(chat.status === 'active' && (text.length || file?.size) && text.length <= 4096);
      await rotate(this, chat);
      const message = {id: randomLong(), text, ttl: chat.ttl, out: true};
      if(file) Object.assign(message, await upload(this, chat, file));
      const {date} = await this.transmit(chat, message);
      chat.messages.push({...message, date});
      await this.save(chat);
    });
  }

  service(chat, action, ...args) {
    return this.transmit(chat, {id: randomLong(), action, args});
  }

  async transmit(chat, message) {
    const data = await encrypt(chat, message);
    const packet = {seq: chat.outgoing, service: !!message.action, random_id: message.id, data, remote: message.remote};
    chat.sent.push(packet);
    chat.outgoing += 2;
    chat.uses++;
    await this.save();
    return this.dispatch(chat, packet);
  }

  dispatch(chat, {service, random_id, data, remote}) {
    const params = {peer: chat.peer, random_id, data};
    if(remote) {
      const file = {_: 'inputEncryptedFile', id: remote.id, access_hash: remote.access_hash};
      return this.sendEncryptedFile({...params, file});
    }
    if(service) return this.apiManager.invokeApi('messages.sendEncryptedService', params);
    return this.apiManager.invokeApi('messages.sendEncrypted', params);
  }

  receive(messages, qts, difference = false) {
    return this.run(async() => {
      if(qts <= this.qts) return;
      if(!difference && qts !== this.qts + 1) {
        this.apiUpdatesManager.forceGetDifference();
        return;
      }
      for(const message of messages) {
        const chat = this.find(message.chat_id);
        if(chat?.status === 'waiting') chat.pending.push(message);
        if(chat?.status === 'active') {
          await this.openMessage(chat, message);
          await this.save(chat);
        }
      }
      this.qts = qts;
      await this.save();
      if(messages.length) await this.apiManager.invokeApi('messages.receivedQueue', {max_qts: qts});
    });
  }

  async openMessage(chat, message) {
    const packet = await decrypt(chat, message.bytes);
    check(packet.id === String(message.random_id));
    await this.process(chat, {...packet, date: message.date, remote: message.file});
  }

  async process(chat, packet) {
    if(packet.seq < chat.incoming) return;
    check(packet.ack >= (chat.ack ?? 0));
    check((packet.seq - chat.incoming) % 2 === 0);
    check(packet.ack >= 0 && packet.ack <= chat.outgoing && (chat.outgoing - packet.ack) % 2 === 0);
    if(packet.seq > chat.incoming) {
      if(chat.gaps.some(({seq}) => seq === packet.seq)) return;
      check(chat.gaps.length < 4);
      chat.gaps.push(packet);
      chat.gaps.sort((a, b) => a.seq - b.seq);
      await this.service(chat, 'resend', chat.incoming, packet.seq - 2);
      return;
    }
    chat.ack = packet.ack;
    chat.incoming += 2;
    chat.uses++;
    chat.sent = chat.sent.filter(({seq}) => seq >= packet.ack);
    if(packet.fingerprint === chat.key_fingerprint) delete chat.previous;
    const {action, args, id, date, text, ttl} = packet;
    if(!action) {
      chat.messages.push({id, date, text, ttl, out: false, media: packet.media, remote: packet.remote});
    } else if(action === 'notify') {
      check(args[0] >= 73);
      chat.layer = Math.min(layer, args[0]);
    } else if(action === 'resend') {
      for(const sent of chat.sent) {
        if(sent.seq >= args[0] && sent.seq <= args[1]) await this.dispatch(chat, sent);
      }
    } else if(action === 'ttl') {
      check(args[0] >= 0 && args[0] <= 31536000);
      chat.ttl = args[0];
    } else if(action === 'read') {
      for(const item of chat.messages) {
        if(item.out && args[0].includes(item.id)) read(item);
      }
    } else if(action === 'delete') {
      removeMessages(chat, new Set(args[0]));
    } else if(action === 'flush') {
      removeMessages(chat, new Set(chat.messages.map((item) => item.id)));
    } else if(['request', 'accept', 'commit', 'abort'].includes(action)) {
      await negotiate(this, chat, packet);
    }
    if(chat.gaps[0]?.seq === chat.incoming) await this.process(chat, chat.gaps.shift());
  }

  uploadEncryptedFile({peer, file}) {
    return this.apiManager.invokeApi('messages.uploadEncryptedFile', {peer, file});
  }

  sendEncryptedFile(params) {
    return this.apiManager.invokeApi('messages.sendEncryptedFile', params);
  }
}
