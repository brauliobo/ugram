import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createSettingsOverviewProfileController, SETTINGS_OVERVIEW_PROFILE_ACTIONS} from './settingsOverviewProfileController';

function deferred() {
  let reject;
  let resolve;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    reject = rejectPromise;
    resolve = resolvePromise;
  });
  return {promise, reject, resolve};
}

function createFixture() {
  const peerId = 17;
  let peer = {
    first_name: 'Casey',
    last_name: 'River',
    phone: '15550000000',
    photo: {id: 'peer-photo'},
    pFlags: {premium: true},
    status: {_: 'userStatusOnline', expires: 42},
    username: 'casey'
  };
  let fullPeer;
  const peerSource = createObservableSnapshot(0);
  const fullSource = createObservableSnapshot(undefined);
  const settingsSource = createObservableSnapshot({qrCode: {selectedThemeId: 'night'}});
  const requests = [];
  const sourceCleanups = [vi.fn(), vi.fn(), vi.fn()];
  let requestVersion = 0;
  const peers = {
    getPeer: () => peer,
    source: {
      subscribe(listener) {
        const unsubscribe = peerSource.subscribe(listener);
        return () => {
          unsubscribe();
          sourceCleanups[0]();
        };
      }
    }
  };
  const accessor = () => fullPeer;
  accessor.subscribe = (listener) => {
    const unsubscribe = fullSource.subscribe((value) => listener(value));
    return () => {
      unsubscribe();
      sourceCleanups[1]();
    };
  };
  const fullPeers = {
    getAccessor: () => accessor,
    request: vi.fn((_peerId, overwrite) => {
      const version = ++requestVersion;
      const request = deferred();
      requests.push({overwrite, request});
      return request.promise.then((value) => {
        if(version !== requestVersion) return fullPeer;
        fullPeer = value;
        fullSource.setSnapshot(value);
        return value;
      });
    })
  };
  const appSettings = {
    getSnapshot: settingsSource.getSnapshot,
    subscribe(listener) {
      const unsubscribe = settingsSource.subscribe(listener);
      return () => {
        unsubscribe();
        sourceCleanups[2]();
      };
    }
  };
  return {
    appSettings,
    fullPeers,
    peerId,
    peers,
    requests,
    sourceCleanups,
    setPeer(next) {
      peer = next;
      peerSource.setSnapshot(peerSource.getSnapshot() + 1);
    },
    setSettings: settingsSource.setSnapshot
  };
}

describe('settings overview profile controller', () => {
  it('exposes neutral profile, avatar, status, and account summary data', () => {
    const fixture = createFixture();
    const controller = createSettingsOverviewProfileController(fixture);
    const snapshot = controller.getSnapshot();

    expect(snapshot).toMatchObject({
      account: {phone: '15550000000', premium: true, username: 'casey'},
      avatar: {hasImage: true, initials: 'CR', peerId: 17},
      loading: true,
      name: 'Casey River',
      status: {expires: 42, kind: 'online'}
    });
    controller.dispose();
  });

  it('publishes peer, full-profile, and settings changes reactively', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewProfileController(fixture);
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    fixture.setPeer({...fixture.peers.getPeer(), first_name: 'Taylor'});
    fixture.setSettings({qrCode: {selectedThemeId: 'day'}});
    const refresh = controller.refresh();
    fixture.requests[0].request.resolve({about: 'Account bio', profile_photo: {id: 'full-photo'}});
    await refresh;

    expect(snapshots.at(-1)).toMatchObject({
      account: {about: 'Account bio'},
      avatar: {photo: {id: 'full-photo'}},
      loading: false,
      name: 'Taylor River'
    });
    expect(snapshots.at(-1).actions[0]).toMatchObject({id: 'qr', intent: {themeId: 'day'}});
    controller.dispose();
  });

  it('routes QR, Edit, and Logout through intent callbacks', () => {
    const fixture = createFixture();
    const actions = {edit: vi.fn(), logout: vi.fn(), qr: vi.fn()};
    const controller = createSettingsOverviewProfileController({...fixture, actions});

    controller.runAction('qr');
    controller.runAction('edit');
    controller.runAction('logout');

    expect(actions.qr).toHaveBeenCalledWith({peerId: 17, themeId: 'night', type: SETTINGS_OVERVIEW_PROFILE_ACTIONS.qr}, expect.any(Object));
    expect(actions.edit).toHaveBeenCalledWith({peerId: 17, type: SETTINGS_OVERVIEW_PROFILE_ACTIONS.edit}, expect.any(Object));
    expect(actions.logout).toHaveBeenCalledWith({peerId: 17, type: SETTINGS_OVERVIEW_PROFILE_ACTIONS.logout}, expect.any(Object));
    controller.dispose();
  });

  it('ignores stale refresh completions', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewProfileController(fixture);
    const first = controller.refresh();
    const second = controller.refresh(true);

    fixture.requests[1].request.resolve({about: 'Latest'});
    await second;
    fixture.requests[0].request.reject(new Error('stale'));
    await first;

    expect(controller.getSnapshot()).toMatchObject({account: {about: 'Latest'}, error: undefined, loading: false});
    controller.dispose();
  });

  it('publishes the current refresh error without losing cached profile data', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewProfileController(fixture);
    const refresh = controller.refresh(true);
    const failure = new Error('Profile unavailable');
    fixture.requests[0].request.reject(failure);
    await refresh;

    expect(controller.getSnapshot()).toMatchObject({
      account: {username: 'casey'},
      error: failure,
      loading: false,
      name: 'Casey River'
    });
    controller.dispose();
  });

  it('cleans source subscriptions and suppresses disposed async updates', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewProfileController(fixture);
    const listener = vi.fn();
    controller.subscribe(listener);
    const refresh = controller.refresh();
    listener.mockClear();
    controller.dispose();
    fixture.setPeer({...fixture.peers.getPeer(), first_name: 'Ignored'});
    fixture.setSettings({qrCode: {selectedThemeId: 'ignored'}});
    fixture.requests[0].request.resolve({about: 'Ignored'});
    await refresh;

    expect(listener).not.toHaveBeenCalled();
    expect(controller.disposed).toBe(true);
    fixture.sourceCleanups.forEach((cleanup) => expect(cleanup).toHaveBeenCalledOnce());
  });

  it('has no framework, DOM, popup, or raw API dependency', () => {
    const source = readFileSync(resolve('src/vue/settings/settingsOverviewProfileController.js'), 'utf8');

    expect(source).not.toMatch(/solid-js|from 'vue'|document\.|window\.|Popup|invokeApi|SettingsOverviewTab/);
    expect(source).toMatch(/@stores\/peers/);
    expect(source).toMatch(/@stores\/fullPeers/);
    expect(source).not.toMatch(/@stores\/appSettings/);
  });
});
