<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {formatDate} from '@helpers/date';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import mediaHeaderStyles from '@components/mediaHeader.module.scss';
import styles from '@components/sidebarLeft/tabs/connectedBotSession.module.scss';
import ActiveSessionsConfirmDialog from '@components/vueTabs/ActiveSessionsConfirmDialog.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createConnectedBotSessionController, getConnectedBotPeerId} from '@components/vueTabs/connectedBotSessionModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess, toPlainText} from '@/vue/adapters';

const props = defineProps({
  botTitle: {type: String, required: false},
  botUsername: {type: String, required: false},
  connectedBot: {type: Object, required: true},
  eventSource: {type: Object, required: false},
  managers: {type: Object, required: false},
  navigation: {type: Object, required: true},
  onError: {type: Function, required: false},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const dialogOpen = ref(false);
const snapshot = ref({connectedBot: props.connectedBot, isTerminating: false});
const managerAccess = props.managers ? undefined : createManagerAccess();
const managers = props.managers || {
  appBusinessManager: managerAccess.get('appBusinessManager')
};

i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function showError(error) {
  if(props.onError) props.onError({error, langPackKey: 'Error.AnError'});
  else toastNew({langPackKey: 'Error.AnError'});
}

const controller = createConnectedBotSessionController({
  connectedBot: props.connectedBot,
  eventSource: props.eventSource,
  managers,
  onClose: props.tab.close,
  onError: showError
});
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
const botPeerId = computed(() => getConnectedBotPeerId(snapshot.value.connectedBot));
const sessionDate = computed(() => {
  const date = snapshot.value.connectedBot.date;
  return date ? toPlainText(formatDate(new Date(date * 1000), {withTime: true, shortMonth: true})) : '';
});

function openAutomation() {
  props.navigation.openAutomation(snapshot.value.connectedBot);
}

function openProfile() {
  props.navigation.openProfile(botPeerId.value);
}

function handleManageKeydown(event) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  openAutomation();
}

async function terminate() {
  if(snapshot.value.isTerminating) return;
  await controller.terminate();
  dialogOpen.value = false;
}

onBeforeUnmount(() => {
  unsubscribe();
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.connected-bot-session(data-testid="connected-bot-session")
  div.connected-bot-session-header(
    :class="[mediaHeaderStyles.container, styles.heroHeader]"
    data-testid="connected-bot-session-header"
  )
    div.connected-bot-session-sticker(:class="mediaHeaderStyles.sticker")
      SessionAvatar(:peer-id="botPeerId" :size="100" :middleware="props.tab.middleware")
    div.connected-bot-session-title(:class="[mediaHeaderStyles.title, 'text-center', 'text-overflow-wrap']")
      template(v-if="props.botTitle") {{ props.botTitle }}
      SessionPeerTitle(v-else :peer-id="botPeerId")
    div.connected-bot-session-subtitle(:class="[mediaHeaderStyles.subtitle, 'text-center']")
      div {{ t('ChatAutomation.Session') }}
      button.profile-link(
        type="button"
        :class="styles.profileLink"
        data-testid="connected-bot-session-profile"
        @click="openProfile"
      )
        template(v-if="props.botUsername") {{ props.botUsername }}
        SessionPeerTitle(v-else :peer-id="botPeerId" :username="true")

  .sidebar-left-section-container(data-testid="connected-bot-session-details")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ChatAutomation.ConnectedFrom') }}
          .row.no-subtitle.row-with-padding
            .row-title-row.row-row
              .row-title {{ t('ChatAutomation.SessionDevice') }}
              .row-title.row-title-right.row-title-right-secondary(:class="styles.userAgent") {{ snapshot.connectedBot.device || '—' }}
          .row.no-subtitle.row-with-padding(v-if="sessionDate")
            .row-title-row.row-row
              .row-title {{ t('ChatAutomation.SessionDate') }}
              .row-title.row-title-right.row-title-right-secondary {{ sessionDate }}
          .row.no-subtitle.row-with-padding
            .row-title-row.row-row
              .row-title {{ t('ChatAutomation.SessionLocation') }}
              .row-title.row-title-right.row-title-right-secondary {{ snapshot.connectedBot.location || '—' }}

  .sidebar-left-section-container(data-testid="connected-bot-session-automation")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .row.no-subtitle.row-clickable.hover-effect(
            :class="styles.manageRow"
            role="button"
            tabindex="0"
            data-testid="connected-bot-session-manage"
            @click="openAutomation"
            @keydown="handleManageKeydown"
          )
            .row-title-row.row-row
              .row-title {{ t('ChatAutomation.ManageAutomation') }}

  .sidebar-left-section-container(data-testid="connected-bot-session-terminate-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.danger(
            type="button"
            data-testid="connected-bot-session-terminate"
            :disabled="snapshot.isTerminating"
            :aria-busy="snapshot.isTerminating"
            @click="dialogOpen = true"
          )
            span.tgico.button-icon(aria-hidden="true") {{ getIconContent('stop') }}
            | {{ t('ChatAutomation.TerminateSession') }}

  ActiveSessionsConfirmDialog(
    :open="dialogOpen"
    :busy="snapshot.isTerminating"
    :title="t('AreYouSureSessionTitle')"
    :description="t('TerminateSessionText')"
    :confirm-label="t('Terminate')"
    :cancel-label="t('Cancel')"
    test-id="connected-bot-session-terminate-dialog"
    @close="dialogOpen = false"
    @confirm="terminate"
  )
</template>
