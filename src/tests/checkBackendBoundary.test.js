import {describe, expect, it} from 'vitest';
import backend from '@backend';
import ListenerSetter from '@helpers/listenerSetter';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {
  analyzeSource,
  COMPOSITION_ROOT,
  evaluateBaseline,
  isUiBoundaryPath,
  RULES,
  ZERO_BASELINE_RULES
} from '../../scripts/check-backend-boundary.mjs';

describe('check-backend-boundary', () => {
  it('classifies UI vs worker-side paths accurately', () => {
    expect(isUiBoundaryPath('src/components/chat/input.js')).toBe(true);
    expect(isUiBoundaryPath('src/vue/auth/SignInCard.vue')).toBe(true);
    expect(isUiBoundaryPath('src/lib/appImManager.js')).toBe(true);
    expect(isUiBoundaryPath('src/lib/appDialogsManager/forumAndClick.js')).toBe(true);
    expect(isUiBoundaryPath('src/lib/calls/callsController.js')).toBe(true);
    expect(isUiBoundaryPath('src/ugram/multimodal/telegramAccounts.js')).toBe(true);

    expect(isUiBoundaryPath('src/lib/appManagers/appMessagesManager.js')).toBe(false);
    expect(isUiBoundaryPath('src/lib/mtproto/networker.js')).toBe(false);
    expect(isUiBoundaryPath('src/lib/storages/dialogs.js')).toBe(false);
    expect(isUiBoundaryPath('src/lib/mainWorker/index.worker.js')).toBe(false);
    expect(isUiBoundaryPath('src/ugram/appManagers/appUgramManager.js')).toBe(false);
    expect(isUiBoundaryPath('src/backend/index.js')).toBe(false);
    expect(isUiBoundaryPath('src/backends/telegram/index.js')).toBe(false);
  });

  it('detects every UI boundary rule', () => {
    const sample = `
      import apiManagerProxy from '@lib/apiManagerProxy';
      import getPeerId from '@appManagers/utils/peers/getPeerId';
      import mtproto from '@lib/mtproto/mtprotoworker';
      import {Message} from '@layer';
      import getProxiedManagers from '@lib/getProxiedManagers';
      rootScope.managers.appMessagesManager.getHistory(1);
      rootScope.addEventListener('history_append', () => {});
      const isPhoto = media._ === 'messageMediaPhoto';
    `;
    const findings = analyzeSource(sample, 'src/components/example.js');
    const rulesFound = new Set(findings.map((f) => f.rule));

    expect(rulesFound.has('ui_manager_access')).toBe(true);
    expect(rulesFound.has('ui_api_manager_proxy_import')).toBe(true);
    expect(rulesFound.has('ui_app_managers_import')).toBe(true);
    expect(rulesFound.has('ui_mtproto_import')).toBe(true);
    expect(rulesFound.has('ui_layer_import')).toBe(true);
    expect(rulesFound.has('ui_root_scope_events')).toBe(true);
    expect(rulesFound.has('ui_tl_constructor_literal')).toBe(true);
  });

  it('scans Vue templates (html and pug), multiple script blocks, managers params/aliases, TL switch/construction, and TL fields', () => {
    const vueHtml = `
      <script>
      export const meta = {appStickersManager: true};
      </script>
      <script setup>
      function init(managers) {
        switch(msg._) {
          case 'message': return {_: 'inputPeerEmpty'};
          case 'messageService': return msg.pFlags?.out || msg.access_hash || msg.file_reference;
        }
      }
      </script>
      <template>
        <StickerMedia :manager="controller.managers.appStickersManager" v-if="msg._ === 'message' && msg.pFlags?.out" />
      </template>
    `;
    const htmlFindings = analyzeSource(vueHtml, 'src/components/Example.vue');
    expect(htmlFindings.filter((f) => f.rule === 'ui_manager_access').length).toBeGreaterThanOrEqual(4);
    expect(htmlFindings.filter((f) => f.rule === 'ui_tl_constructor_literal').length).toBe(4);
    expect(htmlFindings.filter((f) => f.rule === 'ui_tl_field_access').length).toBe(4);

    const vuePug = `
      <template lang="pug">
      StickerMedia(:manager="controller.managers.appStickersManager" v-if="peer.pFlags?.verified")
      </template>
    `;
    const pugFindings = analyzeSource(vuePug, 'src/components/PugExample.vue');
    expect(pugFindings.some((f) => f.rule === 'ui_manager_access')).toBe(true);
    expect(pugFindings.some((f) => f.rule === 'ui_tl_field_access')).toBe(true);
  });

  it('detects backend importing UI (including src/lib backend paths) and contract importing provider outside composition root', () => {
    const badProvider = `import toast from '@components/toast';\nexport default toast;\n`;
    expect(analyzeSource(badProvider, 'src/backends/telegram/services/messages.js').map((f) => f.rule))
      .toContain('backend_imports_ui');
    expect(analyzeSource(badProvider, 'src/lib/appManagers/appMessagesManager.js').map((f) => f.rule))
      .toContain('backend_imports_ui');
    expect(analyzeSource(badProvider, 'src/lib/apiManagerProxy.js').map((f) => f.rule))
      .toContain('backend_imports_ui');
    expect(analyzeSource(badProvider, 'src/lib/calls/callsController.js').map((f) => f.rule))
      .toContain('backend_imports_ui');

    const badContract = `import {createTelegramProvider} from '../backends/telegram/index';\nexport default createTelegramProvider;\n`;
    expect(analyzeSource(badContract, 'src/backend/registry.js').map((f) => f.rule))
      .toContain('backend_contract_imports_provider');

    expect(analyzeSource(badContract, COMPOSITION_ROOT)).toEqual([]);

    const badMemoryImport = `import {createMemoryProvider} from '@/backends/memory';\nexport default createMemoryProvider;\n`;
    expect(analyzeSource(badMemoryImport, 'src/components/example.js').map((f) => f.rule))
      .toContain('backend_memory_import');
    expect(analyzeSource(badMemoryImport, 'src/backends/telegram/index.js').map((f) => f.rule))
      .toContain('backend_memory_import');
    expect(analyzeSource(badMemoryImport, 'src/backends/memory/index.js').map((f) => f.rule))
      .not.toContain('backend_memory_import');
  });

  it('fails when counts exceed baseline or when baseline is stale-high, and enforces zero baseline for backend_unknown_member', () => {
    const base = Object.fromEntries(RULES.map((r) => [r, ZERO_BASELINE_RULES.has(r) ? 0 : 5]));
    expect(evaluateBaseline({...base}, base).ok).toBe(true);

    const regressed = evaluateBaseline({...base, ui_manager_access: 6}, base);
    expect(regressed.ok).toBe(false);
    expect(regressed.regressions).toHaveLength(1);
    expect(regressed.regressions[0].guidance).toMatch(/contract/i);

    const stale = evaluateBaseline({...base, ui_manager_access: 4}, base);
    expect(stale.ok).toBe(false);
    expect(stale.staleHigh).toHaveLength(1);

    const unknownMemberAttempt = evaluateBaseline(
      {...base, backend_unknown_member: 1},
      {...base, backend_unknown_member: 10}
    );
    expect(unknownMemberAttempt.ok).toBe(false);
    expect(unknownMemberAttempt.regressions).toHaveLength(1);
    expect(unknownMemberAttempt.regressions[0].rule).toBe('backend_unknown_member');
    const unknownKindAttempt = evaluateBaseline(
      {...base, backend_unknown_kind: 1},
      {...base, backend_unknown_kind: 5}
    );
    expect(unknownKindAttempt.ok).toBe(false);
    expect(unknownKindAttempt.regressions).toHaveLength(1);
    expect(unknownKindAttempt.regressions[0].rule).toBe('backend_unknown_kind');
    expect(unknownKindAttempt.regressions[0].baseline).toBe(0);
  });

  it('detects backend_unknown_kind across imports, aliases, namespaces, destructuring, events, computed lookups, and Vue templates', () => {
    const sample = `
      import {ExtendedMediaKind, ExtendedMediaKind as EMK, ChatInviteKind} from '@backend/model';
      import * as kinds from '@backend/model/kinds.js';
      import {BACKEND_EVENTS} from '@backend';
      import {UI_EVENTS} from '@/ui/uiEvents';

      // Real bug fixtures
      const isMedia = k === ExtendedMediaKind.MEDIA;
      const isAliased = k === EMK.MEDIA;
      const isWebView = kind === ChatInviteKind.JOIN_WEB_VIEW;
      const isNs = k === kinds.TypingActionKind.NON_EXISTENT_TYPING;

      // Destructuring unknown member
      const {BOGUS_EVENT} = BACKEND_EVENTS;
      const badUi = UI_EVENTS.NO_SUCH_UI_EVENT;

      // Unchecked computed access vs checked map lookup
      const raw = ExtendedMediaKind[dynamicKey];
      const fallback = ExtendedMediaKind[dynamicKey] ?? ExtendedMediaKind.INVOICE;
      const guarded = ExtendedMediaKind[dynamicKey];
      if(guarded) {
        console.log(guarded);
      }

      // Valid members
      const ok = ExtendedMediaKind.PREVIEW;
      const okEv = BACKEND_EVENTS.PEER_FULL_UPDATE;
      const okUi = UI_EVENTS.RIGHT_SIDEBAR_TOGGLE;
      console.log(isMedia, isAliased, isWebView, isNs, BOGUS_EVENT, badUi, raw, fallback, ok, okEv, okUi);
    `;

    const findings = analyzeSource(sample, 'src/components/popups/paymentCheckoutController.js')
      .filter((f) => f.rule === 'backend_unknown_kind');
    const details = findings.map((f) => f.detail);

    expect(details).toContain('unknown member "MEDIA" on ExtendedMediaKind');
    expect(details.filter((d) => d === 'unknown member "MEDIA" on ExtendedMediaKind')).toHaveLength(2);
    expect(details).toContain('unknown member "JOIN_WEB_VIEW" on ChatInviteKind');
    expect(details).toContain('unknown member "NON_EXISTENT_TYPING" on TypingActionKind');
    expect(details).toContain('unknown destructured member "BOGUS_EVENT" on BACKEND_EVENTS');
    expect(details).toContain('unknown member "NO_SUCH_UI_EVENT" on UI_EVENTS');
    expect(details.some((d) => d.includes('unchecked computed access ExtendedMediaKind[...] bound to "raw"'))).toBe(true);
    expect(details.some((d) => d.includes('fallback') || d.includes('guarded'))).toBe(false);

    // Vue HTML & Pug templates using resolved script-setup imports
    const vueSample = `
      <script setup>
      import {ExtendedMediaKind as EMK} from '@backend/model';
      </script>
      <template lang="pug">
      div(v-if="kind === EMK.MEDIA || kind === EMK.PREVIEW")
      </template>
    `;
    const vueFindings = analyzeSource(vueSample, 'src/components/popups/Checkout.vue')
      .filter((f) => f.rule === 'backend_unknown_kind');
    expect(vueFindings).toHaveLength(1);
    expect(vueFindings[0].detail).toBe('template:unknown member "MEDIA" on ExtendedMediaKind');

    // Works in src/backends/* and tests (kindOnly) too
    const backendFindings = analyzeSource(
      `import {TypingActionKind} from '@backend/model/kinds.js';\nexport const x = TypingActionKind.NON_EXISTENT_TYPING;\n`,
      'src/backends/telegram/model/input/misc.js'
    ).filter((f) => f.rule === 'backend_unknown_kind');
    expect(backendFindings).toHaveLength(1);
    expect(backendFindings[0].detail).toBe('unknown member "NON_EXISTENT_TYPING" on TypingActionKind');
  });

  it('detects ui_tl_discriminator_read in JS and Vue templates while excluding _ identifiers, lodash-style calls, and harness/fixture files', () => {
    const sample = `
      const a = map.get(msg._);
      const b = msg?._ || 'fallback';
      const c = msg['_'];
      const d = fn(peer?.['_']);
      const {_: typeName} = item;
      const hasDisc = '_' in obj;
      // Excluded: standalone _ identifier and lodash-style _.map
      const ignored = [1, 2].map((_) => _ + 1);
      const lodash = _.get(obj, 'a');
      console.log(a, b, c, d, typeName, hasDisc, ignored, lodash);
    `;
    const findings = analyzeSource(sample, 'src/components/example.js')
      .filter((f) => f.rule === 'ui_tl_discriminator_read');
    expect(findings).toHaveLength(6);
    expect(findings.map((f) => f.detail)).toEqual(['._', '._', "['_']", "['_']", '{_: ...}', "'_' in"]);

    // Excluded in harness and fixture files
    expect(
      analyzeSource(sample, 'src/components/chat/fooE2eHarness.js').filter((f) => f.rule === 'ui_tl_discriminator_read')
    ).toEqual([]);
    expect(
      analyzeSource(sample, 'src/vue/settings/peerSelectorE2eFixtures.js').filter((f) => f.rule === 'ui_tl_discriminator_read')
    ).toEqual([]);

    // Vue template HTML and Pug
    const vueSample = `
      <template lang="pug">
      div(:data-type="msg._ || msg['_']" v-if="'_' in msg")
        span {{ _.debounce }}
      </template>
    `;
    const vueFindings = analyzeSource(vueSample, 'src/components/Example.vue')
      .filter((f) => f.rule === 'ui_tl_discriminator_read');
    expect(vueFindings).toHaveLength(3);
  });

  it('detects backend_unknown_member across aliases, destructuring, objects, views, model, events, constants, computed access, and property reads', () => {
    const badSample = `
      import backend from '@backend';

      // Real bug fixture: aliased domain calling nonexistent method
      const passwordManager = backend.privacy;
      passwordManager.getState();

      // Destructuring unknown member
      const {getState} = backend.privacy;
      getState();

      // Object whose values are domains
      const services = {pm: backend.privacy};
      services.pm.nonexistentMethod();

      // Multi-account / acknowledged / all views / supports
      backend.forAccount(2).peers.nope();
      backend.for(ref).peers.nope();
      backend.acknowledged.messages.notAMethod();
      backend.all.session.bogus();
      backend.supports('notARealFeature');

      // Model, events, constants
      backend.model.peer.notAHelper();
      backend.model.noSuchDomain.isUser();
      backend.events.notAnEventFn();
      const c = backend.constants.notAConstant;

      // Computed access cannot be checked
      const key = 'getPeer';
      backend.peers[key](123);

      // Method read as property without being called or passed as a function
      if(backend.peers.getPeer) {
        console.log('exists');
      }
      if(typeof backend.localHistory.getPeerStats === 'function') {
        console.log('guard');
      }
      const uncalled = backend.peers.getPeer;
      console.log(uncalled.id);
    `;

    const findings = analyzeSource(badSample, 'src/components/example.js');
    const unknown = findings.filter((f) => f.rule === 'backend_unknown_member');
    const details = unknown.map((f) => f.detail);

    expect(details).toContain('unknown member "getState" on backend.privacy');
    expect(details).toContain('unknown member "nonexistentMethod" on backend.privacy');
    expect(details).toContain('unknown member "nope" on backend.peers');
    expect(details).toContain('unknown feature "notARealFeature" passed to backend.supports()');
    expect(details).toContain('unknown member "notAMethod" on backend.messages');
    expect(details).toContain('unknown member "bogus" on backend.session');
    expect(details).toContain('unknown model function "notAHelper" on backend.model.peer');
    expect(details).toContain('unknown model domain "noSuchDomain" on backend.model');
    expect(details).toContain('unknown events method "notAnEventFn" on backend.events');
    expect(details).toContain('unknown constant "notAConstant" on backend.constants');
    expect(details.some((d) => d.includes('computed access backend.peers[...]'))).toBe(true);
    expect(details.some((d) => d.includes('method "backend.peers.getPeer" read as a property'))).toBe(true);
    expect(details.some((d) => d.includes('method "backend.localHistory.getPeerStats" read as a property'))).toBe(true);
    expect(details.some((d) => d.includes('bound to "uncalled" is never called'))).toBe(true);
  });

  it('allows valid contract methods, peeks, model functions, events, constants, views, and function passing', () => {
    const goodSample = `
      import backend from '@backend';

      export async function run(accountNumber, peers) {
        const accountBackend = backend.forAccount(accountNumber);
        const refBackend = backend.for(accountNumber);
        const peer = accountBackend.peers.peekPeer(123);
        const peer2 = refBackend.peers.peekPeer(123);
        const isUser = backend.model.peer.isUser(peer);
        const users = peers.filter(backend.model.peer.isUser);
        const unsub = backend.events.on('peers:update', () => {});
        const serviceId = backend.constants.servicePeerId;
        const hasCalls = backend.supports('calls');
        await backend.acknowledged.messages.getHistory({peerId: 123});
        await backend.all.session.stop();
        const bound = backend.peers.getPeer.bind(null);
        return {isUser, peer2, users, unsub, serviceId, hasCalls, bound};
      }
    `;

    const findings = analyzeSource(goodSample, 'src/components/goodExample.js');
    expect(findings.filter((f) => f.rule === 'backend_unknown_member')).toEqual([]);
    expect(findings.filter((f) => f.rule === 'ui_backend_domain_alias')).toEqual([]);
  });

  it('checks backend_unknown_member in Vue HTML and Pug templates including script-setup aliases', () => {
    const vueHtml = `
      <script setup>
      import backend from '@backend';
      const pm = backend.privacy;
      </script>
      <template>
        <div v-if="backend.peers?.peerId === 1">{{ pm.getState() }} {{ backend.peers.getPeer }}</div>
      </template>
    `;
    const htmlUnknown = analyzeSource(vueHtml, 'src/vue/call/GroupCallChat.vue')
      .filter((f) => f.rule === 'backend_unknown_member')
      .map((f) => f.detail);
    expect(htmlUnknown).toContain('template:unknown member "peerId" on backend.peers');
    expect(htmlUnknown).toContain('template:unknown member "getState" on backend.privacy');
    expect(htmlUnknown.some((d) => d.includes('template:method "backend.peers.getPeer" read as a property'))).toBe(true);

    const vuePug = `
      <script setup>
      import backend from '@backend';
      </script>
      <template lang="pug">
      div(v-if="backend.model.peer.bogusPredicate(peer)")
      </template>
    `;
    const pugUnknown = analyzeSource(vuePug, 'src/vue/call/PugCall.vue')
      .filter((f) => f.rule === 'backend_unknown_member')
      .map((f) => f.detail);
    expect(pugUnknown).toContain('template:unknown model function "bogusPredicate" on backend.model.peer');
  });

  it('detects ui_backend_domain_alias for variables, destructuring, objects, and assignments, but allows views', () => {
    const sample = `
      import backend from '@backend';

      const passwordManager = backend.privacy;
      const {users} = backend;
      const map = {history: backend.history};
      let callsSvc;
      callsSvc = backend.forAccount(2).calls;

      const view = backend.forAccount(2);
      view.peers.getPeer(1);
      passwordManager.getPasswordState();
      users.getUser(1);
      map.history.clearLocalHistory();
      callsSvc.getLivestreamCredentials({peerId: 1});
    `;
    const aliasFindings = analyzeSource(sample, 'src/components/aliasExample.js')
      .filter((f) => f.rule === 'ui_backend_domain_alias');
    expect(aliasFindings).toHaveLength(4);
    expect(aliasFindings.map((f) => f.detail)).toEqual([
      'const passwordManager = backend.privacy',
      'destructure backend.users',
      'object property history: backend.history',
      'assign backend.calls'
    ]);
  });

  it('detects ui_tl_right_name in UI scripts and Vue templates while ignoring unrelated DOM/UI strings and harnesses', () => {
    const sample = `
      import backend from '@backend';
      const a = backend.model.peer.hasRights(peer, 'send_photos');
      const b = backend.chats.hasRights(id, 'manage_call');
      const c = backend.model.peer.hasAdminRight(peer, 'anonymous');
      const d = backend.model.peer.hasBusinessBotRight(rights, 'delete_sent_messages');
      const map = {send_plain: 'UserRestrictionsSend', other: () => 'AdminRights.Other'};
      // Unrelated strings must not be flagged
      img.crossOrigin = 'anonymous';
      const filter = {id: 'other', label: 'Other'};
      console.log(a, b, c, d, map, filter);
    `;
    const findings = analyzeSource(sample, 'src/components/example.js')
      .filter((f) => f.rule === 'ui_tl_right_name');
    expect(findings.map((f) => f.detail)).toEqual([
      "'send_photos'",
      "'manage_call'",
      "'anonymous'",
      "'delete_sent_messages'",
      'send_plain:'
    ]);

    expect(
      analyzeSource(sample, 'src/vue/settings/userPermissionsE2eHarness.js').filter((f) => f.rule === 'ui_tl_right_name')
    ).toEqual([]);

    const vueSample = `
      <template>
        <div v-if="backend.model.peer.hasRights(peer, 'change_info')" />
      </template>
    `;
    const vueFindings = analyzeSource(vueSample, 'src/components/Example.vue')
      .filter((f) => f.rule === 'ui_tl_right_name');
    expect(vueFindings).toHaveLength(1);
    expect(vueFindings[0].detail).toBe('template:change_info');
  });

  it('detects ui_tl_constructor_name in UI scripts and Vue templates without double-counting constructor literals or flagging plain English words', () => {
    const sample = `
      import backend from '@backend';
      const a = backend.stickers.getLocalStickerSet('inputStickerSetTonGifts');
      const b = ['messageEntityPhone', \`inputPrivacyKeyBirthday\`];
      const map = {'messageActionChatCreate': 'ActionCreateGroup', mode: 'chatReactionsAll'};
      // Already counted by ui_tl_constructor_literal (must not double-count)
      const lit = {_: 'wallPaperNoFile'};
      const cmp = x._ === 'emojiGroup';
      switch(y._) {
        case 'messageActionPinMessage': break;
      }
      // Generic lowercase words, property-in checks, and harnesses are ignored
      const safe = ['user', 'error', 'photo', 'true'];
      const hasProp = 'storyReaction' in map;
      console.log(a, b, map, lit, cmp, safe, hasProp);
    `;
    const findings = analyzeSource(sample, 'src/components/example.js')
      .filter((f) => f.rule === 'ui_tl_constructor_name');
    expect(findings.map((f) => f.detail)).toEqual([
      "'inputStickerSetTonGifts'",
      "'messageEntityPhone'",
      "'inputPrivacyKeyBirthday'",
      "'messageActionChatCreate'",
      "'chatReactionsAll'"
    ]);

    expect(
      analyzeSource(sample, 'src/vue/settings/userPermissionsE2eHarness.js').filter((f) => f.rule === 'ui_tl_constructor_name')
    ).toEqual([]);

    const vueSample = `
      <template lang="pug">
      div(:checked="snapshot.mode === 'chatReactionsSome'" :data-lit="msg._ === 'emojiGroup'")
        StickerMedia(:set="stickerSet")
      </template>
    `;
    const vueFindings = analyzeSource(vueSample, 'src/components/Example.vue')
      .filter((f) => f.rule === 'ui_tl_constructor_name');
    expect(vueFindings).toHaveLength(1);
    expect(vueFindings[0].detail).toBe('template:chatReactionsSome');
  });
});

