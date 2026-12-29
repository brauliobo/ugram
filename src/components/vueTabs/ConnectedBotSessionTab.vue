<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {formatDate} from '@helpers/date';
import {toastNew} from '@components/toast';
import DsButton from '@/vue/common/DsButton.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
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
DsStack.connected-bot-session(gap="sm" data-testid="connected-bot-session")
  DsStack.connected-bot-session-header(
    gap="xs"
    align="center"
    data-testid="connected-bot-session-header"
  )
    .connected-bot-session-sticker
      SessionAvatar(:peer-id="botPeerId" :size="100" :middleware="props.tab.middleware")
    .connected-bot-session-title.text-center.text-overflow-wrap
      template(v-if="props.botTitle") {{ props.botTitle }}
      SessionPeerTitle(v-else :peer-id="botPeerId")
    .connected-bot-session-subtitle.text-center
      div {{ t('ChatAutomation.Session') }}
      button.connected-bot-session-profile-link(
        type="button"
        data-testid="connected-bot-session-profile"
        @click="openProfile"
      )
        template(v-if="props.botUsername") {{ props.botUsername }}
        SessionPeerTitle(v-else :peer-id="botPeerId" :username="true")

  DsSection(
    :title="t('ChatAutomation.ConnectedFrom')"
    variant="card"
    gap="xs"
    data-testid="connected-bot-session-details"
  )
    DsRow(:title="t('ChatAutomation.SessionDevice')")
      template(#trailing)
        span.connected-bot-session-detail-value.connected-bot-session-user-agent {{ snapshot.connectedBot.device || '—' }}
    DsRow(v-if="sessionDate" :title="t('ChatAutomation.SessionDate')")
      template(#trailing)
        span.connected-bot-session-detail-value {{ sessionDate }}
    DsRow(:title="t('ChatAutomation.SessionLocation')")
      template(#trailing)
        span.connected-bot-session-detail-value {{ snapshot.connectedBot.location || '—' }}

  DsSection(variant="card" :padded="false" data-testid="connected-bot-session-automation")
    DsRow.connected-bot-session-manage(
      clickable
      :title="t('ChatAutomation.ManageAutomation')"
      test-id="connected-bot-session-manage"
      @click="openAutomation"
    )

  DsSection(variant="card" data-testid="connected-bot-session-terminate-section")
    DsButton(
      variant="danger"
      size="md"
      icon="stop"
      full-width
      :disabled="snapshot.isTerminating"
      :aria-busy="snapshot.isTerminating"
      test-id="connected-bot-session-terminate"
      @click="dialogOpen = true"
    ) {{ t('ChatAutomation.TerminateSession') }}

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

<style scoped>
.connected-bot-session-header {
  padding-top: var(--ds-space-4);
  padding-bottom: var(--ds-space-4);
}

.connected-bot-session-sticker {
  position: relative;
  margin: var(--ds-space-0-5) auto var(--ds-space-2);
  width: var(--ds-size-128);
  height: var(--ds-size-128);
  display: flex;
  align-items: center;
  justify-content: center;
}

.connected-bot-session-title {
  padding-inline: var(--ds-space-4);
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
  font-weight: var(--font-weight-bold);
}

.connected-bot-session-subtitle {
  padding-inline: var(--ds-space-4);
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
  color: var(--secondary-text-color);
}

.connected-bot-session-profile-link {
  padding: 0;
  border: 0;
  color: var(--primary-color);
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.connected-bot-session-profile-link:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-0-5);
}

.connected-bot-session-detail-value {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.connected-bot-session-user-agent {
  max-width: var(--ds-pct-60);
  text-align: end;
}

.connected-bot-session-manage {
  color: var(--primary-color);
}
</style>
