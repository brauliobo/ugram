<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';
import {
  parseLocationForm,
  validateAndBuildLocation
} from '@components/vueTabs/business/businessModel';
import DsButton from '@/vue/common/DsButton.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';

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

const initial = parseLocationForm(props.payload?.location);
const address = ref(initial.address);
const latitude = ref(initial.latitude);
const longitude = ref(initial.longitude);
const errorKey = ref('');
const saving = ref(false);
const savedNotice = ref(false);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

async function saveLocation() {
  if(!businessManager?.updateBusinessLocation || saving.value) return;
  const check = validateAndBuildLocation({
    address: address.value,
    latitude: latitude.value,
    longitude: longitude.value
  });
  if(!check.valid) {
    errorKey.value = check.errorKey || 'ChatLocationInvalid';
    savedNotice.value = false;
    return;
  }
  errorKey.value = '';
  saving.value = true;
  savedNotice.value = false;
  try {
    await businessManager.updateBusinessLocation(check.payload);
    if(!lifecycle.disposed) {
      savedNotice.value = true;
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      saving.value = false;
    }
  }
}

async function clearLocation() {
  if(!businessManager?.updateBusinessLocation || saving.value) return;
  errorKey.value = '';
  saving.value = true;
  savedNotice.value = false;
  try {
    await businessManager.updateBusinessLocation(undefined);
    if(!lifecycle.disposed) {
      address.value = '';
      latitude.value = '';
      longitude.value = '';
      savedNotice.value = true;
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      saving.value = false;
    }
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

onMounted(async() => {
  if(props.payload?.location || !profileManager?.getProfile) return;
  const myId = rootScope.myId;
  const userId = typeof myId?.toUserId === 'function' ? myId.toUserId() : myId;
  try {
    const full = await profileManager.getProfile(userId);
    if(!lifecycle.disposed && full?.business_location) {
      const parsed = parseLocationForm(full.business_location);
      address.value = parsed.address;
      latitude.value = parsed.latitude;
      longitude.value = parsed.longitude;
    }
  } catch{
    // Leave form empty when profile fetch fails.
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.business-location-tab(gap="md" data-testid="business-location-tab")
  DsSection(:title="t('BusinessProfileLocation')" variant="card" gap="md")
    DsStack(gap="xs")
      label.business-label(for="business-location-address") {{ t('ChatLocationAddress') }}
      input#business-location-address.business-input(
        type="text"
        :value="address"
        placeholder="Street, city, postal code"
        data-testid="business-location-address"
        @input="address = $event.target.value"
      )

    DsGrid(:columns="2" gap="sm")
      DsStack(gap="xs")
        label.business-label(for="business-location-lat") {{ t('ChatLocationLatitude') }}
        input#business-location-lat.business-input(
          type="text"
          inputmode="decimal"
          :value="latitude"
          placeholder="Optional (e.g. 38.7223)"
          data-testid="business-location-lat"
          @input="latitude = $event.target.value"
        )
      DsStack(gap="xs")
        label.business-label(for="business-location-lng") {{ t('ChatLocationLongitude') }}
        input#business-location-lng.business-input(
          type="text"
          inputmode="decimal"
          :value="longitude"
          placeholder="Optional (e.g. -9.1393)"
          data-testid="business-location-lng"
          @input="longitude = $event.target.value"
        )

    .business-error-message(v-if="errorKey" data-testid="business-location-error") {{ t(errorKey) }}
    .business-status-message(v-if="savedNotice" data-testid="business-location-saved") {{ t('Saved') }}

    DsStack(direction="row" gap="sm" align="center" wrap)
      DsButton(
        variant="primary"
        size="sm"
        :disabled="saving"
        test-id="business-location-save"
        @click="saveLocation"
      ) {{ t('Save') }}
      DsButton(
        variant="danger"
        size="sm"
        :disabled="saving"
        test-id="business-location-clear"
        @click="clearLocation"
      ) {{ t('ChatLocationClear') }}
</template>

<style scoped>
.business-location-tab {
  padding-bottom: var(--ds-space-8);
}

.business-label {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}

.business-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--ds-space-2) var(--ds-space-3);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  font-family: inherit;
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.business-input:focus {
  outline: none;
  border-color: var(--ds-accent-telegram);
  box-shadow: var(--ds-ring-accent);
}

.business-status-message {
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  background: var(--ds-surface-accent-subtle);
  color: var(--ds-accent-telegram);
}

.business-error-message {
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  background: var(--ds-surface-danger-subtle);
  color: var(--ds-danger);
}
</style>
