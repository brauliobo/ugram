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
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import DsTextField from '@/vue/common/DsTextField.vue';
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
let loadGeneration = 0;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

async function loadLinks(overwrite = false) {
  const generation = ++loadGeneration;
  loading.value = true;
  errorText.value = '';
  try {
    const result = await businessManager?.getBusinessChatLinks?.(overwrite);
    if(lifecycle.disposed || generation !== loadGeneration) return;
    links.value = normalizeBusinessChatLinksResult(result);
  } catch{
    if(!lifecycle.disposed && generation === loadGeneration) {
      errorText.value = t('ChatAutomation.LoadFailed');
    }
  } finally {
    if(!lifecycle.disposed && generation === loadGeneration) {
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
    DsTextField(
      input-id="business-chat-link-title"
      input-test-id="business-chat-link-title-input"
      :label="t('LinkNameHint')"
      placeholder="e.g. Support inquiry"
      v-model="formTitle"
    )
    StandardTextarea(
      input-id="business-chat-link-message"
      input-test-id="business-chat-link-message-input"
      :label="t('Message')"
      :model-value="formMessage"
      placeholder="Pre-filled message when someone opens this link"
      :aria-label="t('Message')"
      variant="plain"
      @update:model-value="formMessage = $event"
    )
    DsStateBlock(
      v-if="errorText"
      kind="error"
      :message="errorText"
      test-id="business-chat-links-error"
      compact
    )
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
    DsStateBlock(
      v-if="loading && !links.length"
      kind="loading"
      :message="t('Loading')"
      test-id="business-chat-links-loading"
      compact
    )
    DsStateBlock(
      v-else-if="!links.length"
      kind="empty"
      :message="t('SearchEmptyViewTitle')"
      test-id="business-chat-links-empty"
      compact
    )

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
