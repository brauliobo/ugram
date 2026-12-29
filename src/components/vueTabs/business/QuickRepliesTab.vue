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
  loading.value = true;
  errorText.value = '';
  try {
    const result = await businessManager?.getQuickReplies?.({overwrite});
    if(lifecycle.disposed) return;
    const normalized = normalizeQuickRepliesResult(result);
    replies.value = normalized.replies;
    messagesById.value = normalized.messagesById;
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
    DsStack(gap="xs")
      label.business-label(for="quick-reply-shortcut") Shortcut
      input#quick-reply-shortcut.business-input(
        type="text"
        :value="newShortcut"
        placeholder="/hello"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        data-testid="quick-reply-new-shortcut"
        @input="newShortcut = $event.target.value"
      )
    DsStack(gap="xs")
      label.business-label(for="quick-reply-message") {{ t('Message') }}
      StandardTextarea(
        input-id="quick-reply-message"
        input-test-id="quick-reply-new-message"
        :model-value="newMessage"
        placeholder="Type the quick reply message..."
        :aria-label="t('Message')"
        variant="plain"
        @update:model-value="newMessage = $event"
      )
    .business-error-message(v-if="errorText" data-testid="quick-replies-error") {{ errorText }}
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

    .business-empty-state(v-if="loading" data-testid="quick-replies-loading") {{ t('Loading') }}
    .business-empty-state(v-else-if="!filteredReplies.length" data-testid="quick-replies-empty") {{ t('SearchEmptyViewTitle') }}

    DsSection.business-item-card(
      v-for="(reply, index) in filteredReplies"
      :key="reply.shortcut_id"
      variant="subtle"
      gap="sm"
      :data-testid="'quick-reply-item-' + reply.shortcut_id"
    )
      template(v-if="editingShortcutId === reply.shortcut_id")
        DsStack(direction="row" gap="sm" align="center")
          input.business-input(
            type="text"
            :value="editingShortcutName"
            :data-testid="'quick-reply-edit-input-' + reply.shortcut_id"
            @input="editingShortcutName = $event.target.value"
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
