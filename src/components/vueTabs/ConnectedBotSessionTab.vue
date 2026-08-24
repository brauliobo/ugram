<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue';
import type {ConnectedBot} from '@layer';
import type {Middleware} from '@helpers/middleware';
import {formatDate} from '@helpers/date';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import type {LangPackKey} from '@lib/langPack';
import mediaHeaderStyles from '@components/mediaHeader.module.scss';
import styles from '@components/sidebarLeft/tabs/connectedBotSession.module.scss';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {
  createConnectedBotSessionController,
  getConnectedBotPeerId,
  type ConnectedBotSessionManagers,
  type ConnectedBotSessionNavigation,
  type ConnectedBotSessionSnapshot
} from '@components/vueTabs/connectedBotSessionModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';

type ConnectedBotSessionTabBridge = VueTabBridge & {
  middleware: Middleware
};

const props = defineProps<{
  tab: ConnectedBotSessionTabBridge,
  connectedBot: ConnectedBot.connectedBot,
  navigation: ConnectedBotSessionNavigation,
  managers?: ConnectedBotSessionManagers,
  eventSource?: RootScopeEventSource,
  confirmTermination?: () => Promise<boolean>,
  botTitle?: string,
  botUsername?: string,
  onError?: (error: unknown) => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref<ConnectedBotSessionSnapshot>({
  connectedBot: props.connectedBot,
  isTerminating: false
});
const managerAccess = props.managers ? undefined : createManagerAccess();
const managers = props.managers || {
  appBusinessManager: managerAccess!.get('appBusinessManager')
};

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function confirmTermination() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(lifecycle.disposed) return false;

  try {
    await confirmationPopup({
      titleLangKey: 'AreYouSureSessionTitle',
      descriptionLangKey: 'TerminateSessionText',
      button: {
        langKey: 'Terminate',
        isDanger: true
      }
    });
    return true;
  } catch{
    return false;
  }
}

function showError(error: unknown) {
  props.onError?.(error);
  if(!props.onError) {
    toastNew({langPackKey: 'Error.AnError'});
  }
}

const controller = createConnectedBotSessionController({
  connectedBot: props.connectedBot,
  managers,
  confirmTermination: props.confirmTermination || confirmTermination,
  eventSource: props.eventSource,
  onClose: props.tab.close,
  onError: showError
});
const unsubscribe = controller.subscribe((nextSnapshot) => {
  snapshot.value = nextSnapshot;
});

const botPeerId = computed(() => getConnectedBotPeerId(snapshot.value.connectedBot));
const sessionDate = computed(() => {
  const date = snapshot.value.connectedBot.date;
  return date ? formatDate(new Date(date * 1000), {withTime: true, shortMonth: true}) : '';
});

function openAutomation() {
  props.navigation.openAutomation(snapshot.value.connectedBot);
}

function openProfile() {
  props.navigation.openProfile(botPeerId.value);
}

function handleManageKeydown(event: KeyboardEvent) {
  if(event.key !== 'Enter' && event.key !== ' ') return;

  event.preventDefault();
  openAutomation();
}

function terminate() {
  void controller.terminate();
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
            @click="terminate"
          )
            span.tgico.button-icon {{ getIconContent('stop') }}
            | {{ t('ChatAutomation.TerminateSession') }}
</template>
