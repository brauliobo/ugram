<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {ConnectedBot} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type {Middleware} from '@helpers/middleware';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import {getIconContent} from '@components/icon';
import type {PopupConfirmationOptions} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import mediaHeaderStyles from '@components/mediaHeader.module.scss';
import styles from '@components/sidebarLeft/tabs/chatAutomation.module.scss';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {
  CHAT_AUTOMATION_RIGHT_GROUPS,
  createChatAutomationController,
  getChatAutomationSaveErrorKey,
  type ChatAutomationController,
  type ChatAutomationManagers,
  type ChatAutomationPrimitives,
  type ChatAutomationRightGroup,
  type ChatAutomationRightKey,
  type ChatAutomationSnapshot
} from '@components/vueTabs/chatAutomationModel';

type ChatAutomationTabBridge = VueTabBridge & {
  container: HTMLElement,
  middleware: Middleware,
  slider: unknown
};

const props = defineProps<{
  tab: ChatAutomationTabBridge,
  connectedBot?: ConnectedBot.connectedBot,
  managers: ChatAutomationManagers,
  primitives: ChatAutomationPrimitives,
  confirmPermissionWarning?: (warningKey: LangPackKey) => Promise<boolean>,
  confirmPendingBot?: () => Promise<boolean>,
  confirmUnsaved?: () => Promise<void>
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref<ChatAutomationSnapshot>({} as ChatAutomationSnapshot);
const botHost = ref<HTMLDivElement>();
let botDialogCleanups: (() => void)[] = [];
const heroDescriptionAnchor = document.createElement('a');
heroDescriptionAnchor.href = 'https://telegram.org';
heroDescriptionAnchor.target = '_blank';
heroDescriptionAnchor.rel = 'noopener noreferrer';

async function showConfirmation(options: PopupConfirmationOptions) {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  return confirmationPopup(options);
}

function t(key: LangPackKey, args?: unknown[]) {
  languageVersion.value;
  return i18nAdapter.t(key, args as never);
}

function renderBotDialogs() {
  botDialogCleanups.forEach((cleanup) => cleanup());
  botDialogCleanups = [];
  if(!botHost.value) return;
  botHost.value.replaceChildren();
  const current = snapshot.value;
  if(current.botId) {
    botDialogCleanups.push(props.primitives.renderBotDialog({
      container: botHost.value,
      userId: current.botId
    }));
    return;
  }
  current.searchResults.forEach((userId) => {
    botDialogCleanups.push(props.primitives.renderBotDialog({
      container: botHost.value!,
      userId,
      onAdd: () => controller.selectBot(userId)
    }));
  });
}

function heroDescription() {
  return t('ChatAutomation.HeroDescription', [heroDescriptionAnchor]);
}

function openRecipientsPicker(excludeUsersOnly: boolean) {
  const pickerOptions = controller.getPickerOptions(excludeUsersOnly);
  props.primitives.openRecipientsPicker(pickerOptions, (peerIds, extras) => {
    controller.applyRecipientSelection(excludeUsersOnly, peerIds, extras);
  });
}

function confirmPermissionWarning(warningKey: LangPackKey) {
  return showConfirmation({
    titleLangKey: 'ChatAutomation.PermissionWarningTitle',
    descriptionLangKey: warningKey,
    descriptionLangArgs: [snapshot.value.query],
    button: {langKey: 'ChatAutomation.PermissionWarningProceed'}
  }).then(() => true, () => false);
}

function toggleGroup(group: ChatAutomationRightGroup) {
  void controller.toggleGroup(group, props.confirmPermissionWarning || confirmPermissionWarning);
}

function toggleRight(key: ChatAutomationRightKey, event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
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
  const saveButton = {langKey: 'Save'} as const;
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
  return controller.confirmClose(
    props.confirmPendingBot || confirmPendingBot,
    props.confirmUnsaved || confirmUnsaved
  );
}

function onBotInput(event: Event) {
  controller.updateBotQuery((event.target as HTMLInputElement).value);
}

function isGroupChecked(group: ChatAutomationRightGroup) {
  return controller.isGroupChecked(group);
}

function hasChanges() {
  return controller.hasChanges() && !snapshot.value.saving;
}

function recipientSummary(kind: 'included' | 'excluded') {
  return controller.getRecipientSummary(kind, (key, args) => t(key, args));
}

function isIncluded(kind: 'included' | 'excluded') {
  return kind === 'included';
}

watch(
  () => [snapshot.value.botId, snapshot.value.searchResults?.join(',')],
  () => void nextTick(renderBotDialogs)
);

const controller: ChatAutomationController = createChatAutomationController({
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
  void nextTick(renderBotDialogs);
});

onBeforeUnmount(() => {
  botDialogCleanups.forEach((cleanup) => cleanup());
  botDialogCleanups = [];
  props.tab.setConfirmationGuard(undefined);
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-automation-tab(data-testid="chat-automation-tab")
  Teleport(:to="props.tab.header")
    button.btn-icon.btn-confirm.blue(
      v-if="hasChanges()"
      type="button"
      data-testid="chat-automation-save"
      :disabled="snapshot.saving"
      :aria-busy="snapshot.saving"
      @click="save"
    )
      span.tgico {{ getIconContent('check') }}
  div(:class="[mediaHeaderStyles.container, styles.heroHeader]" data-testid="chat-automation-hero")
    div(:class="mediaHeaderStyles.sticker")
      PasscodeLottie(name="ChatAutomation" :size="140")
    div(:class="[mediaHeaderStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('ChatAutomation.HeroTitle') }}
    div(:class="[mediaHeaderStyles.subtitle, 'text-center']") {{ heroDescription() }}
  .sidebar-left-section-container(data-chat-automation-section="bot" data-testid="chat-automation-bot-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ChatAutomation.BotDescription') }}
          template(v-if="snapshot.botId")
            div.chatlist-container(ref="botHost" data-testid="chat-automation-bot-dialog")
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
            .chatlist-container(ref="botHost" data-testid="chat-automation-search-results")
            .chat-automation-status(v-if="snapshot.searching" data-testid="chat-automation-searching") {{ t('ChatAutomation.Searching') }}
            .chat-automation-status(v-else-if="snapshot.searchFinished && !snapshot.searchResults.length" data-testid="chat-automation-search-empty") {{ t(snapshot.searchFailed ? 'ChatAutomation.SearchFailed' : (snapshot.unsupportedUserId ? 'ChatAutomation.BotUnsupported' : 'ChatAutomation.BotNotFound')) }}
  .sidebar-left-section-container(data-chat-automation-section="access" data-testid="chat-automation-access")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content(role="radiogroup" :aria-label="t('ChatAutomation.AccessibleChats')")
          label.row.row-clickable.hover-effect.row-with-padding
            input(type="radio" name="chat-automation-access" :checked="snapshot.excludeSelected" @change="controller.setRecipientMode(true)")
            .row-title {{ t('ChatAutomation.AllExcept') }}
          label.row.row-clickable.hover-effect.row-with-padding
            input(type="radio" name="chat-automation-access" :checked="!snapshot.excludeSelected" @change="controller.setRecipientMode(false)")
            .row-title {{ t('ChatAutomation.OnlySelected') }}
  template(v-for="kind in controller.getRecipientSectionKinds()" :key="kind")
    .sidebar-left-section-container(:data-chat-automation-section="kind + '-chats'" :data-testid="'chat-automation-' + kind + '-chats'")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t(kind === 'included' ? 'ChatAutomation.IncludedDescription' : 'ChatAutomation.ExcludedDescription') }}
            .row.row-clickable.hover-effect.row-with-padding(
              :class="styles.recipientRow"
              role="button"
              tabindex="0"
              @click="openRecipientsPicker(kind === 'excluded' && !snapshot.excludeSelected)"
            )
              .row-title(:class="styles.recipientTitle") {{ t(kind === 'included' ? 'ChatAutomation.IncludedChats' : 'ChatAutomation.ExcludedChats') }}
              .row-title.row-title-right.row-title-right-secondary(:class="styles.recipientSummary")
                span(:class="styles.recipientSummaryText") {{ recipientSummary(kind) }}
                span(:class="styles.recipientSummaryIcon") {{ getIconContent('next') }}
  .sidebar-left-section-container(v-if="snapshot.botId" data-chat-automation-section="permissions" data-testid="chat-automation-permissions")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ChatAutomation.Permissions') }}
          .sidebar-left-section-caption {{ t('ChatAutomation.PermissionsDescription') }}
          .chat-automation-permission-group(v-for="group in CHAT_AUTOMATION_RIGHT_GROUPS" :key="group.id")
            label.row.row-clickable.hover-effect.row-with-padding(data-testid="chat-automation-permission-group")
              input(type="checkbox" :checked="isGroupChecked(group)" :disabled="snapshot.confirmingPermissions" @change="toggleGroup(group)")
              .row-title {{ t(group.title) }}
            label.row.row-with-padding(v-for="fixedRight in (group.fixedRights || [])" :key="fixedRight")
              input(type="checkbox" checked disabled)
              .row-title {{ t(fixedRight) }}
            label.row.row-with-padding(v-for="right in group.rights" :key="right.key")
              input(type="checkbox" :checked="snapshot.rights[right.key]" :disabled="snapshot.confirmingPermissions" @change="toggleRight(right.key, $event)")
              .row-title {{ t(right.title) }}
  .sidebar-left-section-container(v-if="snapshot.botId" data-testid="chat-automation-remove")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.danger(type="button" data-testid="chat-automation-remove-bot" @click="controller.removeBot()")
            span.tgico {{ getIconContent('delete') }}
            | {{ t('ChatAutomation.RemoveBot') }}
</template>
