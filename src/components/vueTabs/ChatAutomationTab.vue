<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import ChatAutomationBotRow from '@components/vueTabs/ChatAutomationBotRow.vue';
import {toastNew} from '@components/toast';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {CHAT_AUTOMATION_RIGHT_GROUPS, createChatAutomationController, getChatAutomationSaveErrorKey} from '@components/vueTabs/chatAutomationModel';

const props = defineProps({
  tab: {type: Object, required: true},
  connectedBot: {type: Object, required: false},
  managers: {type: Object, required: true},
  navigation: {type: Object, required: true},
  confirmPermissionWarning: {type: Function, required: false},
  confirmPendingBot: {type: Function, required: false},
  confirmUnsaved: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({});
const heroDescriptionAnchor = document.createElement('a');
heroDescriptionAnchor.href = 'https://telegram.org';
heroDescriptionAnchor.target = '_blank';
heroDescriptionAnchor.rel = 'noopener noreferrer';

async function showConfirmation(options) {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  return confirmationPopup(options);
}

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function heroDescription() {
  return t('ChatAutomation.HeroDescription', [heroDescriptionAnchor]);
}

function openRecipientsPicker(excludeUsersOnly) {
  const pickerOptions = controller.getPickerOptions(excludeUsersOnly);
  props.navigation.openRecipientsPicker(pickerOptions, (peerIds, extras) => {
    controller.applyRecipientSelection(excludeUsersOnly, peerIds, extras);
  });
}

function confirmPermissionWarning(warningKey) {
  return showConfirmation({
    titleLangKey: 'ChatAutomation.PermissionWarningTitle',
    descriptionLangKey: warningKey,
    descriptionLangArgs: [snapshot.value.query],
    button: {langKey: 'ChatAutomation.PermissionWarningProceed'}
  }).then(() => true, () => false);
}

function toggleGroup(group) {
  void controller.toggleGroup(group, props.confirmPermissionWarning || confirmPermissionWarning);
}

function toggleRight(key, event) {
  const checked = event.target.checked;
  void controller.toggleRight(key, checked, props.confirmPermissionWarning || confirmPermissionWarning);
}

function save() {
  controller.saveAndClose(() => props.tab.close());
}

function confirmPendingBot() {
  return showConfirmation({
    titleLangKey: 'ChatAutomation.SetupNotCompletedTitle',
    descriptionLangKey: 'ChatAutomation.SetupNotCompletedText',
    button: {langKey: 'ChatAutomation.SetupNotCompletedLeave'}
  }).then(() => true);
}

async function confirmUnsaved() {
  if(!controller.hasChanges()) return;
  const saveButton = {langKey: 'Save'};
  try {
    await showConfirmation({
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription.ChatAutomation',
      button: saveButton,
      buttons: [saveButton, {isCancel: true, langKey: 'Discard'}],
      rejectWithReason: true
    });
  } catch(reason) {
    if(reason === 'closed') throw new Error('CHAT_AUTOMATION_CLOSE_CANCELLED');
    return;
  }
  await controller.save();
}

function handleClose() {
  return controller.confirmClose(props.confirmPendingBot || confirmPendingBot, props.confirmUnsaved || confirmUnsaved);
}

function onBotInput(event) {
  controller.updateBotQuery(event.target.value);
}

function isGroupChecked(group) {
  return controller.isGroupChecked(group);
}

function hasChanges() {
  snapshot.value;
  return controller.hasChanges() && !snapshot.value.saving;
}

function recipientSummary(kind) {
  snapshot.value.userIds;
  snapshot.value.excludedUserIds;
  snapshot.value.categories;
  return controller.getRecipientSummary(kind, (key, args) => t(key, args));
}

function recipientSectionKinds() {
  snapshot.value.excludeSelected;
  return controller.getRecipientSectionKinds();
}

function openBot(userId) {
  props.navigation.openPeer(userId.toPeerId(false));
}

const controller = createChatAutomationController({
  connectedBot: props.connectedBot,
  managers: props.managers,
  onRecipientsEmpty: () => {
    toastNew({langPackKey: 'ChatAutomation.RecipientsEmpty'});
    openRecipientsPicker(false);
  },
  onSaveSuccess: () => toastNew({langPackKey: 'ChatAutomation.SaveSuccess'}),
  onSaveError: (error) => toastNew({langPackKey: getChatAutomationSaveErrorKey(error)})
});
snapshot.value = controller.getSnapshot();

onMounted(() => {
  lifecycle.onDispose(controller.dispose);
  lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  }));
  i18nAdapter.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  props.tab.setConfirmationGuard(handleClose);
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard(undefined);
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.chat-automation-tab(gap="sm" data-testid="chat-automation-tab")
  Teleport(:to="props.tab.header")
    button.btn-icon.btn-confirm.blue(
      v-if="hasChanges()"
      type="button"
      data-testid="chat-automation-save"
      :disabled="snapshot.saving"
      :aria-busy="snapshot.saving"
      @click="save"
    )
      DsIcon(name="check" size="lg")
  DsStack.chat-automation-hero(gap="xs" align="center" data-testid="chat-automation-hero")
    .chat-automation-hero-sticker
      PasscodeLottie(name="ChatAutomation" :size="140")
    .chat-automation-hero-title.text-center.text-overflow-wrap {{ t('ChatAutomation.HeroTitle') }}
    .chat-automation-hero-subtitle.text-center {{ heroDescription() }}
  DsSection(
    :title="t('ChatAutomation.BotDescription')"
    variant="card"
    gap="sm"
    data-chat-automation-section="bot"
    data-testid="chat-automation-bot-section"
  )
    template(v-if="snapshot.botId")
      .chatlist-container(data-testid="chat-automation-bot-dialog")
        ChatAutomationBotRow(
          :user-id="snapshot.botId"
          :middleware="props.tab.middleware"
          @activate="openBot"
        )
    template(v-else)
      .input-wrapper
        input.chat-automation-bot-input(
          type="text"
          :value="snapshot.query"
          :placeholder="t('ChatAutomation.BotPlaceholder')"
          :aria-label="t('ChatAutomation.BotPlaceholder')"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          data-testid="chat-automation-bot-input"
          @input="onBotInput"
        )
      .chatlist-container(data-testid="chat-automation-search-results")
        ChatAutomationBotRow(
          v-for="userId in snapshot.searchResults"
          :key="userId"
          :user-id="userId"
          :middleware="props.tab.middleware"
          addable
          @activate="openBot"
          @add="controller.selectBot"
        )
      .chat-automation-status(v-if="snapshot.searching && !snapshot.searchResults.length" data-testid="chat-automation-searching") {{ t('ChatAutomation.Searching') }}
      .chat-automation-status(v-else-if="snapshot.searchFinished && !snapshot.searchResults.length" data-testid="chat-automation-search-empty") {{ t(snapshot.searchFailed ? 'ChatAutomation.SearchFailed' : (snapshot.unsupportedUserId ? 'ChatAutomation.BotUnsupported' : 'ChatAutomation.BotNotFound')) }}
  DsSection(
    variant="card"
    :padded="false"
    data-chat-automation-section="access"
    data-testid="chat-automation-access"
  )
    .sidebar-left-section-content(role="radiogroup" :aria-label="t('ChatAutomation.AccessibleChats')")
      label.row.row-clickable.hover-effect.row-with-padding
        .row-title-row.row-row
          .row-title
            .radio-field
              input(type="radio" name="chat-automation-access" :checked="snapshot.excludeSelected" @change="controller.setRecipientMode(true)")
              .radio-field-main {{ t('ChatAutomation.AllExcept') }}
      label.row.row-clickable.hover-effect.row-with-padding
        .row-title-row.row-row
          .row-title
            .radio-field
              input(type="radio" name="chat-automation-access" :checked="!snapshot.excludeSelected" @change="controller.setRecipientMode(false)")
              .radio-field-main {{ t('ChatAutomation.OnlySelected') }}
  template(v-for="kind in recipientSectionKinds()" :key="kind")
    DsSection(
      :title="t(kind === 'included' ? 'ChatAutomation.IncludedDescription' : 'ChatAutomation.ExcludedDescription')"
      variant="card"
      gap="xs"
      :data-chat-automation-section="kind + '-chats'"
      :data-testid="'chat-automation-' + kind + '-chats'"
    )
      DsRow(
        clickable
        :title="t(kind === 'included' ? 'ChatAutomation.IncludedChats' : 'ChatAutomation.ExcludedChats')"
        @click="openRecipientsPicker(kind === 'excluded' && !snapshot.excludeSelected)"
      )
        template(#trailing)
          DsStack.chat-automation-recipient-summary(direction="row" gap="xs" align="center")
            span.chat-automation-recipient-summary-text {{ recipientSummary(kind) }}
            DsIcon(name="next" size="sm" muted)
  DsSection(
    v-if="snapshot.botId"
    :title="t('ChatAutomation.Permissions')"
    :caption="t('ChatAutomation.PermissionsDescription')"
    variant="card"
    gap="xs"
    data-chat-automation-section="permissions"
    data-testid="chat-automation-permissions"
  )
    .chat-automation-permission-group(v-for="group in CHAT_AUTOMATION_RIGHT_GROUPS" :key="group.id")
      label.row.no-subtitle.row-clickable.hover-effect.row-with-toggle(:data-testid="'chat-automation-permission-group-' + group.id")
        .row-title-row.row-row
          .row-title {{ t(group.title) }}
          label.checkbox-field.checkbox-field-toggle
            input.checkbox-field-input(type="checkbox" :checked="isGroupChecked(group)" :disabled="snapshot.confirmingPermissions" @change="toggleGroup(group)")
            .checkbox-toggle
              .checkbox-toggle-circle
      label.row.no-subtitle.row-with-toggle(v-for="fixedRight in (group.fixedRights || [])" :key="fixedRight")
        .row-title-row.row-row
          .row-title {{ t(fixedRight) }}
          label.checkbox-field.checkbox-field-toggle.checkbox-disabled
            input.checkbox-field-input(type="checkbox" checked disabled)
            .checkbox-toggle
              .checkbox-toggle-circle
      label.row.no-subtitle.row-with-toggle(v-for="right in group.rights" :key="right.key" :data-testid="'chat-automation-permission-' + right.key")
        .row-title-row.row-row
          .row-title {{ t(right.title) }}
          label.checkbox-field.checkbox-field-toggle
            input.checkbox-field-input(type="checkbox" :checked="snapshot.rights[right.key]" :disabled="snapshot.confirmingPermissions" @change="toggleRight(right.key, $event)")
            .checkbox-toggle
              .checkbox-toggle-circle
  DsSection(v-if="snapshot.botId" variant="card" data-testid="chat-automation-remove")
    DsButton(
      variant="danger"
      size="md"
      icon="delete"
      full-width
      test-id="chat-automation-remove-bot"
      @click="controller.removeBot()"
    ) {{ t('ChatAutomation.RemoveBot') }}
</template>

<style scoped>
.chat-automation-hero {
  padding-bottom: var(--ds-space-4);
}

.chat-automation-hero-sticker {
  position: relative;
  margin: var(--ds-space-0-5) auto var(--ds-space-2);
  width: var(--ds-size-140);
  height: var(--ds-size-140);
  display: flex;
  align-items: center;
  justify-content: center;
}

.chat-automation-hero-title {
  padding-inline: var(--ds-space-4);
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
  font-weight: var(--font-weight-bold);
}

.chat-automation-hero-subtitle {
  padding-inline: var(--ds-space-4);
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
  color: var(--secondary-text-color);
}

.chat-automation-recipient-summary {
  max-width: var(--ds-pct-50);
  color: var(--secondary-text-color);
}

.chat-automation-recipient-summary-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
