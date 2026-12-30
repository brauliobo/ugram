<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsTextField from '@/vue/common/DsTextField.vue';

const props = defineProps({
  onChange: {type: Function, required: true},
  registerFocusInvalid: {type: Function, required: true},
  registerSetPhone: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const firstName = ref('');
const lastName = ref('');
const phone = ref('');
const firstNameInput = shallowRef();
const phoneInput = shallowRef();
const invalidName = ref(false);
const invalidPhone = ref(false);
const initials = computed(() => `${firstName.value.charAt(0)}${lastName.value.charAt(0)}`.toUpperCase() || '?');

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function update(key, value) {
  if(key === 'firstName') {
    firstName.value = value;
    invalidName.value = false;
  } else if(key === 'lastName') lastName.value = value;
  else {
    phone.value = value;
    invalidPhone.value = false;
  }
  props.onChange({[key]: value});
}

function focusInvalid(validation) {
  invalidName.value = !validation.nameValid;
  invalidPhone.value = !validation.phoneValid;
  (validation.nameValid ? phoneInput : firstNameInput).value?.focus();
}

function setPhone(value) {
  phone.value = value;
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  props.registerFocusInvalid(focusInvalid);
  props.registerSetPhone(setPhone);
});
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
DsStack.create-contact-native-content(gap="md")
  DsRow.create-contact-native-row
    template(#leading="")
      .create-contact-native-avatar.avatar-placeholder(aria-hidden="true") {{ initials }}
    DsStack(gap="md" full-width)
      DsTextField(
        ref="firstNameInput"
        :model-value="firstName"
        :label="t('FirstName')"
        autofocus
        autocomplete="given-name"
        maxlength="70"
        name="create-contact-name"
        :error="invalidName ? t('FirstName') : ''"
        @input="(value) => update('firstName', value)"
      )
      DsTextField(
        :model-value="lastName"
        :label="t('LastName')"
        autocomplete="family-name"
        maxlength="70"
        name="create-contact-lastname"
        @input="(value) => update('lastName', value)"
      )
  DsTextField(
    ref="phoneInput"
    :model-value="phone"
    :label="t('Phone')"
    autocomplete="tel"
    inputmode="tel"
    name="create-contact-phone"
    :error="invalidPhone ? t('Error.AnError') : ''"
    @input="(value) => update('phone', value)"
  )
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
@use "../../scss/shared" as *;

.popup-create-contact {
  --popup-width: var(--ds-size-420);
  --popup-border-radius: var(--ds-radius-3xl);

  .popup-container {
    padding: 0 var(--ds-space-4) var(--ds-space-4) !important;
  }

  .popup-header {
    padding: 0 !important;

    .btn-primary {
      width: auto;
      height: var(--ds-space-10);
      padding: 0 var(--ds-space-5);
      border-radius: $border-radius-medium;
      text-transform: uppercase;
    }
  }

  .input-field {
    width: 100%;
    flex: 0 0 auto;
    margin-top: var(--ds-space-4);
  }

  .name-fields {
    position: relative;
    display: flex;
    flex-direction: column;
    padding-inline-start: var(--ds-space-16);
  }

  .avatar-placeholder {
    position: absolute;
    left: 0;
    top: var(--ds-pct-50);
    transform: translateY(var(--ds-pct-neg-50));
  }
}

.popup-create-contact-native .popup-container {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
}

.create-contact-native-row {
  padding: 0;
}

.create-contact-native-avatar {
  display: grid;
  place-items: center;
  align-self: center;
  width: var(--ds-size-100);
  height: var(--ds-size-100);
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  color: var(--badge-text-color);
  font-size: var(--ds-text-5xl);
  font-weight: var(--font-weight-bold);
}

@media (max-width: bp.$mobile-sm) {
  .create-contact-native-avatar {
    width: var(--ds-space-16);
    height: var(--ds-space-16);
    font-size: var(--ds-text-2xl);
  }
}
</style>
