<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import {createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import {
  getQuickReplyPreviewText,
  normalizeQuickRepliesResult,
  normalizeShortcutName,
  reorderShortcutIds
} from '@components/vueTabs/business/businessModel';
import Badge from '@/vue/common/display/Badge.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import backend, {BACKEND_EVENTS} from '@backend';

const props = defineProps({
  tab: {type: Object, required: true}
});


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
    const result = await backend.business.getQuickReplies({overwrite});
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
    const available = await backend.business.checkQuickReplyShortcut(shortcut);
    if(available === false || backend.model.peer.isBoolFalse(available)) {
      errorText.value = `Shortcut /${shortcut} is already in use.`;
      return;
    }
    await backend.business.createQuickReplyMessage({shortcut, message});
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

const shortcutMessages = shallowRef([]);

async function deleteMessage(reply, message) {
  busy.value = true;
  errorText.value = '';
  try {
    await confirmationPopup({
      titleLangKey: 'DeleteSingleMessagesTitle',
      descriptionLangKey: 'AreYouSureDeleteSingleMessage',
      button: {langKey: 'Delete', isDanger: true},
      rejectWithReason: true
    });
    await backend.business.deleteQuickReplyMessages(reply.shortcutId, [backend.model.message.id(message)]);
    shortcutMessages.value = shortcutMessages.value.filter((item) => item !== message);
    await loadQuickReplies(true);
  } catch(error) {
    if(!isConfirmationCanceled(error)) errorText.value = t('Error.AnError');
  } finally {
    busy.value = false;
  }
}

async function startEdit(reply) {
  editingShortcutId.value = reply.shortcutId;
  editingShortcutName.value = reply.shortcut;
  shortcutMessages.value = [];
  if(reply.count < 2) return;
  busy.value = true;
  errorText.value = '';
  try {
    shortcutMessages.value = await backend.business.getQuickReplyMessages(reply.shortcutId);
  } catch{
    errorText.value = t('ChatAutomation.LoadFailed');
  } finally {
    busy.value = false;
  }
}

function cancelEdit() {
  editingShortcutId.value = null;
  editingShortcutName.value = '';
}

async function saveEdit(reply) {
  const nextName = normalizeShortcutName(editingShortcutName.value);
  if(!nextName || busy.value) return;
  busy.value = true;
  errorText.value = '';
  try {
    await backend.business.editQuickReplyShortcut(reply.shortcutId, nextName);
    replies.value = replies.value.map((item) => (
      item.shortcutId === reply.shortcutId ? {...item, shortcut: nextName} : item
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
  if(busy.value) return;
  busy.value = true;
  errorText.value = '';
  try {
    await backend.business.deleteQuickReplyShortcut(reply.shortcutId);
    replies.value = replies.value.filter((item) => item.shortcutId !== reply.shortcutId);
    if(editingShortcutId.value === reply.shortcutId) {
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
  if(busy.value) return;
  const order = reorderShortcutIds(replies.value, index, delta);
  if(!order) return;
  busy.value = true;
  errorText.value = '';
  try {
    await backend.business.reorderQuickReplies(order);
    const byId = new Map(replies.value.map((item) => [item.shortcutId, item]));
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

subscribeToRootScopeEvent(BACKEND_EVENTS.QUICK_REPLIES_UPDATE, (nextReplies) => {
  replies.value = nextReplies.slice();
}, lifecycle);

onMounted(() => {
  void loadQuickReplies();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
Stack.quick-replies-tab(gap="md" data-testid="quick-replies-tab")
  Section(title="New Quick Reply" variant="card" gap="md" data-testid="quick-replies-create-section")
    TextField(
      input-id="quick-reply-shortcut"
      input-test-id="quick-reply-new-shortcut"
      label="Shortcut"
      placeholder="/hello"
      autocapitalize="none"
      :spellcheck="false"
      v-model="newShortcut"
    )
    Textarea(
      input-id="quick-reply-message"
      input-test-id="quick-reply-new-message"
      :label="t('Message')"
      :model-value="newMessage"
      placeholder="Type the quick reply message..."
      :aria-label="t('Message')"
      variant="plain"
      @update:model-value="newMessage = $event"
    )
    StateBlock(
      v-if="errorText"
      kind="error"
      :message="errorText"
      test-id="quick-replies-error"
      compact
    )
    Stack(direction="row" gap="sm" align="center" wrap)
      Button(
        variant="primary"
        size="sm"
        icon="plus"
        :disabled="busy || !newShortcut.trim() || !newMessage.trim()"
        test-id="quick-reply-create-btn"
        @click="createShortcut"
      ) {{ t('Create') }}

  Section(
    :title="`Saved Shortcuts (${replies.length})`"
    variant="card"
    gap="md"
    data-testid="quick-replies-list-section"
  )
    SearchInput(
      :model-value="searchQuery"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('Search')"
      input-test-id="quick-replies-search"
      @update:model-value="searchQuery = $event"
    )

    StateBlock(
      v-if="loading && !replies.length"
      kind="loading"
      :message="t('Loading')"
      test-id="quick-replies-loading"
      compact
    )
    StateBlock(
      v-else-if="!filteredReplies.length"
      kind="empty"
      :message="t('SearchEmptyViewTitle')"
      test-id="quick-replies-empty"
      compact
    )

    Section.business-item-card(
      v-for="(reply, index) in filteredReplies"
      :key="reply.shortcutId"
      variant="subtle"
      gap="sm"
      :data-testid="'quick-reply-item-' + reply.shortcutId"
    )
      template(v-if="editingShortcutId === reply.shortcutId")
        Stack(direction="row" gap="sm" align="center")
          TextField(
            :input-test-id="'quick-reply-edit-input-' + reply.shortcutId"
            aria-label="Shortcut"
            v-model="editingShortcutName"
          )
          Button(
            variant="primary"
            size="sm"
            :disabled="busy"
            :test-id="'quick-reply-edit-save-' + reply.shortcutId"
            @click="saveEdit(reply)"
          ) {{ t('Save') }}
          Button(
            variant="secondary"
            size="sm"
            @click="cancelEdit"
          ) {{ t('Cancel') }}
        StateBlock(v-if="busy" kind="loading" :message="t('Loading')" compact)
        Stack(v-for="message in shortcutMessages" :key="backend.model.message.id(message)" direction="row" align="center")
          .business-item-meta.business-item-subtitle
            | {{ backend.model.message.text(message) || backend.model.media.previewLabel(message.media) }}
          Button(
            v-if="shortcutMessages.length > 1"
            variant="danger"
            size="sm"
            icon="delete"
            :disabled="busy"
            :aria-label="t('DeleteSingleMessagesTitle')"
            @click="deleteMessage(reply, message)"
          )
      template(v-else)
        Stack(direction="row" gap="sm" align="start" justify="between")
          Stack.business-item-meta(gap="xs")
            .business-item-code /{{ reply.shortcut }}
            .business-item-subtitle {{ previewText(reply) }}
          Badge(tone="accent" compact :text="reply.count || 1")
        Stack(direction="row" gap="sm" align="center" wrap)
          Button(
            variant="secondary"
            size="sm"
            icon="up"
            :disabled="busy || index === 0 || !!searchQuery.trim()"
            :test-id="'quick-reply-move-up-' + reply.shortcutId"
            aria-label="Move up"
            @click="moveShortcut(index, -1)"
          )
          Button(
            variant="secondary"
            size="sm"
            icon="down"
            :disabled="busy || index === filteredReplies.length - 1 || !!searchQuery.trim()"
            :test-id="'quick-reply-move-down-' + reply.shortcutId"
            aria-label="Move down"
            @click="moveShortcut(index, 1)"
          )
          Button(
            variant="secondary"
            size="sm"
            icon="edit"
            :disabled="busy"
            :test-id="'quick-reply-edit-' + reply.shortcutId"
            @click="startEdit(reply)"
          ) {{ t('Edit') }}
          Button(
            variant="danger"
            size="sm"
            icon="delete"
            :disabled="busy"
            :test-id="'quick-reply-delete-' + reply.shortcutId"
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
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  color: var(--ds-text-secondary);
  word-break: break-word;
}
</style>
