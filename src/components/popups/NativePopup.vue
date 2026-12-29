<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  animate: {type: Boolean, default: true},
  controller: {type: Object, required: true}
});
const adapterLifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const overlay = ref();
const dialog = ref();
const snapshot = ref(props.controller.getSnapshot());
let unsubscribe;

const titleId = computed(() => `${snapshot.value.testId}-title`);
const descriptionId = computed(() => `${snapshot.value.testId}-description`);
const direction = computed(() => {
  languageVersion.value;
  if(snapshot.value.rtl !== undefined) return snapshot.value.rtl ? 'rtl' : 'ltr';
  return i18nAdapter.getSnapshot().isRTL ? 'rtl' : 'ltr';
});

function normalizeArgs(args) {
  return args?.map((value) => value instanceof Node ? value.textContent : value);
}

function translate(key, args) {
  languageVersion.value;
  return key ? i18nAdapter.t(key, normalizeArgs(args)) : '';
}

function title() {
  return snapshot.value.title ?? translate(snapshot.value.titleLangKey, snapshot.value.titleArgs);
}

function description() {
  return snapshot.value.description ?? translate(snapshot.value.descriptionLangKey, snapshot.value.descriptionArgs);
}

function buttonText(button) {
  return button.text ?? translate(button.langKey, button.langArgs);
}

function checkboxText(checkbox) {
  return checkbox.label ?? translate(checkbox.text, checkbox.textArgs);
}

function radioText(option) {
  return option.label ?? translate(option.langPackKey, option.langArgs);
}

function focusableElements() {
  if(!dialog.value) return [];
  return [...dialog.value.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
  )].filter((element) => !element.hidden && element.getAttribute('aria-hidden') !== 'true');
}

function focusInitial() {
  const autofocus = dialog.value?.querySelector('[autofocus]');
  const defaultButton = snapshot.value.buttons.find((button) => button.isDefault) ||
    snapshot.value.buttons.find((button) => !button.isCancel);
  const defaultElement = defaultButton ?
    dialog.value?.querySelector(`[data-popup-action="${defaultButton.id}"]`) : undefined;
  const element = autofocus || defaultElement || focusableElements()[0];
  element?.focus();
}

