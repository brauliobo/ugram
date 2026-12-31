import {describe, expect, it} from 'vitest';
import {
  analyzeSource,
  COMPOSITION_ROOT,
  evaluateBaseline,
  isUiBoundaryPath,
  RULES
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
  });

  it('fails when counts exceed baseline or when baseline is stale-high', () => {
    const base = Object.fromEntries(RULES.map((r) => [r, 5]));
    expect(evaluateBaseline({...base}, base).ok).toBe(true);

    const regressed = evaluateBaseline({...base, ui_manager_access: 6}, base);
    expect(regressed.ok).toBe(false);
    expect(regressed.regressions).toHaveLength(1);
    expect(regressed.regressions[0].guidance).toMatch(/contract/i);

    const stale = evaluateBaseline({...base, ui_manager_access: 4}, base);
    expect(stale.ok).toBe(false);
    expect(stale.staleHigh).toHaveLength(1);
  });
});
