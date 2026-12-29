<script setup vapor>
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
import styles from '@components/vueTabs/business/businessTabs.module.scss';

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
div(:class="styles.tabRoot" data-testid="business-location-tab")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") {{ t('BusinessProfileLocation') }}
          div(:class="styles.sectionBody")
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="business-location-address") {{ t('ChatLocationAddress') }}
              input#business-location-address(
                type="text"
                :class="styles.input"
                :value="address"
                placeholder="Street, city, postal code"
                data-testid="business-location-address"
                @input="address = $event.target.value"
              )

            div(:class="styles.fieldRow")
              div(:class="[styles.fieldGroup, styles.fieldHalf]")
                label(:class="styles.label" for="business-location-lat") {{ t('ChatLocationLatitude') }}
                input#business-location-lat(
                  type="text"
                  inputmode="decimal"
                  :class="styles.input"
                  :value="latitude"
                  placeholder="Optional (e.g. 38.7223)"
                  data-testid="business-location-lat"
                  @input="latitude = $event.target.value"
                )
              div(:class="[styles.fieldGroup, styles.fieldHalf]")
                label(:class="styles.label" for="business-location-lng") {{ t('ChatLocationLongitude') }}
                input#business-location-lng(
                  type="text"
                  inputmode="decimal"
                  :class="styles.input"
                  :value="longitude"
                  placeholder="Optional (e.g. -9.1393)"
                  data-testid="business-location-lng"
                  @input="longitude = $event.target.value"
                )

            div(v-if="errorKey" :class="styles.errorMessage" data-testid="business-location-error") {{ t(errorKey) }}
            div(v-if="savedNotice" :class="styles.statusMessage" data-testid="business-location-saved") {{ t('Saved') }}

            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="saving"
                data-testid="business-location-save"
                @click="saveLocation"
              ) {{ t('Save') }}
              button(
                type="button"
                :class="styles.dangerBtn"
                :disabled="saving"
                data-testid="business-location-clear"
                @click="clearLocation"
              ) {{ t('ChatLocationClear') }}
</template>
