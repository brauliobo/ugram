import {createDiffieHellman, randomBytes} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {DH_PRIME} from '../world/callConstants';
import {Reader, Writer} from '../codec';
import {mediaOf} from '../world/media';
import {ige, open, seal, sha1} from '../mtproto/crypto';

function createExchange() {
  return createDiffieHellman(Buffer.from(DH_PRIME.toString(16), 'hex'), 3);
}

export class SecretDevice {
  dh = createExchange();
  publicValue = this.dh.generateKeys();
  qts = 0;
  messages = [];
  sent = 0;
  received = 1;

  constructor(server, admin_id, participant_id) {
    this.server = server;
    this.chat = {id: 3101, access_hash: '800011', admin_id, participant_id, date: server.world.now};
    server.secretDevice = this;
  }

  invite() {
    this.sent = 1;
    this.received = 0;
    this.initiator = true;
    this.server.deliver(this.chat.participant_id, {
      _: 'updateEncryption', date: this.server.world.now,
      chat: {_: 'encryptedChatRequested', ...this.chat, g_a: this.publicValue}
    });
  }

  connect(publicValue) {
    this.key = this.dh.computeSecret(Buffer.from(publicValue));
    this.fingerprint = sha1(this.key).readBigInt64LE(12).toString();
    return {_: 'encryptedChat', ...this.chat, g_a_or_b: this.publicValue, key_fingerprint: this.fingerprint};
  }

  accept() {
    this.server.deliver(this.chat.admin_id, {_: 'updateEncryption', chat: this.active, date: this.server.world.now});
  }

  markRead() {
    this.server.deliver(this.chat.admin_id, {
      _: 'updateEncryptedMessagesRead', chat_id: this.chat.id,
      max_date: this.server.world.now, date: this.server.world.now
    });
  }

  send(text) {
    this.deliver(this.compose(text));
  }

  requestKey() {
    this.exchange = createExchange();
    this.exchangeId = randomBytes(8).readBigInt64LE().toString();
    const publicValue = this.exchange.generateKeys();
    this.deliver(this.compose(null, (writer) => {
      writer.uint(0xf3c9611b);
      writer.long(this.exchangeId);
      writer.buffer(publicValue);
    }));
  }

  commitKey() {
    const message = this.compose(null, (writer) => {
      writer.uint(0xec2e0b9b);
      writer.long(this.exchangeId);
      writer.long(this.nextFingerprint);
    });
    this.key = this.nextKey;
    this.deliver(message);
  }

  compose(text, service) {
    const writer = new Writer();
    const random_id = randomBytes(8).readBigInt64LE().toString();
    writer.uint(0);
    writer.uint(0x1be31789);
    writer.buffer(randomBytes(15));
    writer.uint(151);
    writer.uint(this.received);
    writer.uint(this.sent);
    this.sent += 2;
    if(service) {
      writer.uint(0x73164160);
      writer.long(random_id);
      service(writer);
    } else {
      writer.uint(0x91cc4674);
      writer.uint(0);
      writer.long(random_id);
      writer.uint(0);
      writer.buffer(Buffer.from(text));
    }
    writer.view.setUint32(0, writer.offset - 4, true);
    const bytes = seal(this.key, writer.result, undefined, this.initiator ? 0 : 8);
    const envelope = {random_id, chat_id: this.chat.id, bytes, date: this.server.world.now};
    return service ? {_: 'encryptedMessageService', ...envelope} :
      {_: 'encryptedMessage', ...envelope, file: {_: 'encryptedFileEmpty'}};
  }

  deliver(message) {
    this.server.deliver(this.initiator ? this.chat.participant_id : this.chat.admin_id, {
      _: 'updateNewEncryptedMessage', qts: ++this.qts, message
    });
  }

