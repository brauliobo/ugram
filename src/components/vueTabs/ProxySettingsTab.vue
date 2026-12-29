<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import radioStyles from '@components/staticRadio.module.scss';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getPlatformProxy} from '@/ugram/platform';
import StandardSelect from '@/vue/common/StandardSelect.vue';

const PROXY_TYPE_OPTIONS = [
  {value: 'socks5', label: 'SOCKS5'},
  {value: 'http', label: 'HTTP'}
];

const props = defineProps({
  proxyApi: {type: Object, required: false},
  tab: {type: Object, required: false}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);

i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function resolveProxyApi() {
  const api = props.proxyApi || getPlatformProxy();
  if(
    api &&
    typeof api.getState === 'function' &&
    typeof api.setEnabled === 'function' &&
    typeof api.setActive === 'function' &&
    typeof api.saveProxy === 'function' &&
    typeof api.deleteProxy === 'function' &&
    typeof api.testProxy === 'function'
  ) {
    return api;
  }
  return null;
}

const api = resolveProxyApi();
const isDesktopSupported = Boolean(api);

const enabled = ref(false);
const activeId = ref(null);
const proxies = ref([]);
const loading = ref(false);
const busy = ref(false);
const errorMessage = ref('');
const probeResults = ref({});

const editorOpen = ref(false);
const editingId = ref(null);
const draftType = ref('socks5');
const draftHost = ref('');
const draftPort = ref('1080');
const draftUsername = ref('');
const draftPassword = ref('');
const formError = ref('');
const formProbe = ref(null);

const canToggleProxy = computed(() => {
  return isDesktopSupported && !busy.value && (enabled.value || proxies.value.length > 0);
});

const editorTitle = computed(() => editingId.value ? 'Edit Proxy' : 'Add Proxy');

function applyState(nextState) {
  if(!nextState || typeof nextState !== 'object') return;
  enabled.value = Boolean(nextState.enabled);
  activeId.value = nextState.activeId || null;
  proxies.value = Array.isArray(nextState.proxies) ? nextState.proxies.map((item) => ({...item})) : [];
}

async function loadState() {
  if(!api) return;
  loading.value = true;
  errorMessage.value = '';
  try {
    const state = await api.getState();
    if(lifecycle.disposed) return;
    applyState(state);
  } catch(error) {
    if(!lifecycle.disposed) {
      errorMessage.value = error?.message || 'Failed to load proxy settings.';
    }
  } finally {
    if(!lifecycle.disposed) loading.value = false;
  }
}

async function toggleEnabled(event) {
  if(!api || busy.value) return;
  const nextValue = Boolean(event?.target?.checked);
  busy.value = true;
  errorMessage.value = '';
  try {
    const state = await api.setEnabled(nextValue);
    if(!lifecycle.disposed) applyState(state);
  } catch(error) {
    if(!lifecycle.disposed) {
      errorMessage.value = error?.message || 'Failed to update proxy status.';
    }
  } finally {
    if(!lifecycle.disposed) busy.value = false;
  }
}

async function selectProxy(proxyId) {
  if(!api || busy.value || activeId.value === proxyId) return;
  busy.value = true;
  errorMessage.value = '';
  try {
    const state = await api.setActive(proxyId);
    if(!lifecycle.disposed) applyState(state);
  } catch(error) {
    if(!lifecycle.disposed) {
      errorMessage.value = error?.message || 'Failed to switch active proxy.';
    }
  } finally {
    if(!lifecycle.disposed) busy.value = false;
  }
}

function openAddForm() {
  editingId.value = null;
  draftType.value = 'socks5';
  draftHost.value = '';
  draftPort.value = '1080';
  draftUsername.value = '';
  draftPassword.value = '';
  formError.value = '';
  formProbe.value = null;
  editorOpen.value = true;
}

function openEditForm(proxy) {
  editingId.value = proxy.id;
  draftType.value = proxy.type === 'http' ? 'http' : 'socks5';
  draftHost.value = proxy.host || '';
  draftPort.value = String(proxy.port || '');
  draftUsername.value = proxy.username || '';
  draftPassword.value = proxy.password || '';
  formError.value = '';
  formProbe.value = null;
  editorOpen.value = true;
}

function closeForm() {
  editorOpen.value = false;
  editingId.value = null;
  formError.value = '';
  formProbe.value = null;
}

function validateDraft() {
  const host = draftHost.value.trim();
  const port = Number.parseInt(String(draftPort.value).trim(), 10);
  if(!host) {
    formError.value = 'Server host is required.';
    return null;
  }
  if(!Number.isInteger(port) || port < 1 || port > 65535) {
    formError.value = 'Port must be a number between 1 and 65535.';
    return null;
  }
  formError.value = '';
  return {
    ...(editingId.value ? {id: editingId.value} : {}),
    type: draftType.value === 'http' ? 'http' : 'socks5',
    host,
    port,
    username: draftUsername.value.trim(),
    password: draftPassword.value
  };
}

async function saveForm() {
  if(!api || busy.value) return;
  const payload = validateDraft();
  if(!payload) return;
  busy.value = true;
  errorMessage.value = '';
  try {
    const state = await api.saveProxy(payload);
    if(lifecycle.disposed) return;
    applyState(state);
    closeForm();
  } catch(error) {
    if(!lifecycle.disposed) {
      formError.value = error?.message || 'Failed to save proxy.';
    }
  } finally {
    if(!lifecycle.disposed) busy.value = false;
  }
}

async function testDraftConnection() {
  if(!api) return;
  const payload = validateDraft();
  if(!payload) return;
  formProbe.value = {status: 'testing', latencyMs: null, error: null};
  try {
    const result = await api.testProxy(payload);
    if(lifecycle.disposed) return;
    formProbe.value = result?.ok ?
      {status: 'ok', latencyMs: result.latencyMs, error: null} :
      {status: 'error', latencyMs: null, error: result?.error || 'Unreachable'};
  } catch(error) {
    if(!lifecycle.disposed) {
      formProbe.value = {status: 'error', latencyMs: null, error: error?.message || 'Connection failed'};
    }
  }
}

async function testSavedProxy(proxy) {
  if(!api) return;
  probeResults.value = {
    ...probeResults.value,
    [proxy.id]: {status: 'testing', latencyMs: null, error: null}
  };
  try {
    const result = await api.testProxy(proxy.id);
    if(lifecycle.disposed) return;
    probeResults.value = {
      ...probeResults.value,
      [proxy.id]: result?.ok ?
        {status: 'ok', latencyMs: result.latencyMs, error: null} :
        {status: 'error', latencyMs: null, error: result?.error || 'Unreachable'}
    };
  } catch(error) {
    if(!lifecycle.disposed) {
      probeResults.value = {
        ...probeResults.value,
        [proxy.id]: {status: 'error', latencyMs: null, error: error?.message || 'Connection failed'}
      };
    }
  }
}

async function removeProxy(proxy) {
  if(!api || busy.value) return;
  busy.value = true;
  errorMessage.value = '';
  try {
    const state = await api.deleteProxy(proxy.id);
    if(lifecycle.disposed) return;
    applyState(state);
    const nextProbes = {...probeResults.value};
    delete nextProbes[proxy.id];
    probeResults.value = nextProbes;
    if(editingId.value === proxy.id) {
      closeForm();
    }
  } catch(error) {
    if(!lifecycle.disposed) {
      errorMessage.value = error?.message || 'Failed to delete proxy.';
    }
  } finally {
    if(!lifecycle.disposed) busy.value = false;
  }
}

function getProxyBadgeText(proxy) {
  const probe = probeResults.value[proxy.id];
  if(probe?.status === 'testing') return 'Testing...';
  if(probe?.status === 'ok') return `${probe.latencyMs} ms`;
  if(probe?.status === 'error') return probe.error || 'Unreachable';
  if(enabled.value && activeId.value === proxy.id) return 'Connected';
  return 'Idle';
}

function getProxyBadgeTone(proxy) {
  const probe = probeResults.value[proxy.id];
  if(probe?.status === 'testing') return 'proxy-badge-pending';
  if(probe?.status === 'ok') return 'proxy-badge-ok';
  if(probe?.status === 'error') return 'proxy-badge-error';
  if(enabled.value && activeId.value === proxy.id) return 'proxy-badge-active';
  return 'proxy-badge-idle';
}

function handleTypeChange(value) {
  const nextType = value === 'http' ? 'http' : 'socks5';
  const prevType = draftType.value;
  draftType.value = nextType;
  if(!editingId.value && ((prevType === 'socks5' && draftPort.value === '1080') || (prevType === 'http' && draftPort.value === '8080'))) {
    draftPort.value = nextType === 'http' ? '8080' : '1080';
  }
}

onMounted(() => {
  props.tab?.container?.classList.add('proxy-settings-container');
  if(isDesktopSupported) {
    void loadState();
  }
});

onBeforeUnmount(() => {
  props.tab?.container?.classList.remove('proxy-settings-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.proxy-settings-tab(data-testid="proxy-settings-tab")
  .sidebar-left-section-container(v-if="!isDesktopSupported" data-testid="proxy-web-notice")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .proxy-web-banner
            .proxy-web-banner-title Desktop App Required
            p.proxy-web-banner-body Custom SOCKS5 and HTTP proxy routing is available in the Ugram Electron desktop app. Web browsers do not allow pages to override network proxy settings directly.

  .sidebar-left-section-container(data-testid="proxy-toggle-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.no-subtitle.hover-effect.proxy-toggle-row
            .row-title-row.row-row
              .row-title Use Proxy
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="proxy-use-toggle"
                    aria-label="Use Proxy"
                    :checked="enabled"
                    :disabled="!canToggleProxy"
                    @change="toggleEnabled"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content Route Ugram connections through your selected SOCKS5 or HTTP proxy server.

  .proxy-error-banner(v-if="errorMessage" role="alert" data-testid="proxy-error-banner") {{ errorMessage }}

  .sidebar-left-section-container(v-if="isDesktopSupported" data-testid="proxy-list-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .proxy-section-header
            .sidebar-left-h2.sidebar-left-section-name Connections
            button.proxy-action-btn.proxy-action-primary(
              type="button"
              data-testid="proxy-add-button"
              :disabled="busy"
              @click="openAddForm"
            )
              span.tgico(aria-hidden="true") {{ getIconContent('add') }}
              span Add Proxy

          .proxy-empty-state(v-if="loading" data-testid="proxy-loading") {{ t('Loading') }}
          .proxy-empty-state(v-else-if="!proxies.length" data-testid="proxy-empty-state") No proxy servers configured yet. Add a SOCKS5 or HTTP proxy to get started.

          .proxy-list(v-else="" data-testid="proxy-list")
            .proxy-item(
              v-for="proxy in proxies"
              :key="proxy.id"
              data-testid="proxy-item"
              :data-proxy-id="proxy.id"
              :class="{'proxy-item-active': proxy.id === activeId}"
            )
              button.proxy-item-select(
                type="button"
                role="radio"
                :aria-checked="proxy.id === activeId"
                :data-testid="'proxy-select-' + proxy.id"
                @click="selectProxy(proxy.id)"
              )
                span(:class="[radioStyles.Radio, proxy.id === activeId ? radioStyles.checked : '']")
                .proxy-item-meta
                  .proxy-item-headline
                    span.proxy-type-pill {{ proxy.type.toUpperCase() }}
                    span.proxy-endpoint {{ proxy.host }}:{{ proxy.port }}
                  .proxy-item-subline
                    span.proxy-badge(
                      data-testid="proxy-status-badge"
                      :class="getProxyBadgeTone(proxy)"
                    ) {{ getProxyBadgeText(proxy) }}
                    span.proxy-auth-tag(v-if="proxy.username") Auth: {{ proxy.username }}

              .proxy-item-actions
                button.proxy-action-btn(
                  type="button"
                  data-testid="proxy-test-button"
                  :disabled="probeResults[proxy.id]?.status === 'testing'"
                  @click="testSavedProxy(proxy)"
                ) Test
                button.proxy-action-btn(
                  type="button"
                  data-testid="proxy-edit-button"
                  :disabled="busy"
                  @click="openEditForm(proxy)"
                ) {{ t('Edit') }}
                button.proxy-action-btn.proxy-action-danger(
                  type="button"
                  data-testid="proxy-delete-button"
                  :disabled="busy"
                  @click="removeProxy(proxy)"
                ) {{ t('Delete') }}

  .sidebar-left-section-container(v-if="isDesktopSupported && editorOpen" data-testid="proxy-editor-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          form.proxy-editor-form(data-testid="proxy-editor-form" @submit.prevent="saveForm")
            .sidebar-left-h2.sidebar-left-section-name {{ editorTitle }}

            .proxy-field
              label.proxy-field-label(for="proxy-form-type") Connection Type
              StandardSelect(
                id="proxy-form-type"
                select-test-id="proxy-form-type"
                aria-label="Connection Type"
                :model-value="draftType"
                :options="PROXY_TYPE_OPTIONS"
                full-width
                @change="handleTypeChange"
              )

            .proxy-field-grid
              .proxy-field
                label.proxy-field-label(for="proxy-form-host") Server
                input#proxy-form-host.proxy-input(
                  type="text"
                  data-testid="proxy-form-host"
                  placeholder="127.0.0.1"
                  :value="draftHost"
                  @input="draftHost = $event.target.value"
                )
              .proxy-field
                label.proxy-field-label(for="proxy-form-port") Port
                input#proxy-form-port.proxy-input(
                  type="number"
                  min="1"
                  max="65535"
                  data-testid="proxy-form-port"
                  placeholder="1080"
                  :value="draftPort"
                  @input="draftPort = $event.target.value"
                )

            .proxy-field
              label.proxy-field-label(for="proxy-form-username") {{ t('Username') }} (optional)
              input#proxy-form-username.proxy-input(
                type="text"
                autocomplete="off"
                data-testid="proxy-form-username"
                :value="draftUsername"
                @input="draftUsername = $event.target.value"
              )

            .proxy-field
              label.proxy-field-label(for="proxy-form-password") Password (optional)
              input#proxy-form-password.proxy-input(
                type="password"
                autocomplete="new-password"
                data-testid="proxy-form-password"
                :value="draftPassword"
                @input="draftPassword = $event.target.value"
              )

            .proxy-form-error(v-if="formError" role="alert" data-testid="proxy-form-error") {{ formError }}

            .proxy-form-probe(v-if="formProbe" role="status" data-testid="proxy-form-probe")
              span.proxy-badge(
                :class="formProbe.status === 'ok' ? 'proxy-badge-ok' : formProbe.status === 'error' ? 'proxy-badge-error' : 'proxy-badge-pending'"
              ) {{ formProbe.status === 'testing' ? 'Testing connection...' : formProbe.status === 'ok' ? `Reachable (${formProbe.latencyMs} ms)` : formProbe.error }}

            .proxy-form-footer
              button.proxy-action-btn(
                type="button"
                data-testid="proxy-form-test-button"
                :disabled="busy || formProbe?.status === 'testing'"
                @click="testDraftConnection"
              ) Test Connection
              .proxy-form-footer-right
                button.proxy-action-btn(
                  type="button"
                  data-testid="proxy-form-cancel"
                  :disabled="busy"
                  @click="closeForm"
                ) {{ t('Cancel') }}
                button.proxy-action-btn.proxy-action-primary(
                  type="submit"
                  data-testid="proxy-form-save"
                  :disabled="busy"
                ) {{ t('Save') }}
</template>

<style lang="scss" scoped>
.proxy-settings-tab {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}

.proxy-web-banner {
  margin: var(--ds-space-3) var(--ds-space-4);
  padding: var(--ds-space-3-5) var(--ds-space-4);
  border-radius: var(--ds-radius-lg);
  background-color: var(--ds-surface-accent-subtle);
  border: var(--ds-border-subtle-line);
}

.proxy-web-banner-title {
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
  color: var(--ds-text-primary);
  margin-bottom: var(--ds-space-1);
}

.proxy-web-banner-body {
  margin: var(--ds-space-0);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
  color: var(--ds-text-secondary);
}

.proxy-toggle-row {
  padding-inline: var(--ds-space-4);
}

.proxy-error-banner {
  margin: var(--ds-space-0) var(--ds-space-4);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  background-color: var(--ds-surface-danger-subtle);
  color: var(--ds-danger);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}

.proxy-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding-right: var(--ds-space-3);
}

.proxy-empty-state {
  padding: var(--ds-space-4);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
  color: var(--ds-text-secondary);
}

.proxy-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-3) var(--ds-space-3);
}

