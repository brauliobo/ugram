import {describe, expect, it} from 'vitest';
import {readChatChromeSnapshot, subscribeChatChrome} from './chatChrome';

describe('chat chrome snapshot', () => {
  it('reads peer flags, mute and ttl from local snapshots only', () => {
    const snapshot = readChatChromeSnapshot(11, {
      getAppConfig: () => ({freeze_since_date: 0}),
      getDialog: () => ({notify_settings: {_: 'peerNotifySettings', silent: true}, ttl_period: 3600}),
      getFullPeer: () => ({_: 'userFull', about: 'bio'}),
      getPeer: () => ({_: 'user', first_name: 'Ada', id: 11, pFlags: {}}),
      getPeerSettings: () => ({_: 'peerSettings', pFlags: {}}),
      getPrivacy: () => ({disallowed_stargifts: {}}),
      getScheduled: () => [1, 2]
    });
    expect(snapshot.isBot).toBe(false);
    expect(snapshot.canSend).toBe(true);
    expect(snapshot.peerMuted).toBe(true);
    expect(snapshot.autoDeletePeriod).toBe(3600);
    expect(snapshot.scheduledMids).toEqual([1, 2]);
    expect(snapshot.fullPeer.about).toBe('bio');
  });

  it('subscribes to injected accessors without touching managers', () => {
    const unsubs = [];
    const subscribe = () => {
      unsubs.push(true);
      return () => unsubs.pop();
    };
    const accessor = () => ({subscribe});
    const unsubscribe = subscribeChatChrome(11, () => {}, {
      getDialogAccessor: accessor,
      getFullPeerAccessor: accessor,
      getPeerAccessor: accessor,
      getPrivacyAccessor: accessor,
      getPeerSettingsAccessor: accessor,
      getScheduledAccessor: accessor
    });
    expect(unsubs).toHaveLength(6);
    unsubscribe();
    expect(unsubs).toHaveLength(0);
  });
});
