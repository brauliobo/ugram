import {afterEach, describe, expect, it} from 'vitest';
import {createMirrorHub} from '@lib/apiManagerProxy/mirrorHub';
import {getTelegramProxy, setTelegramProxy} from '@/backends/telegram/transport';
import {getLockScreenPort, getNavigationPort} from '@lib/uiHostPort';
import {getUserPreferencesPort} from '@lib/userPreferencesPort';
import {
  getCallAudioAssetPort,
  getCallDevicePreferencesPort,
  getGroupCallAudioAssetPort,
  getPttControllerPort
} from '@lib/calls/ports';
import {rendererSpellcheckManager} from '@/ugram/spellcheck/rendererSpellcheck';
import rootScope from '@lib/rootScope';
import {appSettings} from '@stores/appSettings';
import {getPeer, getPeerAccessor} from '@stores/peers';
import usePremium from '@stores/premium';
import {registerUiPorts, unregisterUiPorts} from '@/ui/registerUiPorts';

function createFakeProxy() {
  const mirrorHub = createMirrorHub();
  return {
    mirrorHub,
    mirrors: mirrorHub.mirrors,
    subscribeMirror: (name, listener) => mirrorHub.subscribe(name, listener),
    getState: () => mirrorHub.mirrors.state,
    getPeer: (peerId) => mirrorHub.mirrors.peers[peerId]
  };
}

describe('UI startup wiring (registerUiPorts)', () => {
  const originalProxy = getTelegramProxy();

  afterEach(() => {
    unregisterUiPorts();
    setTelegramProxy(originalProxy);
  });

  it('registers all ports, rejects double registration, and propagates settings, peer, and premium updates to stores', () => {
    const fakeProxy = createFakeProxy();
    setTelegramProxy(fakeProxy);

    const unregister = registerUiPorts();
    expect(() => registerUiPorts()).toThrow(/already registered/i);

    // Every UI port is registered
    expect(typeof getNavigationPort().reload).toBe('function');
    expect(typeof getNavigationPort().navigateToUrl).toBe('function');
    expect(typeof getLockScreenPort().lock).toBe('function');
    expect(typeof getLockScreenPort().unlock).toBe('function');
    expect(typeof getUserPreferencesPort().getNamespace).toBe('function');
    expect(typeof getCallDevicePreferencesPort().getPrefs).toBe('function');
    expect(typeof getCallDevicePreferencesPort().clearStaleDevice).toBe('function');
    expect(typeof getCallAudioAssetPort()).toBe('function');
    expect(typeof getGroupCallAudioAssetPort()).toBe('function');
    expect(typeof getPttControllerPort()).toBe('function');
    expect(typeof rendererSpellcheckManager._prefs?.getNamespace).toBe('function');

    // 1. Settings update reaches appSettings store
    const prevAnimations = appSettings.animationsEnabled;
    const nextAnimations = !prevAnimations;
    rootScope.dispatchEventSingle('settings_updated', {
      key: 'settings.animationsEnabled',
      value: nextAnimations,
      settings: {...appSettings, animationsEnabled: nextAnimations}
    });
    expect(appSettings.animationsEnabled).toBe(nextAnimations);

    // 2. Peer mirror update reaches peers store synchronously
    const seenPeers = [];
    const peerAccessor = getPeerAccessor(555001);
    const unsubPeer = peerAccessor.subscribe((peer) => seenPeers.push(peer));
    const user = {_: 'user', id: 555001, first_name: 'StartupTest'};
    fakeProxy.mirrors.peers[555001] = user;
    fakeProxy.mirrorHub.emit('peers', {peerId: 555001});
    expect(getPeer(555001)).toBe(user);
    expect(seenPeers.at(-1)).toBe(user);
    unsubPeer();

    // 3. Premium update reaches premium store synchronously
    const premiumAccessor = usePremium();
    const seenPremium = [];
    const unsubPremium = premiumAccessor.subscribe((value) => seenPremium.push(value));
    rootScope.dispatchEventSingle('premium_toggle', true);
    expect(premiumAccessor()).toBe(true);
    expect(seenPremium.at(-1)).toBe(true);
    rootScope.dispatchEventSingle('premium_toggle', false);
    expect(premiumAccessor()).toBe(false);
    unsubPremium();

    // Unregistering tears down ports cleanly
    unregister();
    expect(() => getNavigationPort()).toThrow(/has not been registered/i);
    expect(() => getLockScreenPort()).toThrow(/has not been registered/i);
    expect(() => getUserPreferencesPort()).toThrow(/has not been registered/i);
    expect(() => getCallDevicePreferencesPort()).toThrow(/has not been registered/i);
  });
});