.proxy-item {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  background-color: var(--ds-surface-subtle);
  border: var(--ds-border-subtle-line);
  transition: background-color var(--ds-duration-fast) ease, border-color var(--ds-duration-fast) ease;

  &.proxy-item-active {
    background-color: var(--ds-surface-accent-subtle);
    border-color: var(--ds-border-accent-strong);
  }
}

.proxy-item-select {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  width: 100%;
  padding: var(--ds-space-0);
  border: none;
  background: transparent;
  color: inherit;
  text-align: start;
  cursor: pointer;
}

.proxy-item-meta {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
  min-width: 0;
  flex: 1;
}

.proxy-item-headline {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  min-width: 0;
}

.proxy-type-pill {
  flex-shrink: 0;
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border-radius: var(--ds-radius-xs);
  background-color: var(--ds-surface-chip);
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-2xs);
  font-weight: var(--ds-weight-semibold);
  letter-spacing: var(--ds-tracking-wide);
}

.proxy-endpoint {
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  color: var(--ds-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.proxy-item-subline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ds-space-2);
}

.proxy-badge {
  display: inline-flex;
  align-items: center;
  padding: var(--ds-space-0-5) var(--ds-space-2);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-tight);
}

.proxy-badge-ok {
  background-color: var(--ds-surface-success-subtle);
  color: var(--ds-accent-whatsapp);
}

