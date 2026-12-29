import rootScope from '@lib/rootScope';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {deserializeGroupCallMessage, serializeGroupCallMessage} from '@lib/calls/e2e/groupCallMessage';
import {randomLong} from '@helpers/random';

// If a conference poller hasn't reached the server in this long while the call
// is alive, the watchdog forces recovery. Comfortably past the poll cadences
// (chain 1.5s, participants 5s) so transient network hiccups don't trip it.
const E2E_SYNC_STALL_MS = 15000;
// How often the watchdog checks for the stall above.
const E2E_WATCHDOG_INTERVAL_MS = 5000;

export const e2eConferenceMethods = {
  // ===== E2E (conference) hookup =====
  attachE2e(worker, selfUserId) {
    this.e2e = worker;
    this.selfUserId = selfUserId;
    this.onEncryptedGroupCallMessage = (event) => {
      if(String(event.groupCallId) !== String(this.id) || !this.e2e) return;
      void this.receiveEncryptedGroupCallMessage(event.fromId, event.encryptedMessage);
    };
    rootScope.addEventListener('group_call_encrypted_message', this.onEncryptedGroupCallMessage);
    worker.addEventListener('status', (ev) => {
      this.e2eStatus = ev.status;
      this.dispatchEvent('e2eStatus', ev.status);
      const members = (ev.status?.groupState?.participants || [])
        .map((p) => p.userId.toString())
        .sort()
        .join(',');
      if(members !== this.prevConferenceMembers) {
        this.prevConferenceMembers = members;
        void this.refreshConferenceParticipants();
      }
    });
    worker.addEventListener('pendingOutbound', () => {
      void this.flushE2eOutbound();
    });
    worker.addEventListener('callFailed', (ev) => {
      this.log.error('e2e: callFailed — hanging up; reason:', ev?.message);
      this.hangUp(true);
    });
    worker.addEventListener('recvDiag', (ev) => {
      const mappedUser = this.e2eUserBySsrc.get(ev.ssrc >>> 0);
      this.log.warn('e2e recv diagnostic:', ev.reason, ev.sustained ? '(SUSTAINED)' : '', 'ssrc', ev.ssrc >>> 0, 'mappedUser', mappedUser !== undefined ? mappedUser.toString() : '(none)', ev.message || '');
      if(ev.sustained) {
        this.reportConferenceBug(ev.reason === 'unmapped' ?
          'inbound media undecryptable — unmapped SSRC (participant seen but not heard)' :
          'inbound media failed to decrypt (stale key?)', {
          ssrc: ev.ssrc >>> 0,
          mappedUser: mappedUser !== undefined ? mappedUser.toString() : null,
          message: ev.message
        });
      }
    });
    rootScope.addEventListener('group_call_chain_blocks', ({callId, subChainId, blocks, nextOffset}) => {
      if(callId !== this.id || !this.e2e) {
        return;
      }
      void this.deliverE2eChainBlocks(subChainId, blocks);
      if(typeof nextOffset === 'number' && (subChainId === 0 || subChainId === 1)) {
        this.e2eChainOffsets[subChainId] = Math.max(this.e2eChainOffsets[subChainId], nextOffset);
      }
    });
    this.startE2eChainPolling();
  },

  async sendGroupCallMessage(message, entities) {
    if(!this.e2e) {
      return this.managers.appGroupCallsManager.sendGroupCallMessage(this.id, {message, entities});
    }
    const randomId = randomLong();
    const prepared = typeof message === 'string' ? {text: message, entities} : message;
    const payload = serializeGroupCallMessage(randomId, prepared);
    const encryptedMessage = await this.e2e.encryptGroupCallMessage(payload);
    const result = await this.managers.appGroupCallsManager.sendGroupCallEncryptedMessage(this.id, encryptedMessage);
    const decoded = deserializeGroupCallMessage(payload);
    if(decoded) {
      this.saveEncryptedGroupCallMessage(randomId, decoded.message, true);
    }
    return result;
  },

  saveEncryptedGroupCallMessage(randomId, message, self = false, fromId) {
    const key = String(randomId);
    if(this.encryptedMessageIds.has(key)) return;
    const id = this.nextEncryptedMessageId--;
    this.encryptedMessageIds.set(key, id);
    let from = fromId;
    if(self) {
      const selfPeerId = this.selfUserId && typeof this.selfUserId.toPeerId === 'function' ?
        this.selfUserId.toPeerId(false) : undefined;
      from = selfPeerId && this.managers.appPeersManager.getOutputPeer ?
        this.managers.appPeersManager.getOutputPeer(selfPeerId) : {
          _: 'peerUser',
          user_id: this.selfUserId
        };
    }
    this.managers.appGroupCallsManager.saveGroupCallMessage({_: 'inputGroupCall', id: this.id}, {
      _: 'groupCallMessage',
      id,
      from_id: from,
      message,
      date: Math.floor(Date.now() / 1000),
      pFlags: {}
    });
  },

  async receiveEncryptedGroupCallMessage(fromId, encryptedMessage) {
    try {
      const fromPeerId = getPeerId(fromId);
      const payload = await this.e2e.decryptGroupCallMessage(fromPeerId.toUserId(), encryptedMessage);
      const decoded = deserializeGroupCallMessage(payload);
      if(!decoded) return;
      const from = this.managers.appPeersManager.getOutputPeer ?
        this.managers.appPeersManager.getOutputPeer(fromPeerId) : fromId;
      this.saveEncryptedGroupCallMessage(decoded.randomId, decoded.message, false, from);
    } catch(error) {
      this.log.warn('decrypt group-call message failed', error);
    }
  },

  startE2eChainPolling() {
    if(this.e2eChainPollInterval) {
      return;
    }
    this.lastChainPollAt = this.lastParticipantsRefreshAt = Date.now();
    const tick = () => { void this.pollE2eChain(); };
    tick();
    this.e2eChainPollInterval = setInterval(tick, 1500);
    if(!this.conferenceParticipantsInterval) {
      this.conferenceParticipantsInterval = setInterval(() => {
        void this.refreshConferenceParticipants();
      }, 5000);
    }
    if(!this.e2eWatchdogInterval) {
      this.e2eWatchdogInterval = setInterval(() => {
        this.e2eWatchdogTick();
      }, E2E_WATCHDOG_INTERVAL_MS);
    }
  },

  stopE2eChainPolling() {
    if(this.e2eChainPollInterval) {
      clearInterval(this.e2eChainPollInterval);
      this.e2eChainPollInterval = undefined;
    }
    if(this.conferenceParticipantsInterval) {
      clearInterval(this.conferenceParticipantsInterval);
      this.conferenceParticipantsInterval = undefined;
    }
    if(this.e2eWatchdogInterval) {
      clearInterval(this.e2eWatchdogInterval);
      this.e2eWatchdogInterval = undefined;
    }
  },

  async refreshConferenceParticipants() {
    if(!this.e2e || this.refreshingConferenceParticipants) {
      return;
    }
    if(this.connectionState === 'closed') {
      return;
    }
    this.refreshingConferenceParticipants = true;
    try {
      const fetched = await this.managers.appGroupCallsManager.refreshConferenceParticipants(this.id);
      if(fetched) {
        this.lastParticipantsRefreshAt = Date.now();
      }
    } catch(err) {
      this.log.warn('refreshConferenceParticipants', err);
    } finally {
      this.refreshingConferenceParticipants = false;
    }
  },

  async pollE2eChain() {
    if(!this.e2e) {
      return;
    }
    if(!this.groupCall) {
      const cached = await this.managers.appGroupCallsManager
        .getGroupCall(this.id)
        .catch(() => undefined);
      if(cached && cached._ === 'groupCall') {
        this.groupCall = cached;
        this.dispatchEvent('state', this.state);
      }
    }
    const input = this.toInputGroupCall();
    if(!input) {
      this.notePollBail(this.groupCall ? 'groupCall discarded' : 'groupCall missing');
      return;
    }
    this.notePollBail('');
    this.lastChainPollAt = Date.now();
    await Promise.all([0, 1].map(async(sub) => {
      const subChainId = sub;
      try {
        const updates = await this.managers.appCallsManager.getGroupCallChainBlocks(
          input,
          subChainId,
          this.e2eChainOffsets[subChainId],
          16
        );
        if(updates._ !== 'updates' && updates._ !== 'updatesCombined') {
          return;
        }
        for(const u of updates.updates) {
          if(u._ !== 'updateGroupCallChainBlocks') {
            continue;
          }
          if(u.sub_chain_id !== subChainId) {
            continue;
          }
          if(u.blocks?.length) {
            await this.deliverE2eChainBlocks(subChainId, u.blocks);
          }
          if(typeof u.next_offset === 'number') {
            this.e2eChainOffsets[subChainId] = u.next_offset;
          }
        }
      } catch(err) {
        this.log.warn('pollE2eChain: subchain', subChainId, err);
      }
    }));
  },

  notePollBail(reason) {
    if(reason === this.lastPollBailReason) {
      return;
    }
    const wasBailing = !!this.lastPollBailReason;
    this.lastPollBailReason = reason;
    if(reason) {
      this.log.warn('pollE2eChain: not polling —', reason);
    } else if(wasBailing) {
      this.log('pollE2eChain: reached server, resuming');
    }
  },

  e2eWatchdogTick() {
    if(!this.e2e || this.connectionState === 'closed' || this.recoveringConferenceSync) {
      return;
    }
    const now = Date.now();
    const chainStall = now - this.lastChainPollAt;
    const participantsStall = now - this.lastParticipantsRefreshAt;
    if(chainStall < E2E_SYNC_STALL_MS && participantsStall < E2E_SYNC_STALL_MS) {
      return;
    }
    this.log.warn(
      'conference sync stalled — chainPoll',
      Math.round(chainStall / 1000) + 's ago,',
      'participants',
      Math.round(participantsStall / 1000) + 's ago;',
      'lastBail:',
      this.lastPollBailReason || '(none)',
      '— forcing recovery'
    );
    this.reportConferenceBug('conference sync stalled (pollers not reaching the server)', {
      chainStallSec: Math.round(chainStall / 1000),
      participantsStallSec: Math.round(participantsStall / 1000),
      lastBail: this.lastPollBailReason || '(none)'
    });
    void this.recoverConferenceSync();
  },

  reportConferenceBug(reason, details) {
    const now = Date.now();
    if(now - (this.reportedBugAt.get(reason) || 0) < 60000) {
      return;
    }
    this.reportedBugAt.set(reason, now);
    const payload = Object.assign({reason, at: new Date(now).toISOString(), callId: String(this.id)}, details);
    this.log.error('CONFERENCE BUG —', reason, payload);
    try {
      console.warn(
        '%c⚠ TELEGRAM CONFERENCE BUG',
        'background:#c0392b;color:#fff;font-weight:bold;padding:2px 6px;border-radius:3px',
        `\n${reason}\n→ run downloadLogs() and send the file`,
        payload
      );
      const g = self;
      (g.__conferenceBugs ??= []).push(payload);
      g.__conferenceBug = payload;
    } catch(err) {}
  },

  reportMediaTransportStall(details) {
    this.reportConferenceBug('media transport stalled — ICE connected but DTLS did not complete (no audio/video)', details);
  },

  async recoverConferenceSync() {
    if(this.recoveringConferenceSync) {
      return;
    }
    this.recoveringConferenceSync = true;
    try {
      if(this.groupCall && this.groupCall._ === 'groupCall') {
        await this.managers.appGroupCallsManager.saveGroupCall(this.groupCall)
          .catch((err) => this.log.warn('recoverConferenceSync: saveGroupCall', err));
      }
      const fresh = await this.managers.appGroupCallsManager.getGroupCallFull(this.id, true)
        .catch((err) => {
          this.log.warn('recoverConferenceSync: getGroupCallFull failed', err);
          return undefined;
        });
      if(fresh && fresh._ === 'groupCall') {
        this.groupCall = fresh;
      }
      await Promise.all([this.pollE2eChain(), this.refreshConferenceParticipants()]);
    } finally {
      this.recoveringConferenceSync = false;
    }
  },

  async flushE2eOutbound() {
    if(!this.e2e) {
      return;
    }
    const input = this.toInputGroupCall();
    if(!input) {
      return;
    }
    let messages;
    try {
      messages = await this.e2e.pullOutbound();
    } catch(err) {
      this.log.error('flushE2eOutbound: pullOutbound failed', err);
      return;
    }
    for(const bytes of messages) {
      try {
        await this.managers.appCallsManager.sendConferenceCallBroadcast(input, bytes);
      } catch(err) {
        this.log.error('flushE2eOutbound: sendConferenceCallBroadcast failed', err);
      }
    }
  },

  async deliverE2eChainBlocks(subChainId, blocks) {
    if(!this.e2e) {
      return;
    }
    if(subChainId === 0) {
      for(const block of blocks) {
        try {
          await this.e2e.applyBlock({serverBlock: block});
        } catch(err) {
          this.log.error('deliverE2eChainBlocks: applyBlock failed', err);
        }
      }
    } else if(subChainId === 1) {
      for(const b of blocks) {
        try {
          await this.e2e.receiveInbound({serverMessage: b});
        } catch(err) {
          this.log.error('deliverE2eChainBlocks: receiveInbound failed', err);
        }
      }
    } else {
      this.log.warn('deliverE2eChainBlocks: unknown sub_chain_id', subChainId);
    }
  },

  attachE2eTransform(direction, target, kind, channelId, logLabel) {
    if(!this.e2e || target.transform) {
      return;
    }
    try {
      target.transform = this.e2e.newRtcScriptTransform({direction, channelId, kind});
    } catch(err) {
      this.log.error(logLabel, err);
    }
  },

  attachE2eRecvTransform(receiver, kind, channelId = 0) {
    this.attachE2eTransform('recv', receiver, kind, channelId, 'attachE2eRecvTransform');
  },

  attachE2eSendTransform(sender, kind, channelId = 0) {
    this.attachE2eTransform('send', sender, kind, channelId, 'attachE2eSendTransform');
  },

  registerE2eUserSsrc(userId, ssrc) {
    const normalized = ssrc >>> 0;
    if(this.e2eUserBySsrc.get(normalized) === userId) {
      return;
    }
    this.e2eUserBySsrc.set(normalized, userId);
    this.syncSsrcMapToWorker();
  },

  syncSsrcMapToWorker() {
    if(!this.e2e) {
      return;
    }
    const entries = [];
    for(const [ssrc, userId] of this.e2eUserBySsrc) {
      entries.push([ssrc, userId]);
    }
    void this.e2e.setSsrcUsers(entries).catch((err) => {
      this.log.warn('syncSsrcMapToWorker failed', err);
    });
  },

  toInputGroupCall() {
    const c = this.groupCall;
    if(!c || c._ === 'groupCallDiscarded') {
      return undefined;
    }
    return {_: 'inputGroupCall', id: c.id, access_hash: c.access_hash};
  }
};