describe('mockBackend strictness', () => {
  it('rejects domains and methods that are not in BACKEND_CONTRACT', () => {
    expect(() => mockBackend({nonexistentDomain: {foo: () => {}}})).toThrow(/unknown backend domain "nonexistentDomain"/);
    expect(() => mockBackend({privacy: {getState: () => {}}})).toThrow(/unknown method "privacy\.getState"/);
  });

  it('allows valid contract methods and fails on unmocked backend calls unless explicitly opted out', async() => {
    const restore = mockBackend({
      privacy: {
        getTwoFactorState: async() => ({has_password: true})
      }
    });
    await expect(backend.privacy.getTwoFactorState()).resolves.toEqual({has_password: true});
    expect(() => backend.privacy.getGlobalSettings()).toThrow(/unmocked backend call "appPrivacyManager\.getGlobalPrivacySettings"/);
    restore();

    const optOutRestore = mockBackend({}, {allowUnmocked: ['getGlobalPrivacySettings']});
    await expect(backend.privacy.getGlobalSettings()).resolves.toBeUndefined();
    expect(() => backend.privacy.getTwoFactorState()).toThrow(/unmocked backend call "passwordManager\.getState"/);
    optOutRestore();

    const optOutAllRestore = mockBackend({}, {allowUnmocked: true});
    await expect(backend.privacy.getTwoFactorState()).resolves.toBeUndefined();
    optOutAllRestore();
  });

  it('supports strict events and constants overrides and restores them', () => {
    expect(() => mockBackend({events: {bogusEventFn: () => {}}})).toThrow(/unknown events method "events\.bogusEventFn"/);
    expect(() => mockBackend({constants: {notAConstant: 1}})).toThrow(/unknown provider constant "constants\.notAConstant"/);

    const origServiceId = backend.constants.servicePeerId;
    const calls = [];
    const restore = mockBackend({
      events: {
        on: (name, fn) => {
          calls.push([name, fn]);
          return () => {};
        }
      },
      constants: {
        servicePeerId: 999999
      }
    });
    expect(backend.constants.servicePeerId).toBe(999999);
    const fn = () => {};
    backend.events.on('peers:update', fn);
    expect(calls).toEqual([['peers:update', fn]]);
    restore();
    expect(backend.constants.servicePeerId).toBe(origServiceId);
  });

  it('ListenerSetter.own releases owned unsubscribes on removeAll and supports early release', () => {
    const ls = new ListenerSetter();
    let countA = 0;
    let countB = 0;
    const releaseA = ls.own(() => { countA++; });
    ls.own(() => { countB++; });

    releaseA();
    releaseA();
    expect(countA).toBe(1);
    expect(countB).toBe(0);

    ls.removeAll();
    ls.removeAll();
    expect(countA).toBe(1);
    expect(countB).toBe(1);
  });
});
