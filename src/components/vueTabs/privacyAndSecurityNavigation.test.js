import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';
import {
  createPrivacyAndSecurityNavigationController,
  PRIVACY_NAVIGATION_TARGETS
} from '@components/vueTabs/privacyAndSecurityNavigation';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createHarness() {
  const calls = [];
  const tabs = [];
  const navigation = {
    createTab(target) {
      const listeners = new Map();
      const tab = {
        target,
        listeners,
        eventListener: {
          addEventListener: (event, callback) => listeners.set(event, callback),
          removeEventListener: (event, callback) => {
            if(listeners.get(event) === callback) listeners.delete(event);
          }
        },
        open(payload) {
          calls.push({target, payload});
        }
      };
      tabs.push(tab);
      return tab;
    }
  };
  const passwordManager = {resendPasswordEmail: vi.fn(() => Promise.resolve())};
  const controller = createPrivacyAndSecurityNavigationController(((__m) => { mockBackend({privacy: {...__m.passwordManager, ...(__m.passwordManager?.check ? {checkPassword: __m.passwordManager.check} : {}), ...(__m.passwordManager?.getInputCheckPassword ? {buildPasswordCheck: __m.passwordManager.getInputCheckPassword} : {}), ...(__m.passwordManager?.getState ? {getPasswordState: __m.passwordManager.getState} : {}), ...(__m.passwordManager?.requestRecovery ? {requestPasswordRecovery: __m.passwordManager.requestRecovery} : {}), ...(__m.passwordManager?.updateSettings ? {updatePasswordSettings: __m.passwordManager.updateSettings} : {})}}); return __m; })({
    navigation,
    passwordManager,
    formatEmailPattern: (pattern) => `wrapped:${pattern}`
  }));
  return ((__m) => { mockBackend({privacy: {...__m.passwordManager, ...(__m.passwordManager?.check ? {checkPassword: __m.passwordManager.check} : {}), ...(__m.passwordManager?.getInputCheckPassword ? {buildPasswordCheck: __m.passwordManager.getInputCheckPassword} : {}), ...(__m.passwordManager?.getState ? {getPasswordState: __m.passwordManager.getState} : {}), ...(__m.passwordManager?.requestRecovery ? {requestPasswordRecovery: __m.passwordManager.requestRecovery} : {}), ...(__m.passwordManager?.updateSettings ? {updatePasswordSettings: __m.passwordManager.updateSettings} : {})}}); return __m; })({calls, tabs, controller, passwordManager});
}

describe('privacy and security navigation controller', () => {
  it('preserves route payloads for account actions and every privacy destination', () => {
    const {calls, controller} = createHarness();
    const state = {pFlags: {has_password: false}};
    controller.openBlockedUsers([11, 12]);
    controller.openTwoFactor(state);
    controller.openPasscode(false);
    controller.openActiveWebSessions([{hash: 1}], vi.fn());
    controller.openAutoDelete(86400, vi.fn());
    controller.openChangeLoginEmail(true);
    for(const tabId of ['about', 'addToGroups', 'birthday', 'calls', 'forwardMessages', 'phoneNumber', 'profilePhoto', 'savedMusic', 'voices']) {
      controller.openPrivacy(tabId, undefined, vi.fn());
    }
    expect(calls[0]).toEqual({target: PRIVACY_NAVIGATION_TARGETS.blockedUsers, payload: {peerIds: [11, 12]}});
    expect(calls[1]).toEqual({target: PRIVACY_NAVIGATION_TARGETS.twoFactorSetup, payload: {state}});
    expect(calls[2]).toEqual({target: PRIVACY_NAVIGATION_TARGETS.passcodeLock, payload: undefined});
    expect(calls[3].payload).toEqual([{hash: 1}]);
    expect(calls[4].payload.period).toBe(86400);
    expect(calls[5].payload).toEqual({isInitialSetup: true});
    expect(calls.slice(6).every(({payload}) => payload === undefined)).toBe(true);
  });

  it('routes password states and validates passcodes without blocking navigation', async () => {
    const {calls, controller, passwordManager} = createHarness();
    const protectedState = {pFlags: {has_password: true}};
    controller.openTwoFactor(protectedState);
    controller.openTwoFactor({pFlags: {has_password: false}, email_unconfirmed_pattern: 'a***@b.c'});
    controller.openPasscode(true);
    expect(calls[0].target).toBe(PRIVACY_NAVIGATION_TARGETS.twoFactorEnter);
    expect(calls[1].payload).toMatchObject({email: 'wrapped:a***@b.c', length: 6, isFirst: true});
    expect(passwordManager.resendPasswordEmail).toHaveBeenCalledOnce();
    const verify = vi.fn(() => Promise.resolve(true));
    await calls[2].payload.onSubmit('1234', undefined, {isMyPasscode: verify});
    expect(calls.at(-1).target).toBe(PRIVACY_NAVIGATION_TARGETS.passcodeLock);
  });

  it('forwards save events while mounted and removes all listeners on disposal', async () => {
    const {tabs, controller} = createHarness();
    const onSaved = vi.fn();
    const onDestroyed = vi.fn();
    controller.openPrivacy('lastSeen', {pFlags: {}}, onSaved);
    controller.openActiveWebSessions([], onDestroyed);
    tabs[0].listeners.get('privacy')(Promise.resolve('saved'));
    await Promise.resolve();
    expect(onSaved).toHaveBeenCalledWith('saved');
    controller.dispose();
    expect(tabs.every(({listeners}) => listeners.size === 0)).toBe(true);
    controller.openBlockedUsers([]);
    expect(tabs).toHaveLength(2);
  });

  it('opens passkeys through the same navigation stack and preserves its payload', () => {
    const {calls, controller} = createHarness();
    const passkeysController = {load: vi.fn()};
    controller.openPasskeys(passkeysController);
    expect(calls).toEqual([{
      target : PRIVACY_NAVIGATION_TARGETS.passkeys,
      payload: passkeysController
    }]);
  });

  it('keeps all privacy routes in the direct Vue navigation registry', () => {
    const directory = path.resolve('src/components/vueTabs');
    const bridge = path.join(directory, 'privacyAndSecurityBridge.js');
    const vue = readFileSync(path.join(directory, 'PrivacyAndSecurityTab.vue'), 'utf8');
    const tabs = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(existsSync(bridge)).toBe(false);
    expect(vue).toContain('createPrivacyAndSecurityNavigationController');
    expect(vue).toContain('navigationController.openPasskeys(passkeysController)');
    expect(vue).toContain('navigationController.dispose()');
    expect(tabs).toContain('[PRIVACY_NAVIGATION_TARGETS.passkeys]: AppPasskeysTab');
    expect(tabs).not.toContain('privacyAndSecurityBridge');
  });
});
