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
.popup-create-contact-native .popup-container {
  width: min(26.25rem, calc(100vw - 2rem));
}

.create-contact-native-content {
  display: grid;
  grid-template-columns: 6.25rem minmax(0, 1fr);
  gap: var(--ds-space-4);
}

.create-contact-native-avatar {
  display: grid;
  place-items: center;
  align-self: center;
  width: 6.25rem;
  height: 6.25rem;
  border-radius: 50%;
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
    height: 3rem;
    padding: 0 var(--ds-space-3-5);
    border: 1px solid var(--input-border-color, var(--secondary-text-color));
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

@media (max-width: 480px) {
  .create-contact-native-content {
    grid-template-columns: 4rem minmax(0, 1fr);
  }

  .create-contact-native-avatar {
    width: 4rem;
    height: 4rem;
    font-size: var(--ds-text-2xl);
  }
}
</style>
