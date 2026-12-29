<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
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
import styles from '@components/vueTabs/business/businessTabs.module.scss';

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
div(:class="styles.tabRoot" data-testid="quick-replies-tab")
  .sidebar-left-section-container(data-testid="quick-replies-create-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") New Quick Reply
          div(:class="styles.sectionBody")
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="quick-reply-shortcut") Shortcut
              input#quick-reply-shortcut(
                type="text"
                :class="styles.input"
                :value="newShortcut"
                placeholder="/hello"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                data-testid="quick-reply-new-shortcut"
                @input="newShortcut = $event.target.value"
              )
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="quick-reply-message") {{ t('Message') }}
              textarea#quick-reply-message(
                :class="styles.textarea"
                :value="newMessage"
                placeholder="Type the quick reply message..."
                data-testid="quick-reply-new-message"
                @input="newMessage = $event.target.value"
              )
            div(v-if="errorText" :class="styles.errorMessage" data-testid="quick-replies-error") {{ errorText }}
            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="busy || !newShortcut.trim() || !newMessage.trim()"
                data-testid="quick-reply-create-btn"
                @click="createShortcut"
              )
                span.tgico {{ getIconContent('plus') }}
                | {{ t('Create') }}

  .sidebar-left-section-container(data-testid="quick-replies-list-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") Saved Shortcuts ({{ replies.length }})
          div(:class="styles.sectionBody")
            input(
              type="search"
              :class="styles.input"
              :value="searchQuery"
              :placeholder="t('SearchPlaceholder')"
              :aria-label="t('Search')"
              data-testid="quick-replies-search"
              @input="searchQuery = $event.target.value"
            )

            div(v-if="loading" :class="styles.emptyState" data-testid="quick-replies-loading") {{ t('Loading') }}
            div(v-else-if="!filteredReplies.length" :class="styles.emptyState" data-testid="quick-replies-empty") {{ t('SearchEmptyViewTitle') }}

            div(
              v-for="(reply, index) in filteredReplies"
              :key="reply.shortcut_id"
              :class="styles.itemCard"
              :data-testid="'quick-reply-item-' + reply.shortcut_id"
            )
              template(v-if="editingShortcutId === reply.shortcut_id")
                div(:class="styles.fieldRow")
                  input(
                    type="text"
                    :class="styles.input"
                    :value="editingShortcutName"
                    :data-testid="'quick-reply-edit-input-' + reply.shortcut_id"
                    @input="editingShortcutName = $event.target.value"
                  )
                  button(
                    type="button"
                    :class="styles.primaryBtn"
                    :disabled="busy"
                    :data-testid="'quick-reply-edit-save-' + reply.shortcut_id"
                    @click="saveEdit(reply)"
                  ) {{ t('Save') }}
                  button(
                    type="button"
                    :class="styles.secondaryBtn"
                    @click="cancelEdit"
                  ) {{ t('Cancel') }}
              template(v-else)
                div(:class="styles.itemHeader")
                  div(:class="styles.itemMeta")
                    div(:class="styles.itemCode") /{{ reply.shortcut }}
                    div(:class="styles.itemSubtitle") {{ previewText(reply) }}
                  span(:class="styles.badge") {{ reply.count || 1 }}
                div(:class="styles.actionsRow")
                  button(
                    type="button"
                    :class="styles.iconBtn"
                    :disabled="busy || index === 0 || !!searchQuery.trim()"
                    :data-testid="'quick-reply-move-up-' + reply.shortcut_id"
                    aria-label="Move up"
                    @click="moveShortcut(index, -1)"
                  )
                    span.tgico {{ getIconContent('up') }}
                  button(
                    type="button"
                    :class="styles.iconBtn"
                    :disabled="busy || index === filteredReplies.length - 1 || !!searchQuery.trim()"
                    :data-testid="'quick-reply-move-down-' + reply.shortcut_id"
                    aria-label="Move down"
                    @click="moveShortcut(index, 1)"
                  )
                    span.tgico {{ getIconContent('down') }}
                  button(
                    type="button"
                    :class="styles.secondaryBtn"
                    :disabled="busy"
                    :data-testid="'quick-reply-edit-' + reply.shortcut_id"
                    @click="startEdit(reply)"
                  )
                    span.tgico {{ getIconContent('edit') }}
                    | {{ t('Edit') }}
                  button(
                    type="button"
                    :class="styles.dangerBtn"
                    :disabled="busy"
                    :data-testid="'quick-reply-delete-' + reply.shortcut_id"
                    @click="deleteShortcut(reply)"
                  )
                    span.tgico {{ getIconContent('delete') }}
                    | {{ t('Delete') }}
</template>
