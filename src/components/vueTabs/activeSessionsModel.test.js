import '@helpers/peerIdPolyfill';
import {ACTIVE_SESSION_ROW_KIND, createActiveSessionsSnapshot, createWebSessionRows} from '@components/vueTabs/activeSessionsModel';

function authorization(hash, current) {
  return {
    _: 'authorization',
    app_name: 'Test app',
    app_version: '1.0',
    country: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: 'Browser',
    hash,
    ip: '192.0.2.1',
    pFlags: {current},
    platform: 'Web',
    system_version: 'Test OS'
  };
}

function connectedBot() {
  return {_: 'connectedBot', bot_id: 77, date: 1700000000, device: 'Browser', location: 'Testland'};
}

function webAuthorization(hash, botId) {
  return {
    _: 'webAuthorization',
    bot_id: botId,
    browser: 'Chromium',
    date_active: 1700000000,
    date_created: 1690000000,
    domain: 'example.test',
    hash,
    ip: '192.0.2.2',
    platform: 'Linux',
    region: 'Testland'
  };
}

describe('active session view models', () => {
  it('separates the current session and keeps the connected bot first', () => {
    const snapshot = createActiveSessionsSnapshot([
      authorization(0, true),
      authorization(11, false)
    ], connectedBot());
    expect(snapshot.current?.id).toBe('0');
    expect(snapshot.current?.interactive).toBe(false);
    expect(snapshot.rows.map((row) => row.kind)).toEqual([ACTIVE_SESSION_ROW_KIND.BUSINESS_BOT, ACTIVE_SESSION_ROW_KIND.AUTHORIZATION]);
    expect(snapshot.rows[0].peerId).toBe(77..toPeerId(false));
    expect(snapshot.rows[1].hash).toBe('11');
    expect(snapshot.rows[1].details).toBe('Browser, Test OS');
  });

  it('maps web sessions with manager mutation metadata intact', () => {
    const [row] = createWebSessionRows([webAuthorization(21, 91)]);
    expect(row).toMatchObject({
      details: 'example.test, Chromium, Linux',
      disabled: false,
      hash: 21,
      id: '21',
      kind: ACTIVE_SESSION_ROW_KIND.WEB,
      peerId: 91..toPeerId()
    });
  });
});
