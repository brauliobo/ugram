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
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import DsTextField from '@/vue/common/DsTextField.vue';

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
    DsTextField(
      input-id="business-location-address"
      input-test-id="business-location-address"
      :label="t('ChatLocationAddress')"
      placeholder="Street, city, postal code"
      v-model="address"
    )

    DsGrid(:columns="2" gap="sm")
      DsTextField(
        input-id="business-location-lat"
        input-test-id="business-location-lat"
        :label="t('ChatLocationLatitude')"
        inputmode="decimal"
        placeholder="Optional (e.g. 38.7223)"
        v-model="latitude"
      )
      DsTextField(
        input-id="business-location-lng"
        input-test-id="business-location-lng"
        :label="t('ChatLocationLongitude')"
        inputmode="decimal"
        placeholder="Optional (e.g. -9.1393)"
        v-model="longitude"
      )

    DsStateBlock(
      v-if="errorKey"
      kind="error"
      :message="t(errorKey)"
      test-id="business-location-error"
      compact
    )
    DsStateBlock(
      v-if="savedNotice"
      kind="empty"
      icon="check"
      :message="t('Saved')"
      test-id="business-location-saved"
      compact
    )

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
</style>
