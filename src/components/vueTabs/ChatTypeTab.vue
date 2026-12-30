<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {copyTextToClipboard} from '@helpers/clipboard';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import Fab from '@/vue/common/buttons/Fab.vue';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import rootScope from '@lib/rootScope';
import {createChatTypeController} from '@components/vueTabs/chatTypeModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: false}
});

const managerAccess = createManagerAccess();
function tryGetManager(name) {
  try {
    return managerAccess.get(name);
  } catch{
    return undefined;
  }
}

const managers = {
  appChatsManager: props.managers?.appChatsManager || tryGetManager('appChatsManager'),
  appProfileManager: props.managers?.appProfileManager || tryGetManager('appProfileManager'),
  appUsersManager: props.managers?.appUsersManager || tryGetManager('appUsersManager'),
  appUsernamesManager: props.managers?.appUsernamesManager ||
    props.tab?.managers?.appUsernamesManager ||
    tryGetManager('appUsernamesManager')
};

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const loadError = ref(false);
const usernameInput = shallowRef();

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

async function confirmAction(options) {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  return await confirmationPopup(options);
}

function notifyToast(langPackKey) {
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey}));
}

const controller = createChatTypeController({
  payload: props.payload,
  managers,
  confirm: confirmAction,
  close: () => props.tab.close(),
  onError: (error) => {
    console.error('chat type action error', error);
    notifyToast('Error.AnError');
  }
});

const snapshot = shallowRef(controller.getSnapshot());
const unsubscribe = controller.subscribe((next) => {
  snapshot.value = next;
});

const usernameInvalid = computed(() => snapshot.value.usernameStatusMeta?.tone === 'error');
const usernameValid = computed(() => snapshot.value.usernameStatusMeta?.tone === 'valid');

function copyLink() {
  copyTextToClipboard(snapshot.value.privateLink);
  notifyToast('LinkCopied');
}

function usernameRowStatus(entry) {
  if(entry.editable) {
    return t('UsernameLinkEditable');
  }
  return t(entry.active ? 'UsernameLinkActive' : 'UsernameLinkInactive');
}

function onCollectibleClick(entry) {
  if(entry.editable) {
    usernameInput.value?.focus();
    return;
  }
  void controller.toggleCollectibleUsername(entry);
}

function onChatUpdate(updatedChatId) {
  void controller.onChatUpdate(updatedChatId);
}

function load() {
  loadError.value = false;
  void controller.load().catch((error) => {
    if(lifecycle.disposed) return;
    loadError.value = true;
    console.error('load chat type error', error);
    notifyToast('Error.AnError');
  });
}

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'group-type-container');
  props.tab.listenerSetter?.add(rootScope)('chat_update', onChatUpdate);
  i18nAdapter.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  load();
});

