import {readMedia, writeMedia} from '@appManagers/secretChats/files';
import {randomBytes, nextRandomUint} from '@helpers/random';
import bufferConcats from '@helpers/bytes/bufferConcats';
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import cryptoWorker from '@lib/crypto/cryptoMessagePort';
import {MessageKeyUtils} from '@lib/mtproto/messageKeyUtils';
import {TLSerialization, TLDeserialization} from '@lib/mtproto/tl_utils';

export const layer = 151;
const wrapper = 0x1be31789;
const service = 0x73164160;
const text = 0x91cc4674;
const actions = {
  ttl:     [0xa1733aec, 'Int'],
  notify:  [0xf3048883, 'Int'],
  delete:  [0x65614304, 'Ids'],
  commit:  [0xec2e0b9b, 'Long', 'Long'],
  abort:   [0xdd05ec6b, 'Long'],
  flush:   [0x6719e45c],
  accept:  [0x6fe1735b, 'Long', 'Bytes', 'Long'],
  read:    [0x0c4f40be, 'Ids'],
  resend:  [0x511110b0, 'Int', 'Int'],
  request: [0xf3c9611b, 'Long', 'Bytes'],
  noop:    [0xa82fdd63]
};

export function check(valid) {
  if(!valid) throw new Error('INVALID_SECRET_MESSAGE');
}

function serialize(chat, message) {
  const writer = new TLSerialization();
  writer.storeInt(wrapper);
  writer.storeBytes(randomBytes(15));
  writer.storeInt(Math.min(chat.layer, layer));
  writer.storeInt(chat.incoming);
  writer.storeInt(chat.outgoing);
  if(message.action) {
    writer.storeInt(service);
    writer.storeLong(message.id);
    const [constructor, ...fields] = actions[message.action];
    writer.storeInt(constructor);
    fields.forEach((type, i) => {
      if(type === 'Ids') writer.storeObject(message.args[i], 'Vector<long>');
      else writer['store' + type](message.args[i]);
    });
  } else {
    writer.storeInt(text);
    writer.storeInt(message.media ? 512 : 0);
    writer.storeLong(message.id);
    writer.storeInt(message.ttl);
    writer.storeString(message.text);
    if(message.media) writeMedia(writer, message.media);
  }
  return writer.getBytes();
}

class SecretReader extends TLDeserialization {
  readInt() {
    check(this.offset + 4 <= this.byteView.length);
    return super.readInt();
  }

  fetchIds() {
    check(this.readInt() === 0x1cb5c415);
    const count = this.readInt();
    check(count >= 0 && count <= (this.byteView.length - this.offset) / 8);
    return Array.from({length: count}, () => String(this.fetchLong()));
  }
}

function parse(bytes) {
  const reader = new SecretReader(bytes);
  check(reader.readInt() === wrapper && reader.fetchBytes().length >= 15);
  const packet = {layer: reader.readInt(), ack: reader.readInt(), seq: reader.readInt()};
  check(packet.layer >= 73);
  const type = reader.readInt() >>> 0;
  if(type === service) {
    packet.id = String(reader.fetchLong());
    const constructor = reader.readInt() >>> 0;
    packet.action = Object.keys(actions).find((key) => actions[key][0] === constructor);
    if(!packet.action) return {...packet, action: 'unknown'};
    packet.args = actions[packet.action].slice(1).map((field) => reader['fetch' + field]());
  } else {
    check(type === text || type === 0x36b091de);
    const flags = reader.readInt();
    packet.id = String(reader.fetchLong());
    packet.ttl = reader.readInt();
    check(packet.ttl >= 0 && packet.ttl <= 31536000);
    packet.text = new TextDecoder().decode(reader.fetchBytes());
    if(flags & 512) {
      packet.media = readMedia(reader);
      if(packet.media) packet.text ||= packet.media.caption;
      else packet.action = 'unknown';
    }
  }
  check(reader.offset <= bytes.length);
  return packet;
}

function fingerprint(value) {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigInt64(0, BigInt(value), true);
  return bytes;
}

async function transform(key, msgKey, direction, data, method) {
  const {aesKey, aesIv} = await MessageKeyUtils.getAesKeyIv(key, msgKey, direction);
  return cryptoWorker.invokeCrypto(method, data, aesKey, aesIv);
}

export async function encrypt(chat, message) {
  const bytes = serialize(chat, message);
  const padding = 12 + (16 - bytes.length % 16) % 16 + (nextRandomUint(8) % 4) * 16;
  const data = new Uint8Array(4 + bytes.length + padding);
  new DataView(data.buffer).setUint32(0, bytes.length, true);
  data.set(bytes, 4);
  data.set(randomBytes(padding), 4 + bytes.length);
  const direction = !chat.creator;
  const msgKey = await MessageKeyUtils.getMsgKey(chat.key, data, direction);
  const cipher = await transform(chat.key, msgKey, direction, data, 'aes-encrypt');
  return bufferConcats(fingerprint(chat.key_fingerprint), msgKey, cipher);
}

export async function decrypt(chat, bytes) {
  check(bytes.length >= 40 && bytes.length % 16 === 8);
  const active = [chat, chat.exchange, chat.previous].find((candidate) =>
    candidate?.key && bytesCmpConstTime(fingerprint(candidate.key_fingerprint), bytes.subarray(0, 8)));
  check(active);
  const msgKey = bytes.subarray(8, 24);
  const data = await transform(active.key, msgKey, chat.creator, bytes.slice(24), 'aes-decrypt');
  check(bytesCmpConstTime(msgKey, await MessageKeyUtils.getMsgKey(active.key, data, chat.creator)));
  const length = new DataView(data.buffer, data.byteOffset).getUint32(0, true);
  const padding = data.length - length - 4;
  check(!(length % 4) && padding >= 12 && padding <= 1024);
  return {...parse(data.slice(4, length + 4)), fingerprint: active.key_fingerprint};
}
