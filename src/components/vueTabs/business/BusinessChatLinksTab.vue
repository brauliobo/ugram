<script setup>
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess,
  subscribeToRootScopeEvent
} from '@/vue/adapters';
import {
  extractChatLinkSlug,
  formatChatLinkUrl,
  normalizeBusinessChatLinksResult
} from '@components/vueTabs/business/businessModel';
import DsBadge from '@/vue/common/DsBadge.vue';
import DsButton from '@/vue/common/DsButton.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';

const props = defineProps({
  tab: {type: Object, required: true},
  managers: {type: Object, required: false}
});

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab?.managers);
const businessManager = props.managers?.appBusinessManager || managerAccess.get('appBusinessManager');

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

const loading = ref(true);
const busy = ref(false);
const errorText = ref('');
const links = shallowRef([]);

const editingSlug = ref(null);
const formTitle = ref('');
const formMessage = ref('');

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

async function loadLinks(overwrite = false) {
  loading.value = true;
  errorText.value = '';
  try {
    const result = await businessManager?.getBusinessChatLinks?.(overwrite);
    if(lifecycle.disposed) return;
    links.value = normalizeBusinessChatLinksResult(result);
  } catch{
    if(!lifecycle.disposed) {
      errorText.value = t('ChatAutomation.LoadFailed');
    }
  } finally {
    if(!lifecycle.disposed) {
      loading.value = false;
    }
  }
}

function resetForm() {
  editingSlug.value = null;
  formTitle.value = '';
  formMessage.value = '';
}

function startEdit(item) {
  editingSlug.value = extractChatLinkSlug(item.link);
  formTitle.value = item.title || '';
  formMessage.value = item.message || '';
}

async function submitLink() {
  if(busy.value) return;
  const title = formTitle.value.trim();
  const message = formMessage.value.trim();
  const payload = {
    message,
    title: title || undefined
  };

  busy.value = true;
  errorText.value = '';
  try {
    if(editingSlug.value) {
      const updated = await businessManager?.editBusinessChatLink?.(editingSlug.value, payload);
      if(updated) {
        const slug = editingSlug.value;
        links.value = links.value.map((item) => (
          extractChatLinkSlug(item.link) === slug ? updated : item
        ));
      } else {
        await loadLinks(true);
      }
    } else {
      const created = await businessManager?.createBusinessChatLink?.(payload);
      if(created) {
        links.value = [...links.value.filter((item) => item.link !== created.link), created];
      } else {
        await loadLinks(true);
      }
    }
    resetForm();
    toastNew({langPackKey: 'Saved'});
  } catch{
    if(!lifecycle.disposed) {
      errorText.value = 'Could not save chat link.';
    }
  } finally {
    if(!lifecycle.disposed) {
      busy.value = false;
    }
  }
}

async function copyLink(item) {
  const url = formatChatLinkUrl(item.link);
  if(!url) return;
  await copyTextToClipboard(url);
  toastNew({langPackKey: 'LinkCopied'});
}

async function deleteLink(item) {
  if(!businessManager?.deleteBusinessChatLink || busy.value) return;
  const slug = extractChatLinkSlug(item.link);
  busy.value = true;
  errorText.value = '';
  try {
    await businessManager.deleteBusinessChatLink(slug);
    links.value = links.value.filter((entry) => extractChatLinkSlug(entry.link) !== slug);
    if(editingSlug.value === slug) {
      resetForm();
    }
  } catch{
    if(!lifecycle.disposed) {
      errorText.value = t('Error.AnError');
    }
  } finally {
    if(!lifecycle.disposed) {
      busy.value = false;
    }
  }
}

function linkSlug(item) {
  return extractChatLinkSlug(item.link);
}