onBeforeUnmount(() => {
  unsubscribe();
  controller.dispose();
  props.tab.container.classList.remove('edit-peer-container', 'group-type-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-type-tab(data-testid="chat-type-tab" :data-ready="snapshot.isReady ? 'true' : 'false'")
  .sidebar-left-section-container(v-if="snapshot.legacyGroup")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('ChatMigration.BasicGroupInfo') }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-clickable.hover-effect.row-with-padding
          .row-title-row.row-row
            .row-title
              .radio-field
                input.chat-type-visibility(
                  type="radio"
                  name="chat-type-visibility"
                  value="private"
                  :checked="snapshot.visibility === 'private'"
                  data-testid="chat-type-private"
                  @change="controller.setVisibility('private')"
                )
                .radio-field-main {{ t(snapshot.isBroadcast ? 'ChannelPrivate' : 'MegaPrivate') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.isBroadcast ? 'ChannelPrivateInfo' : 'MegaPrivateInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          .row-title-row.row-row
            .row-title
              .radio-field
                input.chat-type-visibility(
                  type="radio"
                  name="chat-type-visibility"
                  value="public"
                  :checked="snapshot.visibility === 'public'"
                  data-testid="chat-type-public"
                  @change="controller.setVisibility('public')"
                )
                .radio-field-main {{ t(snapshot.isBroadcast ? 'ChannelPublic' : 'MegaPublic') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.isBroadcast ? 'ChannelPublicInfo' : 'MegaPublicInfo') }}
  .sidebar-left-section-container(v-if="snapshot.visibility === 'private' && snapshot.privateLink")
    .sidebar-left-section
      .sidebar-left-section-content
        Row(
          clickable
          single-line
          :title="snapshot.privateLink"
          test-id="chat-type-copy-link"
          @click="copyLink"
        )
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.danger(type="button" data-testid="chat-type-revoke-link" @click="controller.revokeLink()") {{ t('RevokeLink') }}
  .sidebar-left-section-container(v-show="snapshot.visibility === 'public'")
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          .input-field(:class="{error: usernameInvalid, valid: usernameValid}")
            input.input-field-input(
              id="chat-type-username"
              ref="usernameInput"
              type="text"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              data-testid="chat-type-username"
              :value="snapshot.username"
              :aria-invalid="usernameInvalid"
              :aria-describedby="snapshot.usernameStatusMeta ? 'chat-type-username-status' : undefined"
              @input="controller.setUsername($event.currentTarget.value)"
            )
            .input-field-border
            label(for="chat-type-username") {{ t('SetUrlPlaceholder') }}
          .chat-type-username-status(
            v-if="snapshot.usernameStatusMeta"
            id="chat-type-username-status"
            data-testid="chat-type-username-status"
            :class="`is-${snapshot.usernameStatusMeta.tone}`"
            aria-live="polite"
          ) {{ t(snapshot.usernameStatusMeta.langKey) }}
          a.chat-type-purchase-link(
            v-if="snapshot.usernameStatusMeta?.purchasable && snapshot.purchaseUrl"
            :href="snapshot.purchaseUrl"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="chat-type-purchase-username"
          ) {{ t('Username.Purchase') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.isBroadcast ? 'Channel.UsernameAboutChannel' : 'Channel.UsernameAboutGroup') }}
  .sidebar-left-section-container(v-if="snapshot.hasCollectibles" data-testid="chat-type-usernames")
    .sidebar-left-section
      .sidebar-left-section-name {{ t('UsernamesProfileHeader') }}
      .sidebar-left-section-content.chat-type-usernames
        Row(
          v-for="(entry, index) in snapshot.usernames"
          :key="entry.username"
          single-line
          role="button"
          tabindex="0"
          :title="`@${entry.username}`"
          :subtitle="usernameRowStatus(entry)"
          :disabled="snapshot.busyUsername === entry.username"
          :class="{'is-clickable': snapshot.busyUsername !== entry.username, 'is-disabled': snapshot.busyUsername === entry.username}"
          :test-id="`chat-type-collectible-${entry.username}`"
          @click="onCollectibleClick(entry)"
          @keydown.enter.prevent="onCollectibleClick(entry)"
          @keydown.space.prevent="onCollectibleClick(entry)"
        )
          template(#leading="")
            .chat-type-username-badge.avatar-gradient
              Icon(name="link" size="lg")
          template(v-if="entry.active && !entry.editable" #trailing="")
            .chat-type-username-order
              button.btn-icon(
                type="button"
                :disabled="index === 0"
                :aria-label="`@${entry.username} ↑`"
                :data-testid="`chat-type-collectible-up-${entry.username}`"
                @click.stop="controller.moveCollectibleUsername(index, -1)"
              )
                span(aria-hidden="true") ↑
              button.btn-icon(
                type="button"
                :disabled="index === snapshot.usernames.length - 1"
                :aria-label="`@${entry.username} ↓`"
                :data-testid="`chat-type-collectible-down-${entry.username}`"
                @click.stop="controller.moveCollectibleUsername(index, 1)"
              )
                span(aria-hidden="true") ↓
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('UsernamesChannelHelp') }}
  .sidebar-left-section-container(v-if="snapshot.joinToSendVisible || snapshot.joinRequestVisible")
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle(v-if="snapshot.joinToSendVisible")
          .row-title-row.row-row
            .row-title {{ t('ChannelSettingsJoinToSend') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(
                type="checkbox"
                :checked="snapshot.joinToSend"
                data-testid="chat-type-join-to-send"
                @change="controller.setJoinToSend($event.currentTarget.checked)"
              )
              .checkbox-toggle
                .checkbox-toggle-circle
        label.row.row-with-padding.row-with-toggle(v-show="snapshot.joinRequestVisible")
          .row-title-row.row-row
            .row-title {{ t(snapshot.isBroadcast ? 'ChannelSettingsJoinRequestChannel' : 'ChannelSettingsJoinRequest') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(
                type="checkbox"
                :checked="snapshot.joinRequest"
                data-testid="chat-type-join-request"
                @change="controller.setJoinRequest($event.currentTarget.checked)"
              )
              .checkbox-toggle
                .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="snapshot.joinRequestVisible") {{ t(snapshot.linkedChatId && !snapshot.isBroadcast ? 'ChannelSettingsJoinToSendInfo' : 'ChannelSettingsJoinRequestInfo') }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('RestrictSavingContent') }}
            label.checkbox-field.checkbox-field-toggle(:class="{'checkbox-disabled': snapshot.noForwardsBusy}")
              input.checkbox-field-input(
                type="checkbox"
                :checked="snapshot.noForwards"
                :disabled="snapshot.noForwardsBusy"
                data-testid="chat-type-no-forwards"
                @change="controller.toggleNoForwards($event.currentTarget.checked)"
              )
              .checkbox-toggle
                .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.isBroadcast ? 'RestrictSavingContentInfoChannel' : 'RestrictSavingContentInfoGroup') }}
  StateBlock(
    v-if="loadError"
    kind="error"
    :message="t('Error.AnError')"
    :action-label="t('Retry')"
    action-test-id="chat-type-retry"
    test-id="chat-type-error"
    compact
    @action="load"
  )
  StateBlock(
    v-else-if="!snapshot.isReady"
    kind="loading"
    :message="t('Loading')"
    test-id="chat-type-loading"
    compact
  )
  Fab.chat-type-apply(
    icon="check"
    :aria-label="t('Save')"
    :visible="snapshot.canApply"
    :class="{hide: !snapshot.canApply}"
    :busy="snapshot.isSaving"
    test-id="chat-type-apply"
    @click="controller.save()"
  )
</template>

<style scoped>
.chat-type-username-status {
  min-height: var(--ds-space-5);
  padding-inline: var(--ds-space-3);
  padding-block-start: var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.chat-type-username-status.is-valid {
  color: var(--primary-color);
}

.chat-type-username-status.is-error {
  color: var(--danger-color);
}

.chat-type-purchase-link {
  display: block;
  padding-inline: var(--ds-space-3);
  margin-block-start: var(--ds-space-1);
  color: var(--primary-color);
  font-size: var(--ds-text-sm);
}

.chat-type-username-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-10);
  height: var(--ds-space-10);
  border-radius: var(--ds-radius-round);
  color: var(--ds-color-white);
}

.chat-type-username-order {
  display: flex;
  flex: 0 0 auto;
}

.is-disabled {
  pointer-events: none;
  opacity: var(--ds-opacity-disabled);
}
</style>