function handleKeydown(event) {
  if(event.key === 'Escape') {
    if(!event.defaultPrevented && props.controller.requestClose()) event.preventDefault();
    return;
  }
  if(event.key === 'Enter' && !event.defaultPrevented) {
    const tagName = event.target?.tagName;
    if(tagName !== 'BUTTON' && tagName !== 'TEXTAREA' && !event.isComposing) {
      event.preventDefault();
      void props.controller.runDefaultAction(event);
    }
    return;
  }
  if(event.key !== 'Tab') return;
  const focusable = focusableElements();
  if(!focusable.length) {
    event.preventDefault();
    dialog.value?.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if(event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if(!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function closeFromBackdrop(event) {
  if(event.target === event.currentTarget && snapshot.value.overlayClosable) {
    props.controller.requestClose();
  }
}

onMounted(async() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  props.controller.attach(overlay.value, dialog.value);
  i18nAdapter.subscribe(() => languageVersion.value++, adapterLifecycle);
  await nextTick();
  focusInitial();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  adapterLifecycle.dispose();
});
</script>

<template lang="pug">
.popup.vue-popup-dialog(
  v-if="snapshot.visible"
  ref="overlay"
  :class="[snapshot.className, {active: !snapshot.hiding, hiding: snapshot.hiding, 'has-layout-component': !!snapshot.layoutComponent, 'no-popup-animation': !animate}]"
  :data-testid="`${snapshot.testId}-overlay`"
  :dir="direction"
  role="presentation"
  @keydown="handleKeydown"
  @pointerdown="closeFromBackdrop"
)
  .popup-container.z-depth-1(
    ref="dialog"
    v-bind="snapshot.containerAttrs"
    :class="snapshot.containerClass"
    role="dialog"
    tabindex="-1"
    :aria-busy="snapshot.loading ? 'true' : 'false'"
    aria-modal="true"
    :aria-labelledby="titleId"
    :aria-describedby="description() ? descriptionId : undefined"
    :data-testid="snapshot.testId"
    :dir="direction"
  )
    component(
      v-if="snapshot.layoutComponent"
      :is="snapshot.layoutComponent"
      :popup-props="snapshot.layoutProps"
      :controller="controller"
    )
    template(v-if="!snapshot.layoutComponent")
      .popup-header
        button.popup-close.btn-icon(
          v-if="snapshot.closable"
          type="button"
          :aria-label="translate('Close')"
          :disabled="snapshot.loading"
          @click="controller.requestClose()"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('close') }}
        CommunityAvatar.popup-native-avatar(
          v-if="snapshot.showAvatar && snapshot.communityId"
          :middleware="controller.middleware"
          :peer-id="snapshot.communityPeerId"
          :size="32"
          :title="snapshot.communityTitle"
        )
        SessionAvatar.popup-native-avatar(
          v-else-if="snapshot.showAvatar && snapshot.peerId"
          :me-as-notes="snapshot.meAsNotes"
          :middleware="controller.middleware"
          :peer-id="snapshot.peerId"
          :size="32"
        )
        h2.popup-title(:id="titleId") {{ title() }}
      .popup-body(:inert="snapshot.loading && snapshot.keepBodyWhileLoading")
        p.popup-description(v-if="description()" :id="descriptionId") {{ description() }}
        .popup-native-loading(v-if="snapshot.loading" role="status") {{ translate('Loading') }}
        component(
          v-if="snapshot.bodyComponent && (!snapshot.loading || snapshot.keepBodyWhileLoading)"
          :is="snapshot.bodyComponent"
          v-bind="snapshot.bodyProps"
        )
        .popup-native-radio-group(v-if="snapshot.radioOptions.length" role="radiogroup")
          label.popup-native-choice(v-for="option in snapshot.radioOptions" :key="option.value")
            input(
              type="radio"
              :name="`${snapshot.testId}-choice`"
              :value="option.value"
              :checked="snapshot.selectedRadio === option.value"
              :disabled="snapshot.loading"
              @change="controller.selectRadio(option.value)"
            )
            span {{ radioText(option) }}
        .popup-native-checkboxes(v-if="snapshot.checkboxes.length")
          label.popup-native-choice(v-for="checkbox in snapshot.checkboxes" :key="checkbox.text")
            input(
              type="checkbox"
              :checked="snapshot.checkedKeys.has(checkbox.text)"
              :disabled="snapshot.loading"
              @change="controller.toggleCheckbox(checkbox.text, $event.target.checked)"
            )
            span {{ checkboxText(checkbox) }}
        p.popup-native-error(v-if="snapshot.error" role="alert") {{ snapshot.error }}
      .popup-buttons(v-if="snapshot.buttons.length")
        button.popup-button.btn(
          v-for="button in snapshot.buttons"
          :key="button.id"
          type="button"
          :class="[button.isDanger ? 'danger' : 'primary', {'is-cancel': button.isCancel}]"
          :data-popup-action="button.id"
          :data-testid="button.testId"
          :disabled="snapshot.loading || button.disabled"
          @click="controller.runButton(button, $event)"
        ) {{ buttonText(button) }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.vue-popup-dialog {
  --popup-width: var(--ds-size-420);
  --popup-max-width: var(--ds-size-420);
  --popup-border-radius: var(--ds-radius-xl);
  z-index: 100;
  padding: var(--ds-space-4);

  &.has-layout-component {
    --popup-width: auto;
    --popup-min-width: 0;
    --popup-max-width: calc(100vw - var(--ds-space-8));
  }

  &.no-popup-animation,
  &.no-popup-animation .popup-container {
    transition: none;
  }

  .popup-container {
    background: var(--surface-color, var(--background-color));
  }

  .popup-header {
    min-height: var(--ds-space-16);
    height: auto;
    gap: var(--ds-space-3);
    padding: var(--ds-space-3) var(--ds-space-5) var(--ds-space-2);
  }

  .popup-title {
    padding: 0;
    font-size: var(--type-heading-size);
    line-height: var(--type-heading-leading);
  }

  .popup-native-avatar {
    flex: 0 0 var(--ds-space-8);
  }

  .popup-body {
    display: block;
    padding: var(--ds-space-1) var(--ds-space-5) var(--ds-space-3);
    overflow: auto;
  }

  .popup-description {
    margin: 0;
    color: var(--secondary-text-color);
    font-size: var(--type-secondary-size);
    line-height: var(--type-secondary-leading);
    white-space: pre-wrap;
  }

  .popup-native-radio-group,
  .popup-native-checkboxes {
    display: grid;
    gap: var(--ds-space-1);
    margin-top: var(--ds-space-3);
  }

  .popup-native-choice {
    display: grid;
    grid-template-columns: var(--ds-space-6) minmax(0, 1fr);
    align-items: center;
    gap: var(--ds-space-3);
    min-height: var(--ds-space-11);
    padding: var(--ds-space-1-5) var(--ds-space-2);
    border-radius: var(--ds-radius-lg);
    cursor: pointer;

    transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);

    &:hover {
      background: var(--ds-hover-surface);
    }

    input {
      width: var(--ds-space-4-5);
      height: var(--ds-space-4-5);
      margin: 0;
      accent-color: var(--primary-color);
    }
  }

  .popup-native-error {
    margin: var(--ds-space-3) 0 0;
    color: var(--danger-color);
    font-size: var(--type-caption-size);
    line-height: var(--type-caption-leading);
  }

  .popup-buttons {
    gap: var(--ds-space-2);
    justify-content: flex-end;
    padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4);
  }

  .popup-button {
    min-width: var(--ds-size-80);
    min-height: var(--ds-space-10);
    border-radius: var(--ds-radius-2xl);
    font-size: var(--type-button-size);
  }
}

@media (max-width: bp.$mobile-sm) {
  .vue-popup-dialog {
    padding: var(--ds-space-3);

    &.has-layout-component {
      --popup-max-width: calc(100vw - var(--ds-space-6));
    }

    .popup-container {
      width: 100%;
      max-height: calc(100dvh - var(--ds-space-6));
    }

    .popup-header,
    .popup-body {
      padding-inline: var(--ds-space-4);
    }

    .popup-buttons {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
}
</style>
