<script setup vapor>
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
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
div(:class="styles.tabRoot" data-testid="business-chat-links-tab")
  .sidebar-left-section-container(data-testid="business-chat-links-form")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") {{ editingSlug ? t('Edit') : t('CreateNewLink') }}
          div(:class="styles.sectionBody")
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="business-chat-link-title") {{ t('LinkNameHint') }}
              input#business-chat-link-title(
                type="text"
                :class="styles.input"
                :value="formTitle"
                placeholder="e.g. Support inquiry"
                data-testid="business-chat-link-title-input"
                @input="formTitle = $event.target.value"
              )
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="business-chat-link-message") {{ t('Message') }}
              textarea#business-chat-link-message(
                :class="styles.textarea"
                :value="formMessage"
                placeholder="Pre-filled message when someone opens this link"
                data-testid="business-chat-link-message-input"
                @input="formMessage = $event.target.value"
              )
            div(v-if="errorText" :class="styles.errorMessage" data-testid="business-chat-links-error") {{ errorText }}
            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="busy"
                data-testid="business-chat-link-submit"
                @click="submitLink"
              ) {{ editingSlug ? t('Save') : t('Create') }}
              button(
                v-if="editingSlug"
                type="button"
                :class="styles.secondaryBtn"
                data-testid="business-chat-link-cancel"
                @click="resetForm"
              ) {{ t('Cancel') }}

  .sidebar-left-section-container(data-testid="business-chat-links-list")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") Chat Links ({{ links.length }})
          div(:class="styles.sectionBody")
            div(v-if="loading" :class="styles.emptyState" data-testid="business-chat-links-loading") {{ t('Loading') }}
            div(v-else-if="!links.length" :class="styles.emptyState" data-testid="business-chat-links-empty") {{ t('SearchEmptyViewTitle') }}

            div(
              v-for="item in links"
              :key="item.link"
              :class="styles.itemCard"
              :data-testid="'business-chat-link-item-' + linkSlug(item)"
            )
              div(:class="styles.itemHeader")
                div(:class="styles.itemMeta")
                  div(:class="styles.itemTitle") {{ item.title || linkUrl(item) }}
                  div(:class="styles.itemCode" :data-testid="'business-chat-link-url-' + linkSlug(item)") {{ linkUrl(item) }}
                  div(v-if="item.message" :class="styles.itemSubtitle") {{ item.message }}
                span(:class="styles.badge" :data-testid="'business-chat-link-views-' + linkSlug(item)") {{ t('Views', [String(item.views || 0)]) }}

              div(:class="styles.actionsRow")
                button(
                  type="button"
                  :class="styles.secondaryBtn"
                  :data-testid="'business-chat-link-copy-' + linkSlug(item)"
                  @click="copyLink(item)"
                )
                  span.tgico {{ getIconContent('copy') }}
                  | {{ t('CopyLink') }}
                button(
                  type="button"
                  :class="styles.secondaryBtn"
                  :disabled="busy"
                  :data-testid="'business-chat-link-edit-' + linkSlug(item)"
                  @click="startEdit(item)"
                )
                  span.tgico {{ getIconContent('edit') }}
                  | {{ t('Edit') }}
                button(
                  type="button"
                  :class="styles.dangerBtn"
                  :disabled="busy"
                  :data-testid="'business-chat-link-delete-' + linkSlug(item)"
                  @click="deleteLink(item)"
                )
                  span.tgico {{ getIconContent('delete') }}
                  | {{ t('DeleteLink') }}
</template>
