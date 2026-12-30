<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import Grid from '@/vue/common/layout/Grid.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import DateTimeInput from '@/vue/common/inputs/DateTimeInput.vue';
import Select from '@/vue/common/inputs/Select.vue';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';
import {
  AWAY_SCHEDULE_TYPES,
  NO_ACTIVITY_DAYS_OPTIONS,
  buildAwayMessage,
  buildGreetingMessage,
  normalizeQuickRepliesResult,
  parseAwayMessage,
  parseGreetingMessage
} from '@components/vueTabs/business/businessModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: false},
  managers: {type: Object, required: false}
});

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab?.managers);
const businessManager = props.managers?.appBusinessManager || managerAccess.get('appBusinessManager');
const profileManager = props.managers?.appProfileManager || managerAccess.get('appProfileManager');

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

const activeMode = ref('greeting');
const shortcuts = shallowRef([]);
const savingGreeting = ref(false);
const savingAway = ref(false);
const errorText = ref('');
const savedNotice = ref('');

const greetingState = ref(parseGreetingMessage(props.payload?.greeting));
const awayState = ref(parseAwayMessage(props.payload?.away));

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const shortcutOptions = computed(() => shortcuts.value.map((item) => ({
  value: String(item.shortcut_id),
  label: `/${item.shortcut}`
})));

const noActivityDaysOptions = computed(() => NO_ACTIVITY_DAYS_OPTIONS.map((daysCount) => ({
  value: String(daysCount),
  label: t('Days', [daysCount])
})));

function updateGreetingField(field, value) {
  greetingState.value = {...greetingState.value, [field]: value};
}

function updateGreetingRecipient(field, value) {
  greetingState.value = {
    ...greetingState.value,
    recipients: {...greetingState.value.recipients, [field]: value}
  };
}

function updateAwayField(field, value) {
  awayState.value = {...awayState.value, [field]: value};
}

function updateAwayRecipient(field, value) {
  awayState.value = {
    ...awayState.value,
    recipients: {...awayState.value.recipients, [field]: value}
  };
}

async function saveGreeting() {
  if(!businessManager?.updateBusinessGreetingMessage || savingGreeting.value) return;
  const payload = buildGreetingMessage(greetingState.value);
  if(payload === null) {
    errorText.value = 'Select a quick reply shortcut for the greeting message.';
    return;
  }
  errorText.value = '';
  savedNotice.value = '';
  savingGreeting.value = true;
  try {
    await businessManager.updateBusinessGreetingMessage(payload);
    if(!lifecycle.disposed) {
      savedNotice.value = 'greeting';
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      savingGreeting.value = false;
    }
  }
}

