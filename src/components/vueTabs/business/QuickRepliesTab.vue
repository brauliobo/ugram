<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {toastNew} from '@components/toast';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess,
  subscribeToRootScopeEvent
} from '@/vue/adapters';
import {
  getQuickReplyPreviewText,
  normalizeQuickRepliesResult,
  normalizeShortcutName,
  reorderShortcutIds
} from '@components/vueTabs/business/businessModel';
import DsBadge from '@/vue/common/DsBadge.vue';
import DsButton from '@/vue/common/DsButton.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import DsTextField from '@/vue/common/DsTextField.vue';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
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
const searchQuery = ref('');
const replies = shallowRef([]);
const messagesById = shallowRef(new Map());

const newShortcut = ref('');
const newMessage = ref('');

const editingShortcutId = ref(null);
const editingShortcutName = ref('');
let loadGeneration = 0;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const filteredReplies = computed(() => {
  const needle = searchQuery.value.trim().replace(/^\/+/, '').toLowerCase();
  if(!needle) return replies.value;
  return replies.value.filter((reply) => {
    const shortcut = String(reply.shortcut || '').toLowerCase();
    const preview = getQuickReplyPreviewText(reply, messagesById.value).toLowerCase();
    return shortcut.includes(needle) || preview.includes(needle);
  });
});