.proxy-badge-error {
  background-color: var(--ds-surface-danger-subtle);
  color: var(--ds-danger);
}

.proxy-badge-active {
  background-color: var(--ds-surface-accent-subtle);
  color: var(--ds-accent-telegram);
}

.proxy-badge-pending,
.proxy-badge-idle {
  background-color: var(--ds-surface-chip);
  color: var(--ds-text-secondary);
}

.proxy-auth-tag {
  font-size: var(--ds-text-xs);
  color: var(--ds-text-secondary);
}

.proxy-item-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--ds-space-1-5);
}

.proxy-action-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  padding: var(--ds-space-1-5) var(--ds-space-2-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-md);
  background-color: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-family: var(--ds-font-sans);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-tight);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) ease, border-color var(--ds-duration-fast) ease;

  &:hover:not(:disabled) {
    background-color: var(--ds-surface-elevated-hover);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-ring-accent);
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
}

.proxy-action-primary {
  background-color: var(--ds-pill-active-bg);
  color: var(--ds-pill-active-fg);
  border-color: transparent;

  &:hover:not(:disabled) {
    background-color: var(--ds-accent-telegram);
  }
}

.proxy-action-danger {
  color: var(--ds-danger);
  border-color: var(--ds-border-subtle);

  &:hover:not(:disabled) {
    background-color: var(--ds-surface-danger-subtle);
  }
}

.proxy-editor-form {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-3);
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4);
}

.proxy-field-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--ds-size-100);
  gap: var(--ds-space-2-5);
}

.proxy-field {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
}

.proxy-field-label {
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}

.proxy-input {
  width: 100%;
  padding: var(--ds-space-2) var(--ds-space-2-5);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-md);
  background-color: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-family: var(--ds-font-sans);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  box-sizing: border-box;

  &:focus {
    outline: none;
    border-color: var(--ds-accent-telegram);
    box-shadow: var(--ds-ring-accent);
  }
}

.proxy-form-error {
  font-size: var(--ds-text-xs);
  color: var(--ds-danger);
}

.proxy-form-probe {
  display: flex;
  align-items: center;
}

.proxy-form-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding-top: var(--ds-space-1);
}

.proxy-form-footer-right {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
}
</style>
