import {strict as assert} from 'node:assert';
import {createCipheriv} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {webSocket} from '../../fakes/webSocket';
import {decodeMessage, encode, Writer} from '../codec';
import {constructorOf} from '../schema';
import {Exchange, identity} from './exchange';
import {open, seal} from './crypto';

const stream = (header) => createCipheriv('aes-256-ctr', header.subarray(8, 40), header.subarray(40, 56));
const gzip = (data) => encode('Object', {_: 'gzip_packed', packed_data: gzipSync(data)});

export class DataCenter {
  keys = new Map();
  exchanges = [];
  WebSocket = webSocket((send) => new Connection(this, send));

  /**
   * `tamper`: what is wrong in the first key exchange: the `prime`, the server's `publicValue` or the `proof` of the new key.
   * `alter` ({text, into}, same length): the first message carrying `text` is changed on the wire to
   * carry `into`, while its msg_key still attests the original.
   */
  constructor(server, {tamper, alter} = {}) {
    Object.assign(this, identity(), {server, tamper, alter});
  }

  alterOnce(plain) {
    const at = this.alter && !this.altered ? plain.indexOf(this.alter.text) : -1;
    if(at < 0) return plain;
    this.altered = true;
    const altered = Buffer.from(plain);
    altered.write(this.alter.into, at);
    return altered;
  }
}

class Connection {
  seq = 0;

  constructor(dc, send) {
    this.dc = dc;
    this.server = dc.server;
    this.sendBytes = send;
  }

  close() {
    this.disconnect?.();
  }

  receive(bytes) {
    try {
      if(!this.input) {
        assert.equal(bytes.length, 64);
        this.input = stream(bytes);
        this.output = stream(bytes.slice().reverse());
        assert.equal(this.input.update(bytes).readUInt32LE(56), 0xefefefef);
        return;
      }
      const frame = this.input.update(bytes);
      const long = frame[0] === 127;
      const words = long ? frame.readUIntLE(1, 3) : frame[0];
      const packet = frame.subarray(long ? 4 : 1);
      assert.equal(packet.length, words * 4);
      if(packet.readBigUInt64LE() === 0n) this.plain(packet);
      else this.encrypted(packet);
    } catch(error) {
      this.server.fail(error);
    }
  }

  reply(packet) {
    const words = packet.length / 4;
    const header = words < 127 ? Buffer.of(words) : Buffer.of(127, words, words >> 8, words >> 16);
    this.sendBytes(this.output.update(Buffer.concat([header, packet])));
  }

  plain(packet) {
    assert.equal(packet.readUInt32LE(16), packet.length - 20);
    const call = decodeMessage(packet.subarray(20));
    if(call.method === 'req_pq_multi') this.exchange = new Exchange(this.dc, call.params.nonce);
    const body = this.exchange.answer(call);
    const writer = new Writer();
    writer.long(0);
    writer.long((this.server.nextServerMessageId += 4n) + 1n);
    writer.uint(body.length);
    writer.raw(body);
    this.reply(writer.result);
  }

  encrypted(packet) {
    const id = packet.subarray(0, 8).toString('hex');
    const auth = this.dc.keys.get(id);
    assert.ok(auth, 'unknown authorization key');
    const data = open(auth.key, packet);
    assert.ok(auth.salt.equals(data.subarray(0, 8)), 'invalid server salt');
    const session = data.subarray(8, 16);
    if(!this.disconnect) {
      this.authKey = id;
      this.dcId = auth.dcId;
      this.connectionType = 'client';
      this.session = session;
      this.disconnect = this.server.connect(this);
    }
    assert.equal(this.authKey, id);
    const messageId = String(data.readBigUInt64LE(16));
    if(!this.session.equals(session)) {
      this.session = session;
      this.server.send(this, encode('Object', {
        _: 'new_session_created', first_msg_id: messageId, unique_id: '1', server_salt: auth.salt.readBigInt64LE()
      }));
    }
    const length = data.readUInt32LE(28);
    const padding = data.length - 32 - length;
    assert.ok(padding >= 12 && padding <= 1024 && length % 4 === 0);
    this.server.receive(this, messageId, data.subarray(32, 32 + length));
  }

  send(messageId, bytes) {
    const {salt, key} = this.dc.keys.get(this.authKey);
    const writer = new Writer();
    writer.raw(salt);
    writer.raw(this.session);
    writer.long(BigInt(messageId) + 1n);
    const rpc = Buffer.from(bytes).readUInt32LE() === (constructorOf('rpc_result').id >>> 0);
    writer.uint(rpc ? 2 * this.seq++ + 1 : 2 * this.seq);
    const body = rpc ? gzip(Buffer.concat([bytes.subarray(0, 12), gzip(bytes.subarray(12))])) : bytes;
    writer.uint(body.length);
    writer.raw(body);
    this.reply(seal(key, writer.result, (plain) => this.dc.alterOnce(plain)));
  }
}