async function saveAway() {
  if(!businessManager?.updateBusinessAwayMessage || savingAway.value) return;
  const payload = buildAwayMessage(awayState.value);
  if(payload === null) {
    errorText.value = 'Select a quick reply shortcut for the away message.';
    return;
  }
  errorText.value = '';
  savedNotice.value = '';
  savingAway.value = true;
  try {
    await businessManager.updateBusinessAwayMessage(payload);
    if(!lifecycle.disposed) {
      savedNotice.value = 'away';
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      savingAway.value = false;
    }
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

onMounted(async() => {
  const myId = rootScope.myId;
  const userId = typeof myId?.toUserId === 'function' ? myId.toUserId() : myId;
  const [repliesRes, fullRes] = await Promise.all([
    businessManager?.getQuickReplies ? businessManager.getQuickReplies().catch(() => []) : Promise.resolve([]),
    (!props.payload?.greeting && !props.payload?.away && profileManager?.getProfile) ?
      profileManager.getProfile(userId).catch(() => ({})) :
      Promise.resolve(undefined)
  ]);
  if(lifecycle.disposed) return;

  shortcuts.value = normalizeQuickRepliesResult(repliesRes).replies;
  if(fullRes?.business_greeting_message) {
    greetingState.value = parseGreetingMessage(fullRes.business_greeting_message);
  }
  if(fullRes?.business_away_message) {
    awayState.value = parseAwayMessage(fullRes.business_away_message);
  }
  if(!greetingState.value.shortcutId && shortcuts.value.length) {
    updateGreetingField('shortcutId', String(shortcuts.value[0].shortcut_id));
  }
  if(!awayState.value.shortcutId && shortcuts.value.length) {
    updateAwayField('shortcutId', String(shortcuts.value[0].shortcut_id));
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
Stack.business-messages-tab(gap="md" data-testid="business-messages-tab")
  Section(variant="card" gap="sm")
    Grid.business-segment-tabs(:columns="2" gap="xs" role="tablist")
      Button.business-segment-tab(
        variant="ghost"
        size="sm"
        role="tab"
        :aria-selected="activeMode === 'greeting'"
        :class="{'is-active': activeMode === 'greeting'}"
        test-id="business-messages-tab-greeting"
        @click="activeMode = 'greeting'"
      ) Greeting Message
      Button.business-segment-tab(
        variant="ghost"
        size="sm"
        role="tab"
        :aria-selected="activeMode === 'away'"
        :class="{'is-active': activeMode === 'away'}"
        test-id="business-messages-tab-away"
        @click="activeMode = 'away'"
      ) Away Message

  StateBlock(
    v-if="errorText"
    kind="error"
    :message="errorText"
    test-id="business-messages-error"
    compact
  )

  Section(
    v-if="activeMode === 'greeting'"
    title="Greeting Message"
    variant="card"
    gap="md"
    data-testid="business-greeting-panel"
  )
    Checkbox.business-toggle-row(
      variant="toggle"
      :align-right="true"
      label="Send greeting message"
      :checked="greetingState.enabled"
      input-test-id="business-greeting-enabled"
      @change="updateGreetingField('enabled', $event)"
    )

    template(v-if="greetingState.enabled")
      Stack(gap="xs")
        label.business-label(for="greeting-shortcut") Quick Reply Shortcut
        Select(
          v-if="shortcuts.length"
          id="greeting-shortcut"
          select-test-id="business-greeting-shortcut"
          aria-label="Quick Reply Shortcut"
          :model-value="greetingState.shortcutId"
          :options="shortcutOptions"
          full-width
          @update:model-value="updateGreetingField('shortcutId', $event)"
        )
        TextField(
          v-else
          input-id="greeting-shortcut"
          input-test-id="business-greeting-shortcut"
          type="number"
          :min="1"
          :model-value="greetingState.shortcutId"
          placeholder="Shortcut ID"
          aria-label="Quick Reply Shortcut"
          @update:model-value="updateGreetingField('shortcutId', $event)"
        )

      Stack(gap="xs")
        label.business-label(for="greeting-inactivity") Inactivity period
        Select(
          id="greeting-inactivity"
          select-test-id="business-greeting-days"
          aria-label="Inactivity period"
          :model-value="String(greetingState.noActivityDays)"
          :options="noActivityDaysOptions"
          full-width
          @update:model-value="updateGreetingField('noActivityDays', Number($event))"
        )

      Stack(gap="xs")
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.NewChats')"
          :checked="greetingState.recipients.newChats"
          input-test-id="business-greeting-new-chats"
          @change="updateGreetingRecipient('newChats', $event)"
        )
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.ExistingChats')"
          :checked="greetingState.recipients.existingChats"
          input-test-id="business-greeting-existing-chats"
          @change="updateGreetingRecipient('existingChats', $event)"
        )
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.Contacts')"
          :checked="greetingState.recipients.contacts"
          input-test-id="business-greeting-contacts"
          @change="updateGreetingRecipient('contacts', $event)"
        )
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.NonContacts')"
          :checked="greetingState.recipients.nonContacts"
          input-test-id="business-greeting-non-contacts"
          @change="updateGreetingRecipient('nonContacts', $event)"
        )

    StateBlock(
      v-if="savedNotice === 'greeting'"
      kind="empty"
      icon="check"
      :message="t('Saved')"
      test-id="business-greeting-saved"
      compact
    )
    Stack(direction="row" gap="sm" align="center" wrap)
      Button(
        variant="primary"
        size="sm"
        :disabled="savingGreeting"
        test-id="business-greeting-save"
        @click="saveGreeting"
      ) {{ t('Save') }}

  Section(
    v-else
    title="Away Message"
    variant="card"
    gap="md"
    data-testid="business-away-panel"
  )
    Checkbox.business-toggle-row(
      variant="toggle"
      :align-right="true"
      label="Send away message"
      :checked="awayState.enabled"
      input-test-id="business-away-enabled"
      @change="updateAwayField('enabled', $event)"
    )

    template(v-if="awayState.enabled")
      Stack(gap="xs")
        label.business-label(for="away-shortcut") Quick Reply Shortcut
        Select(
          v-if="shortcuts.length"
          id="away-shortcut"
          select-test-id="business-away-shortcut"
          aria-label="Quick Reply Shortcut"
          :model-value="awayState.shortcutId"
          :options="shortcutOptions"
          full-width
          @update:model-value="updateAwayField('shortcutId', $event)"
        )
        TextField(
          v-else
          input-id="away-shortcut"
          input-test-id="business-away-shortcut"
          type="number"
          :min="1"
          :model-value="awayState.shortcutId"
          placeholder="Shortcut ID"
          aria-label="Quick Reply Shortcut"
          @update:model-value="updateAwayField('shortcutId', $event)"
        )

      Stack(gap="xs")
        label.business-label(for="away-schedule") Schedule
        Select(
          id="away-schedule"
          select-test-id="business-away-schedule"
          aria-label="Schedule"
          :model-value="awayState.scheduleType"
          :options="AWAY_SCHEDULE_TYPES"
          full-width
          @update:model-value="updateAwayField('scheduleType', $event)"
        )

      Grid(v-if="awayState.scheduleType === 'custom'" :columns="2" gap="sm")
        DateTimeInput(
          type="datetime-local"
          input-id="away-start"
          label="Start"
          input-test-id="business-away-start"
          :model-value="awayState.startDate"
          @update:model-value="updateAwayField('startDate', $event)"
        )
        DateTimeInput(
          type="datetime-local"
          input-id="away-end"
          label="End"
          input-test-id="business-away-end"
          :model-value="awayState.endDate"
          @update:model-value="updateAwayField('endDate', $event)"
        )

      Checkbox.business-toggle-row(
        variant="toggle"
        :align-right="true"
        label="Only when offline"
        :checked="awayState.offlineOnly"
        input-test-id="business-away-offline-only"
        @change="updateAwayField('offlineOnly', $event)"
      )

      Stack(gap="xs")
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.ExistingChats')"
          :checked="awayState.recipients.existingChats"
          input-test-id="business-away-existing-chats"
          @change="updateAwayRecipient('existingChats', $event)"
        )
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.NewChats')"
          :checked="awayState.recipients.newChats"
          input-test-id="business-away-new-chats"
          @change="updateAwayRecipient('newChats', $event)"
        )
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.Contacts')"
          :checked="awayState.recipients.contacts"
          input-test-id="business-away-contacts"
          @change="updateAwayRecipient('contacts', $event)"
        )
        Checkbox.business-toggle-row(
          variant="toggle"
          :align-right="true"
          :label="t('ChatAutomation.NonContacts')"
          :checked="awayState.recipients.nonContacts"
          input-test-id="business-away-non-contacts"
          @change="updateAwayRecipient('nonContacts', $event)"
        )

    StateBlock(
      v-if="savedNotice === 'away'"
      kind="empty"
      icon="check"
      :message="t('Saved')"
      test-id="business-away-saved"
      compact
    )
    Stack(direction="row" gap="sm" align="center" wrap)
      Button(
        variant="primary"
        size="sm"
        :disabled="savingAway"
        test-id="business-away-save"
        @click="saveAway"
      ) {{ t('Save') }}
</template>

<style scoped>
.business-messages-tab {
  padding-bottom: var(--ds-space-8);
}

.business-segment-tabs {
  padding: var(--ds-space-1);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-subtle);
}

.business-segment-tab {
  color: var(--ds-text-secondary);
}

.business-segment-tab.is-active {
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  box-shadow: var(--ds-shadow-sm);
}

.business-toggle-row {
  padding: var(--ds-space-2) 0;
}

.business-label {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}
</style>