async function loadQuickReplies(overwrite = false) {
  const generation = ++loadGeneration;
  loading.value = true;
  errorText.value = '';
  try {
    const result = await businessManager?.getQuickReplies?.({overwrite});
    if(lifecycle.disposed || generation !== loadGeneration) return;
    const normalized = normalizeQuickRepliesResult(result);
    replies.value = normalized.replies;
    messagesById.value = normalized.messagesById;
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

async function createShortcut() {
  const shortcut = normalizeShortcutName(newShortcut.value);
  const message = newMessage.value.trim();
  if(!shortcut || !message || busy.value) return;

  busy.value = true;
  errorText.value = '';
  try {
    if(businessManager?.checkQuickReplyShortcut) {
      const available = await businessManager.checkQuickReplyShortcut(shortcut);
      if(available === false || available?._ === 'boolFalse') {
        errorText.value = `Shortcut /${shortcut} is already in use.`;
        return;
      }
    }
    if(businessManager?.createQuickReplyMessage) {
      await businessManager.createQuickReplyMessage({shortcut, message});
    } else if(businessManager?.editQuickReplyShortcut) {
      const nextId = replies.value.reduce((max, item) => Math.max(max, Number(item.shortcut_id) || 0), 0) + 1;
      await businessManager.editQuickReplyShortcut(nextId, shortcut);
    }
    newShortcut.value = '';
    newMessage.value = '';
    await loadQuickReplies(true);
    toastNew({langPackKey: 'Saved'});
  } catch{
    if(!lifecycle.disposed) {
      errorText.value = 'Could not create quick reply shortcut.';
    }
  } finally {
    if(!lifecycle.disposed) {
      busy.value = false;
    }
  }
}

function startEdit(reply) {
  editingShortcutId.value = reply.shortcut_id;
  editingShortcutName.value = reply.shortcut || '';
}

function cancelEdit() {
  editingShortcutId.value = null;
  editingShortcutName.value = '';
}

async function saveEdit(reply) {
  const nextName = normalizeShortcutName(editingShortcutName.value);
  if(!nextName || !businessManager?.editQuickReplyShortcut || busy.value) return;
  busy.value = true;
  errorText.value = '';
  try {
    await businessManager.editQuickReplyShortcut(reply.shortcut_id, nextName);
    replies.value = replies.value.map((item) => (
      item.shortcut_id === reply.shortcut_id ? {...item, shortcut: nextName} : item
    ));
    cancelEdit();
    toastNew({langPackKey: 'Saved'});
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

async function deleteShortcut(reply) {
  if(!businessManager?.deleteQuickReplyShortcut || busy.value) return;
  busy.value = true;
  errorText.value = '';
  try {
    await businessManager.deleteQuickReplyShortcut(reply.shortcut_id);
    replies.value = replies.value.filter((item) => item.shortcut_id !== reply.shortcut_id);
    if(editingShortcutId.value === reply.shortcut_id) {
      cancelEdit();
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

async function moveShortcut(index, delta) {
  if(!businessManager?.reorderQuickReplies || busy.value) return;
  const order = reorderShortcutIds(replies.value, index, delta);
  if(!order) return;
  busy.value = true;
  errorText.value = '';
  try {
    await businessManager.reorderQuickReplies(order);
    const byId = new Map(replies.value.map((item) => [item.shortcut_id, item]));
    replies.value = order.map((id) => byId.get(id)).filter(Boolean);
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

function previewText(reply) {
  return getQuickReplyPreviewText(reply, messagesById.value);
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

subscribeToRootScopeEvent('quick_replies_update', (nextReplies) => {
  const normalized = normalizeQuickRepliesResult(nextReplies);
  replies.value = normalized.replies;
}, lifecycle);

onMounted(() => {
  void loadQuickReplies();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.quick-replies-tab(gap="md" data-testid="quick-replies-tab")
  DsSection(title="New Quick Reply" variant="card" gap="md" data-testid="quick-replies-create-section")
    DsTextField(
      input-id="quick-reply-shortcut"
      input-test-id="quick-reply-new-shortcut"
      label="Shortcut"
      placeholder="/hello"
      autocapitalize="none"
      :spellcheck="false"
      v-model="newShortcut"
    )
    StandardTextarea(
      input-id="quick-reply-message"
      input-test-id="quick-reply-new-message"
      :label="t('Message')"
      :model-value="newMessage"
      placeholder="Type the quick reply message..."
      :aria-label="t('Message')"
      variant="plain"
      @update:model-value="newMessage = $event"
    )
    DsStateBlock(
      v-if="errorText"
      kind="error"
      :message="errorText"
      test-id="quick-replies-error"
      compact
    )
    DsStack(direction="row" gap="sm" align="center" wrap)
      DsButton(
        variant="primary"
        size="sm"
        icon="plus"
        :disabled="busy || !newShortcut.trim() || !newMessage.trim()"
        test-id="quick-reply-create-btn"
        @click="createShortcut"
      ) {{ t('Create') }}

  DsSection(
    :title="`Saved Shortcuts (${replies.length})`"
    variant="card"
    gap="md"
    data-testid="quick-replies-list-section"
  )
    StandardSearchInput(
      :model-value="searchQuery"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('Search')"
      input-test-id="quick-replies-search"
      @update:model-value="searchQuery = $event"
    )

    DsStateBlock(
      v-if="loading && !replies.length"
      kind="loading"
      :message="t('Loading')"
      test-id="quick-replies-loading"
      compact
    )
    DsStateBlock(
      v-else-if="!filteredReplies.length"
      kind="empty"
      :message="t('SearchEmptyViewTitle')"
      test-id="quick-replies-empty"
      compact
    )

    DsSection.business-item-card(
      v-for="(reply, index) in filteredReplies"
      :key="reply.shortcut_id"
      variant="subtle"
      gap="sm"
      :data-testid="'quick-reply-item-' + reply.shortcut_id"
    )
      template(v-if="editingShortcutId === reply.shortcut_id")
        DsStack(direction="row" gap="sm" align="center")
          DsTextField(
            :input-test-id="'quick-reply-edit-input-' + reply.shortcut_id"
            aria-label="Shortcut"
            v-model="editingShortcutName"
          )
          DsButton(
            variant="primary"
            size="sm"
            :disabled="busy"
            :test-id="'quick-reply-edit-save-' + reply.shortcut_id"
            @click="saveEdit(reply)"
          ) {{ t('Save') }}
          DsButton(
            variant="secondary"
            size="sm"
            @click="cancelEdit"
          ) {{ t('Cancel') }}
      template(v-else)
        DsStack(direction="row" gap="sm" align="start" justify="between")
          DsStack.business-item-meta(gap="xs")
            .business-item-code /{{ reply.shortcut }}
            .business-item-subtitle {{ previewText(reply) }}
          DsBadge(tone="accent" compact :text="reply.count || 1")
        DsStack(direction="row" gap="sm" align="center" wrap)
          DsButton(
            variant="secondary"
            size="sm"
            icon="up"
            :disabled="busy || index === 0 || !!searchQuery.trim()"
            :test-id="'quick-reply-move-up-' + reply.shortcut_id"
            aria-label="Move up"
            @click="moveShortcut(index, -1)"
          )
          DsButton(
            variant="secondary"
            size="sm"
            icon="down"
            :disabled="busy || index === filteredReplies.length - 1 || !!searchQuery.trim()"
            :test-id="'quick-reply-move-down-' + reply.shortcut_id"
            aria-label="Move down"
            @click="moveShortcut(index, 1)"
          )
          DsButton(
            variant="secondary"
            size="sm"
            icon="edit"
            :disabled="busy"
            :test-id="'quick-reply-edit-' + reply.shortcut_id"
            @click="startEdit(reply)"
          ) {{ t('Edit') }}
          DsButton(
            variant="danger"
            size="sm"
            icon="delete"
            :disabled="busy"
            :test-id="'quick-reply-delete-' + reply.shortcut_id"
            @click="deleteShortcut(reply)"
          ) {{ t('Delete') }}
</template>

<style scoped>
.quick-replies-tab {
  padding-bottom: var(--ds-space-8);
}

.business-item-card {
  border: var(--ds-border-subtle-line);
}

.business-item-meta {
  flex: 1 1 auto;
  min-width: 0;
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
