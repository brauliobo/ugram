import '@helpers/peerIdPolyfill';
import type {Authorization, ConnectedBot, WebAuthorization} from '@layer';
import {
  createActiveSessionsSnapshot,
  createWebSessionRows
} from '@components/vueTabs/activeSessionsModel';

function authorization(hash: number, current: boolean): Authorization.authorization {
  return {
    _: 'authorization',
    hash,
    app_name: 'Test app',
    app_version: '1.0',
    ip: '192.0.2.1',
    country: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: 'Browser',
    system_version: 'Test OS',
    platform: 'Web',
    pFlags: {current}
  } as Authorization.authorization;
}

function connectedBot(): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: 77,
    date: 1700000000,
    device: 'Browser',
    location: 'Testland'
  } as ConnectedBot.connectedBot;
}

function webAuthorization(hash: number, botId: number): WebAuthorization {
  return {
    _: 'webAuthorization',
    hash,
    bot_id: botId,
    domain: 'example.test',
    browser: 'Chromium',
    platform: 'Linux',
    ip: '192.0.2.2',
    region: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000
  } as WebAuthorization;
}

describe('active session view models', () => {
  it('separates the current session and keeps the connected bot before other sessions', () => {
    const snapshot = createActiveSessionsSnapshot([
      authorization(0, true),
      authorization(11, false)
    ], connectedBot());

    expect(snapshot.current?.id).toBe('0');
    expect(snapshot.current?.interactive).toBe(false);
    expect(snapshot.rows.map((row) => row.kind)).toEqual(['connectedBot', 'authorization']);
    expect(snapshot.rows[0].peerId).toBe((77 as UserId).toPeerId(false));
    expect(snapshot.rows[1].hash).toBe('11');
    expect(snapshot.rows[1].details).toBe('Browser, Test OS');
  });

  it('maps web sessions to peer rows with the cleanup metadata intact', () => {
    const [row] = createWebSessionRows([webAuthorization(21, 91)]);

    expect(row.kind).toBe('web');
    expect(row.id).toBe('21');
    expect(row.hash).toBe(21);
    expect(row.peerId).toBe((91 as UserId).toPeerId());
    expect(row.details).toBe('example.test, Chromium, Linux');
    expect(row.disabled).toBe(false);
  });
});