function linkUrl(item) {
  return formatChatLinkUrl(item.link);
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

subscribeToRootScopeEvent('business_chat_links_update', (nextLinks) => {
  links.value = normalizeBusinessChatLinksResult(nextLinks);
}, lifecycle);

onMounted(() => {
  void loadLinks();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.business-chat-links-tab(gap="md" data-testid="business-chat-links-tab")
  DsSection(
    :title="editingSlug ? t('Edit') : t('CreateNewLink')"
    variant="card"
    gap="md"
    data-testid="business-chat-links-form"
  )
    DsStack(gap="xs")
      label.business-label(for="business-chat-link-title") {{ t('LinkNameHint') }}
      input#business-chat-link-title.business-input(
        type="text"
        :value="formTitle"
        placeholder="e.g. Support inquiry"
        data-testid="business-chat-link-title-input"
        @input="formTitle = $event.target.value"
      )
    DsStack(gap="xs")
      label.business-label(for="business-chat-link-message") {{ t('Message') }}
      StandardTextarea(
        input-id="business-chat-link-message"
        input-test-id="business-chat-link-message-input"
        :model-value="formMessage"
        placeholder="Pre-filled message when someone opens this link"
        :aria-label="t('Message')"
        variant="plain"
        @update:model-value="formMessage = $event"
      )
    .business-error-message(v-if="errorText" data-testid="business-chat-links-error") {{ errorText }}
    DsStack(direction="row" gap="sm" align="center" wrap)
      DsButton(
        variant="primary"
        size="sm"
        :disabled="busy"
        test-id="business-chat-link-submit"
        @click="submitLink"
      ) {{ editingSlug ? t('Save') : t('Create') }}
      DsButton(
        v-if="editingSlug"
        variant="secondary"
        size="sm"
        test-id="business-chat-link-cancel"
        @click="resetForm"
      ) {{ t('Cancel') }}

  DsSection(
    :title="`Chat Links (${links.length})`"
    variant="card"
    gap="md"
    data-testid="business-chat-links-list"
  )
    .business-empty-state(v-if="loading" data-testid="business-chat-links-loading") {{ t('Loading') }}
    .business-empty-state(v-else-if="!links.length" data-testid="business-chat-links-empty") {{ t('SearchEmptyViewTitle') }}

    DsSection.business-item-card(
      v-for="item in links"
      :key="item.link"
      variant="subtle"
      gap="sm"
      :data-testid="'business-chat-link-item-' + linkSlug(item)"
    )
      DsStack(direction="row" gap="sm" align="start" justify="between")
        DsStack.business-item-meta(gap="xs")
          .business-item-title {{ item.title || linkUrl(item) }}
          .business-item-code(:data-testid="'business-chat-link-url-' + linkSlug(item)") {{ linkUrl(item) }}
          .business-item-subtitle(v-if="item.message") {{ item.message }}
        DsBadge(
          tone="accent"
          compact
          :test-id="'business-chat-link-views-' + linkSlug(item)"
          :text="t('Views', [String(item.views || 0)])"
        )

      DsStack(direction="row" gap="sm" align="center" wrap)
        DsButton(
          variant="secondary"
          size="sm"
          icon="copy"
          :test-id="'business-chat-link-copy-' + linkSlug(item)"
          @click="copyLink(item)"
        ) {{ t('CopyLink') }}
        DsButton(
          variant="secondary"
          size="sm"
          icon="edit"
          :disabled="busy"
          :test-id="'business-chat-link-edit-' + linkSlug(item)"
          @click="startEdit(item)"
        ) {{ t('Edit') }}
        DsButton(
          variant="danger"
          size="sm"
          icon="delete"
          :disabled="busy"
          :test-id="'business-chat-link-delete-' + linkSlug(item)"
          @click="deleteLink(item)"
        ) {{ t('DeleteLink') }}
</template>

<style scoped>
.business-chat-links-tab {
  padding-bottom: var(--ds-space-8);
}

.business-label {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}

.business-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--ds-space-2) var(--ds-space-3);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  font-family: inherit;
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.business-input:focus {
  outline: none;
  border-color: var(--ds-accent-telegram);
  box-shadow: var(--ds-ring-accent);
}

.business-error-message {
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  background: var(--ds-surface-danger-subtle);
  color: var(--ds-danger);
}

.business-empty-state {
  padding: var(--ds-space-4);
  text-align: center;
  font-size: var(--ds-text-sm);
  color: var(--ds-text-secondary);
}

.business-item-card {
  border: var(--ds-border-subtle-line);
}

.business-item-meta {
  flex: 1 1 auto;
  min-width: 0;
}

.business-item-title {
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
  font-weight: var(--ds-weight-semibold);
  color: var(--ds-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.business-item-code {
  font-family: var(--ds-font-mono);
  font-size: var(--ds-text-sm);
  color: var(--ds-accent-telegram);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.business-item-subtitle {
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  color: var(--ds-text-secondary);
  word-break: break-word;
}
</style>
