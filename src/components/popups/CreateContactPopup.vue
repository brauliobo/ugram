<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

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
.create-contact-native-content
  .create-contact-native-avatar.avatar-placeholder(aria-hidden="true") {{ initials }}
  .create-contact-native-fields
    label.create-contact-native-field
      span {{ t('FirstName') }}
      input(
        ref="firstNameInput"
        autofocus
        autocomplete="given-name"
        maxlength="70"
        name="create-contact-name"
        :aria-invalid="invalidName"
        :value="firstName"
        @input="update('firstName', $event.target.value)"
      )
    label.create-contact-native-field
      span {{ t('LastName') }}
      input(
        autocomplete="family-name"
        maxlength="70"
        name="create-contact-lastname"
        :value="lastName"
        @input="update('lastName', $event.target.value)"
      )
  label.create-contact-native-field.create-contact-native-phone
    span {{ t('Phone') }}
    input(
      ref="phoneInput"
      autocomplete="tel"
      inputmode="tel"
      name="create-contact-phone"
      :aria-invalid="invalidPhone"
      :value="phone"
      @input="update('phone', $event.target.value)"
    )
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.popup-create-contact-native .popup-container {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
}

.create-contact-native-content {
  display: grid;
  grid-template-columns: var(--ds-size-100) minmax(0, 1fr);
  gap: var(--ds-space-4);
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

.create-contact-native-fields {
  display: grid;
  gap: var(--ds-space-3);
}

.create-contact-native-field {
  display: grid;
  gap: var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);

  input {
    width: 100%;
    height: var(--ds-space-12);
    padding: 0 var(--ds-space-3-5);
    border: var(--ds-border-input);
    border-radius: var(--ds-radius-lg);
    outline: 0;
    background: transparent;
    color: var(--primary-text-color);
    font-size: var(--font-size);

    &[aria-invalid="true"] {
      border-color: var(--danger-color);
    }
  }
}

.create-contact-native-phone {
  grid-column: 1 / -1;
}

@media (max-width: bp.$mobile-sm) {
  .create-contact-native-content {
    grid-template-columns: var(--ds-space-16) minmax(0, 1fr);
  }

  .create-contact-native-avatar {
    width: var(--ds-space-16);
    height: var(--ds-space-16);
    font-size: var(--ds-text-2xl);
  }
}
</style>
