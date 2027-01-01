import {E2eCall} from '@lib/calls/e2e/call';
import {ensureCryptoReady, randomBytes} from '@lib/calls/e2e/crypto';
import {emojiFingerprint} from '@lib/calls/e2e/emojiFingerprint';
import {deserializeGroupCallMessage, serializeGroupCallMessage} from '@/backends/telegram/calls/e2e/groupCallMessage';
import {PrivateKey} from '@lib/calls/e2e/keys';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';
import {peerUser} from '../chat';

function selfParticipant(user, key, {canRemoveUsers = true} = {}) {
  return {
    userId: BigInt(user.id),
    publicKey: key.publicKeyBytes,
    canAddUsers: true,
    canRemoveUsers,
    version: 0
  };
}

/** A scripted conference participant holding its own real Ed25519 key and TdE2E state. */
export class ConferencePeer {
  chain0Offset = 0;
  chain1Offset = 0;
  nextMsgSeq = 1;

  constructor(server, user) {
    this.server = server;
    this.calls = groupCallsOf(server);
    this.user = user;
  }

  async createKey() {
    await ensureCryptoReady();
    this.privateKey = PrivateKey.fromSeed(randomBytes(32));
  }

  async start() {
    await this.createKey();
    const zeroLocal = await E2eCall.createZeroBlock(this.privateKey, {
      participants: [selfParticipant(this.user, this.privateKey)],
      externalPermissions: 3
    });
    this.call = this.calls.createConference(this.user.id);
    const {serverBlock} = this.calls.appendBlock(this.call, 0, zeroLocal, {relay: false});
    this.chain0Offset = 1;
    this.calls.join(this.call, this.user.id, peerUser(this.user), {muted: true});
    this.e2e = await E2eCall.create(BigInt(this.user.id), this.privateKey, serverBlock);
    this.flushOutbound();
    return this.call;
  }

  async join(call, {relayBlock = true, canRemoveUsers} = {}) {
    await this.createKey();
    this.call = call;
    const tip = call.chains[0].at(-1);
    const selfAddLocal = await E2eCall.createSelfAddBlock(
      this.privateKey, tip, selfParticipant(this.user, this.privateKey, {canRemoveUsers})
    );
    const {serverBlock, nextOffset} = this.calls.appendBlock(call, 0, selfAddLocal, {relay: relayBlock});
    this.chain0Offset = nextOffset;
    this.calls.join(call, this.user.id, peerUser(this.user), {muted: true});
    this.e2e = await E2eCall.create(BigInt(this.user.id), this.privateKey, serverBlock);
    this.flushOutbound({relay: relayBlock});
  }

  invite(targetUser) {
    this.call.invitedUsers.add(targetUser.id);
    const otherParticipants = [...this.call.participants.values()].map((p) => p.peer);
    return this.server.world.send(this.user.id, peerUser(targetUser), {
      action: {
        _: 'messageActionConferenceCall',
        pFlags: {active: true},
        call_id: this.call.id,
        other_participants: otherParticipants
      }
    }).message;
  }

  flushOutbound({relay = true} = {}) {
    let sent = 0;
    for(const bytes of this.e2e.pullOutbound()) {
      this.calls.appendBlock(this.call, 1, bytes, {relay, skipUserId: this.user.id});
      this.chain1Offset = this.call.chains[1].length;
      ++sent;
    }
    return sent;
  }

  async sync({relay = true} = {}) {
    let changed = true;
    while(changed) {
      changed = false;
      while(this.chain0Offset < this.call.chains[0].length) {
        const block = this.call.chains[0][this.chain0Offset++];
        await this.e2e.applyBlockBytes(block);
        changed = true;
      }
      while(this.chain1Offset < this.call.chains[1].length) {
        const broadcast = this.call.chains[1][this.chain1Offset++];
        await this.e2e.receiveInbound(broadcast);
        changed = true;
      }
      if(this.flushOutbound({relay})) {
        changed = true;
      }
    }
  }

  async sendEncryptedMessage(toUser, text) {
    const payload = serializeGroupCallMessage(String(Date.now() * 1000 + this.nextMsgSeq++), {text, entities: []});
    const encrypted = await this.e2e.encrypt(0, payload, 0);
    this.server.deliver(toUser.id, {
      _: 'updateGroupCallEncryptedMessage',
      call: this.calls.input(this.call, toUser.id),
      from_id: peerUser(this.user),
      encrypted_message: encrypted
    });
  }

  async decryptMessage(fromUser, encryptedBytes) {
    const plain = await this.e2e.decrypt(BigInt(fromUser.id), 0, encryptedBytes);
    return deserializeGroupCallMessage(plain)?.message?.text;
  }

  /** Signs the removal and hands it to the server, which relays it without judging the signer's rights. */
  async submitRemoval(targetUser, {relayBlock = true} = {}) {
    const remaining = this.e2e.getGroupState().participants.filter((p) => p.userId !== BigInt(targetUser.id));
    const localBlock = await this.e2e.buildChangeStateBlock({
      participants: remaining,
      externalPermissions: 3
    });
    return this.calls.appendBlock(this.call, 0, localBlock, {relay: relayBlock, skipUserId: this.user.id});
  }

  async removeParticipant(targetUser, {relayBlock = true} = {}) {
    const {serverBlock, nextOffset} = await this.submitRemoval(targetUser, {relayBlock});
    this.chain0Offset = nextOffset;
    await this.e2e.applyBlockBytes(serverBlock);
    this.flushOutbound({relay: relayBlock});
    this.calls.leave(this.call, peerUser(targetUser));
  }

  emojis() {
    const hash = this.e2e.getVerificationState().emojiHash;
    return hash ? emojiFingerprint(hash) : [];
  }

  destroy() {
    this.privateKey?.destroy();
  }
}