  receive({random_id, data}, service) {
    const reader = new Reader(open(this.key, Buffer.from(data), this.initiator ? 8 : 0));
    const size = reader.uint();
    assert.ok(reader.bytes.length - size >= 16);
    assert.equal(reader.uint(), 0x1be31789);
    assert.ok(reader.buffer().length >= 15);
    assert.equal(reader.uint(), 151);
    const ack = reader.uint();
    assert.ok(ack <= this.sent && (this.sent - ack) % 2 === 0);
    assert.equal(reader.uint(), this.received);
    this.received += 2;
    assert.equal(reader.uint(), service ? 0x73164160 : 0x91cc4674);
    const flags = service ? 0 : reader.uint();
    assert.equal(String(reader.long()), String(random_id));
    if(service) {
      const action = reader.uint();
      if(action === 0x6fe1735b) {
        assert.equal(String(reader.long()), this.exchangeId);
        this.nextKey = this.exchange.computeSecret(Buffer.from(reader.buffer()));
        this.nextFingerprint = sha1(this.nextKey).readBigInt64LE(12).toString();
        assert.ok(this.nextFingerprint === String(reader.long()));
      } else if(action === 0xa82fdd63) {
        this.rotated = true;
      } else if(action === 0x511110b0) {
        this.resend = [reader.uint(), reader.uint()];
      } else if(action === 0xa1733aec) {
        this.ttl = reader.uint();
      } else if(action === 0x65614304) {
        this.deletedIds = reader.value('Vector<long>', 'deleted');
      } else {
        assert.equal(action, 0xf3048883);
        assert.equal(reader.uint(), 151);
      }
    } else {
      const ttl = reader.uint();
      this.messages.push({ttl, text: new TextDecoder().decode(reader.buffer())});
      if(flags & 512) {
        assert.equal(reader.uint(), 0x6abd9782);
        reader.buffer();
        reader.uint();
        reader.uint();
        reader.buffer();
        const length = reader.long();
        const key = Buffer.from(reader.buffer());
        const iv = Buffer.from(reader.buffer());
        this.plainFile = ige(this.encryptedFile, key, iv, true).subarray(0, length);
      }
    }
    return {_: 'messages.sentEncryptedMessage', date: this.server.world.now};
  }
}

function device({peer}, {server}) {
  const other = server.secretDevice;
  assert.equal(peer.chat_id, other.chat.id);
  assert.equal(String(peer.access_hash), other.chat.access_hash);
  return other;
}

export default {
  'messages.requestEncryption'({user_id, g_a}, {server, world, me, error}) {
    const user = world.peerFromInput(me, user_id, error);
    const other = new SecretDevice(server, me, user.user_id);
    other.active = other.connect(g_a);
    return {_: 'encryptedChatWaiting', ...other.chat};
  },
  'messages.acceptEncryption'(params, context) {
    const other = device(params, context);
    const result = other.connect(params.g_b);
    assert.ok(String(params.key_fingerprint) === other.fingerprint);
    return result;
  },
  'messages.sendEncryptedService'(params, context) {
    return device(params, context).receive(params, true);
  },
  'messages.uploadEncryptedFile'(params, context) {
    const {world, me, error} = context;
    const other = device(params, context);
    const {id, parts, key_fingerprint} = params.file;
    const big = params.file._ === 'inputEncryptedFileBigUploaded';
    const input = {_: big ? 'inputFileBig' : 'inputFile', id, parts};
    other.encryptedFile = Buffer.from(mediaOf(world).assembleUpload(me, input, error));
    const file = {_: 'encryptedFile', id, access_hash: '7001', size: other.encryptedFile.length, dc_id: 2, key_fingerprint};
    other.file = file;
    return file;
  },
  'messages.sendEncryptedFile'(params, context) {
    const other = device(params, context);
    assert.equal(String(params.file.id), String(other.file.id));
    assert.equal(String(params.file.access_hash), other.file.access_hash);
    other.receive(params, false);
    return {_: 'messages.sentEncryptedFile', date: context.world.now, file: other.file};
  },
  'messages.sendEncrypted'(params, context) {
    return device(params, context).receive(params, false);
  },
  'messages.setEncryptedTyping'(params, context) {
    device(params, context).typing = params.typing;
    return true;
  },
  'messages.readEncryptedHistory'(params, context) {
    device(params, context).read = params.max_date;
    return true;
  },
  'messages.receivedQueue'({max_qts}, {server}) {
    const other = server.secretDevice;
    assert.ok(max_qts <= other.qts);
    other.ack = max_qts;
    return [];
  },
  'messages.reportEncryptedSpam'(params, context) {
    device(params, context).reported = true;
    return true;
  },
  'messages.discardEncryption'({chat_id}, {server}) {
    const other = server.secretDevice;
    assert.equal(chat_id, other.chat.id);
    other.deleted = true;
    return true;
  }
};
